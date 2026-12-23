package planner

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

const mostPicture = 60 << 20

var pictureTypes = map[string]string{"image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/svg+xml": ".svg", "image/avif": ".avif", "image/bmp": ".bmp"}
var pictureEndings = []string{".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif", ".bmp"}

func IsPicture(name string) bool {
	return slices.Contains(pictureEndings, strings.ToLower(filepath.Ext(name)))
}

func (s *Store) KeepPicture(name, data string) (string, error) {
	kind, coded, ok := strings.Cut(strings.TrimPrefix(data, "data:"), ";base64,")
	ending := pictureTypes[strings.ToLower(kind)]
	if !ok || ending == "" {
		return "", errors.New("Upfront can't show this kind of picture. PNG, JPG, GIF and WebP work.")
	}
	raw, err := base64.StdEncoding.DecodeString(coded)
	if err != nil {
		return "", errors.New("this picture is damaged")
	}
	return s.addPicture(strings.TrimSuffix(name, path.Ext(name))+ending, raw)
}

func (s *Store) CopyPicture(from string) (string, error) {
	if !IsPicture(from) {
		return "", errors.New("Upfront can't show this kind of picture. PNG, JPG, GIF and WebP work.")
	}
	info, err := os.Stat(from)
	if err != nil {
		return "", err
	}
	if info.Size() > mostPicture {
		return "", errors.New("this picture is too big for a note")
	}
	raw, err := os.ReadFile(from)
	if err != nil {
		return "", err
	}
	return s.addPicture(filepath.Base(from), raw)
}

func (s *Store) addPicture(name string, raw []byte) (string, error) {
	if len(raw) == 0 || len(raw) > mostPicture {
		return "", errors.New("this picture is too big for a note")
	}
	root := s.NotesFolder()
	if err := s.ready(root); err != nil {
		return "", s.tell(root, err)
	}
	folder := filepath.Join(root, picturesName)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return "", err
	}
	ending := strings.ToLower(filepath.Ext(name))
	base := safeName(strings.Map(func(r rune) rune {
		if r == '(' || r == ')' {
			return -1
		}
		return r
	}, strings.TrimSuffix(name, filepath.Ext(name))))
	if base == "" || strings.EqualFold(base, "image") {
		base = "Picture"
	}
	for n := 1; ; n++ {
		file := base + ending
		if n > 1 {
			file = fmt.Sprintf("%s %d%s", base, n, ending)
		}
		full := filepath.Join(folder, file)
		have, err := os.ReadFile(full)
		if err == nil && bytes.Equal(have, raw) {
			return picturesName + "/" + file, nil
		}
		if err == nil || !errors.Is(err, fs.ErrNotExist) {
			continue
		}
		return picturesName + "/" + file, writeFile(full, raw)
	}
}

var drawingShape = regexp.MustCompile(`(?i)^` + picturesName + `/Drawing[^/\\]*\.svg$`)

func (s *Store) KeepDrawing(name, svg string) (string, error) {
	if !strings.HasPrefix(svg, "<svg") || len(svg) > mostPicture {
		return "", errors.New("this drawing is not complete")
	}
	if name == "" {
		return s.addPicture("Drawing "+s.Now().Format("2006-01-02")+".svg", []byte(svg))
	}
	if !drawingShape.MatchString(name) {
		return "", errors.New("this is not a drawing made in Upfront")
	}
	root := s.NotesFolder()
	if err := s.ready(root); err != nil {
		return "", s.tell(root, err)
	}
	return name, writeFile(filepath.Join(root, filepath.FromSlash(name)), []byte(svg))
}

func (s *Store) Picture(inside string) (string, error) {
	inside, err := url.PathUnescape(inside)
	if err != nil {
		return "", err
	}
	root := s.NotesFolder()
	clean := path.Clean("/" + strings.ReplaceAll(inside, `\`, "/"))[1:]
	if !IsPicture(clean) || strings.Contains(clean, ":") {
		return "", fs.ErrNotExist
	}
	full := filepath.Join(root, filepath.FromSlash(clean))
	info, err := os.Stat(full)
	if err != nil && !strings.Contains(clean, "/") {
		full, info, err = seekPicture(root, clean)
	}
	if err != nil {
		return "", err
	}
	if !info.Mode().IsRegular() {
		return "", fs.ErrNotExist
	}
	real, err := filepath.EvalSymlinks(full)
	if err != nil {
		return "", err
	}
	top, err := filepath.EvalSymlinks(root)
	if err != nil {
		return "", err
	}
	if inside, err := filepath.Rel(top, real); err != nil || strings.HasPrefix(inside, "..") {
		return "", fs.ErrPermission
	}
	return real, nil
}

func seekPicture(root, name string) (string, fs.FileInfo, error) {
	var full string
	count := 0
	filepath.WalkDir(root, func(at string, entry fs.DirEntry, err error) error {
		if count++; err != nil || count > 4*mostFiles {
			return fs.SkipAll
		}
		if entry.IsDir() && at != root && strings.HasPrefix(entry.Name(), ".") {
			return filepath.SkipDir
		}
		if !entry.IsDir() && strings.EqualFold(entry.Name(), name) {
			full = at
			return fs.SkipAll
		}
		return nil
	})
	if full == "" {
		return "", nil, fs.ErrNotExist
	}
	info, err := os.Stat(full)
	return full, info, err
}
