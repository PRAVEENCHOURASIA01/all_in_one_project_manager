package planner

import (
	"archive/zip"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	filesName   = "Files"
	mostBrought = 4 << 30
	mostOne     = 1 << 30
)

type Page struct {
	Path    string `json:"path"`
	Text    string `json:"text"`
	Changed int64  `json:"changed"`
}

type Brought struct {
	Name     string            `json:"name"`
	Pages    []Page            `json:"pages"`
	Pictures map[string]string `json:"pictures"`
	Files    map[string]File   `json:"files"`
	Skipped  int               `json:"skipped"`
}

var pageEndings = []string{".md", ".markdown", ".txt", ".html", ".htm", ".csv", ".canvas"}
var fileEndings = strings.Fields(".pdf .doc .docx .odt .rtf .pages .ppt .pptx .odp .key .xls .xlsx .ods .numbers .epub .heic .tif .tiff .mp3 .m4a .wav .ogg .flac .aac .mp4 .mov .m4v .mkv .webm .avi .py .js .java .c .cpp .h .go .rs .sql .ipynb .tex .json .xml .tsv")

type bringer struct {
	store *Store
	got   Brought
	size  int64
	count int
}

func hiddenPart(inside string) bool {
	return slices.ContainsFunc(strings.Split(inside, "/"), func(part string) bool {
		return strings.HasPrefix(part, ".") || part == "__MACOSX" || part == "node_modules"
	})
}

func (b *bringer) take(inside, disk string, size int64, changed time.Time, open func() (io.ReadCloser, error), deep int) error {
	ending := strings.ToLower(path.Ext(inside))
	if hiddenPart(inside) || strings.HasSuffix(inside, "/") {
		return nil
	}
	if b.count++; b.count > mostFiles {
		return errors.New("there are too many files in there. Bring them in one folder at a time.")
	}
	page, picture := slices.Contains(pageEndings, ending), IsPicture(inside)
	limit := int64(mostOne)
	switch {
	case page:
		limit = mostText
	case picture:
		limit = mostPicture
	case ending == ".zip" && deep < 2:
	case disk != "" && slices.Contains(fileEndings, ending):
		b.got.Files[inside] = File{Path: disk, Name: filepath.Base(disk)}
		return nil
	case !slices.Contains(fileEndings, ending):
		b.got.Skipped++
		return nil
	}
	if size > limit {
		b.got.Skipped++
		return nil
	}
	if b.size += size; b.size > mostBrought {
		return errors.New("this is too much to bring in at once. Bring it in one part at a time.")
	}
	in, err := open()
	if err != nil {
		b.got.Skipped++
		return nil
	}
	defer in.Close()
	if ending == ".zip" {
		return b.nested(inside, in, limit, deep+1)
	}
	if !page && !picture {
		file, err := b.store.keepFile(path.Base(inside), io.LimitReader(in, limit+1), changed)
		if err != nil {
			return err
		}
		b.got.Files[inside] = file
		return nil
	}
	raw, err := io.ReadAll(io.LimitReader(in, limit+1))
	if err != nil || int64(len(raw)) > limit {
		b.got.Skipped++
		return nil
	}
	if picture {
		if b.got.Pictures[inside], err = b.store.addPicture(path.Base(inside), raw); err != nil {
			delete(b.got.Pictures, inside)
			if errors.Is(err, fs.ErrPermission) || errors.Is(err, fs.ErrNotExist) {
				return err
			}
			b.got.Skipped++
		}
		return nil
	}
	text := string(raw)
	if !utf8.Valid(raw) || strings.ContainsRune(text, 0) {
		text = words(raw)
	}
	when := int64(0)
	if changed.Year() > 1990 {
		when = min(changed.UnixMilli(), time.Now().UnixMilli())
	}
	b.got.Pages = append(b.got.Pages, Page{Path: inside, Text: strings.ReplaceAll(strings.TrimPrefix(text, "\ufeff"), "\r\n", "\n"), Changed: when})
	return nil
}

func (b *bringer) nested(inside string, in io.Reader, limit int64, deep int) error {
	held, err := os.CreateTemp("", "upfront-*.zip")
	if err != nil {
		return err
	}
	defer os.Remove(held.Name())
	defer held.Close()
	if size, err := io.Copy(held, io.LimitReader(in, limit+1)); err != nil || size > limit {
		b.got.Skipped++
		return nil
	}
	if err := b.unpack(held.Name(), strings.TrimPrefix(path.Dir(inside)+"/", "./"), deep); err != nil {
		if errors.Is(err, zip.ErrFormat) {
			b.got.Skipped++
			return nil
		}
		return err
	}
	return nil
}

func (b *bringer) unpack(file, under string, deep int) error {
	parcel, err := zip.OpenReader(file)
	if err != nil {
		return err
	}
	defer parcel.Close()
	for _, entry := range parcel.File {
		if entry.FileInfo().IsDir() {
			continue
		}
		name := entry.Name
		if !utf8.ValidString(name) {
			name = words([]byte(name))
		}
		inside := path.Clean("/" + strings.ReplaceAll(under+name, `\`, "/"))[1:]
		if err := b.take(inside, "", int64(min(entry.UncompressedSize64, 1<<62)), entry.Modified, entry.Open, deep); err != nil {
			return err
		}
	}
	return nil
}

func (b *bringer) folder(root string) error {
	return filepath.WalkDir(root, func(full string, entry fs.DirEntry, err error) error {
		if err != nil {
			if full == root {
				return err
			}
			return nil
		}
		if entry.IsDir() {
			if full != root && hiddenPart(entry.Name()) {
				return filepath.SkipDir
			}
			return nil
		}
		info, err := entry.Info()
		inside, relErr := filepath.Rel(root, full)
		if err != nil || relErr != nil || !info.Mode().IsRegular() {
			return nil
		}
		return b.take(filepath.ToSlash(inside), full, info.Size(), info.ModTime(), func() (io.ReadCloser, error) { return os.Open(full) }, 0)
	})
}

func (s *Store) BringIn(from []string) (Brought, error) {
	b := &bringer{store: s, got: Brought{Pages: []Page{}, Pictures: map[string]string{}, Files: map[string]File{}}}
	root := s.NotesFolder()
	if err := s.ready(root); err != nil {
		return b.got, s.tell(root, err)
	}
	for _, full := range from {
		info, err := os.Stat(full)
		if err != nil {
			return b.got, err
		}
		name := filepath.Base(full)
		b.got.Name = strings.TrimSuffix(name, filepath.Ext(name))
		switch {
		case info.IsDir():
			if inside, relErr := filepath.Rel(root, full); relErr == nil && !strings.HasPrefix(inside, "..") {
				return b.got, errors.New("these notes are in Upfront already")
			}
			b.got.Name = name
			err = b.folder(full)
		case strings.EqualFold(filepath.Ext(full), ".zip"):
			if err = b.unpack(full, "", 0); errors.Is(err, zip.ErrFormat) {
				err = errors.New("this zip file is damaged. Download it again and try once more.")
			}
		default:
			err = b.take(name, full, info.Size(), info.ModTime(), func() (io.ReadCloser, error) { return os.Open(full) }, 0)
		}
		if err != nil {
			return b.got, err
		}
	}
	return b.got, nil
}

func (s *Store) keepFile(name string, in io.Reader, changed time.Time) (File, error) {
	folder := filepath.Join(s.NotesFolder(), filesName)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return File{}, err
	}
	ending := strings.ToLower(path.Ext(name))
	base := safeName(strings.TrimSuffix(name, path.Ext(name)))
	if base == "" {
		base = "File"
	}
	held, err := os.CreateTemp(folder, ".upfront-*")
	if err != nil {
		return File{}, err
	}
	defer os.Remove(held.Name())
	size, err := io.Copy(held, in)
	if closeErr := held.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return File{}, err
	}
	for n := 1; ; n++ {
		file := base + ending
		if n > 1 {
			file = fmt.Sprintf("%s %d%s", base, n, ending)
		}
		full := filepath.Join(folder, file)
		if have, err := os.Stat(full); err == nil {
			if have.Size() == size && sameFile(full, held.Name()) {
				return File{Path: full, Name: file}, nil
			}
			continue
		}
		if err := os.Chmod(held.Name(), 0o644); err != nil {
			return File{}, err
		}
		if err := os.Rename(held.Name(), full); err != nil {
			return File{}, err
		}
		if changed.Year() > 1990 {
			os.Chtimes(full, changed, changed)
		}
		return File{Path: full, Name: file}, nil
	}
}

func sameFile(a, b string) bool {
	one, errOne := os.Open(a)
	two, errTwo := os.Open(b)
	if errOne != nil || errTwo != nil {
		return false
	}
	defer one.Close()
	defer two.Close()
	left, right := make([]byte, 1<<16), make([]byte, 1<<16)
	for {
		n, errOne := io.ReadFull(one, left)
		m, errTwo := io.ReadFull(two, right)
		if n != m || string(left[:n]) != string(right[:m]) {
			return false
		}
		if errOne != nil || errTwo != nil {
			return errors.Is(errOne, io.EOF) && errors.Is(errTwo, io.EOF) || errors.Is(errOne, io.ErrUnexpectedEOF) && errors.Is(errTwo, io.ErrUnexpectedEOF)
		}
	}
}
