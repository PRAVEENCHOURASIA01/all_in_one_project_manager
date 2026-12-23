package planner

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	filedName    = "filed.json"
	dailyFolder  = "Daily notes"
	patterns     = "Templates"
	picturesName = "Pictures"
	mostText     = 4 << 20
	mostFiles    = 20000
)

type place struct {
	Path string `json:"path"`
	Sum  string `json:"sum"`
	Own  string `json:"own"`
	Size int64  `json:"size"`
	Mod  int64  `json:"mod"`
}

type shelf struct {
	Folder string           `json:"folder"`
	Notes  map[string]place `json:"notes"`
}

type Changes struct {
	Notes []Note `json:"notes"`
	Books []Book `json:"books"`
}

func sum(raw []byte) string {
	full := sha256.Sum256(raw)
	return hex.EncodeToString(full[:12])
}

func newID() string {
	raw := make([]byte, 16)
	rand.Read(raw)
	raw[6], raw[8] = raw[6]&0x0f|0x40, raw[8]&0x3f|0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", raw[:4], raw[4:6], raw[6:8], raw[8:10], raw[10:])
}

func (s *Store) NotesFolder() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.notesFolder()
}

func (s *Store) notesFolder() string {
	if folder := s.data.Settings.NotesFolder; folder != "" {
		return folder
	}
	return filepath.Join(s.Folder, "Notes")
}

var badName = regexp.MustCompile(`[\x00-\x1f\x7f/\\:*?"<>|#^\[\]]+`)
var spaces = regexp.MustCompile(`\s+`)
var takenName = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$`)

func safeName(title string) string {
	name := strings.Trim(spaces.ReplaceAllString(badName.ReplaceAllString(title, " "), " "), " .")
	for utf8.RuneCountInString(name) > 80 || len(name) > 180 {
		_, size := utf8.DecodeLastRuneInString(name)
		name = name[:len(name)-size]
	}
	if name = strings.TrimRight(name, " ."); takenName.MatchString(name) {
		name += "_"
	}
	return name
}

var signs = regexp.MustCompile(`^(?:#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d{1,9}[.)]\s+)+`)
var softSigns = regexp.MustCompile("\\*\\*|~~|==|`|</?(?:u|b|i|mark)>")
var noteLinks = regexp.MustCompile(`\[\[([^\]|]*)(?:\|([^\]]*))?\]\]`)
var webLinks = regexp.MustCompile(`!?\[([^\]]*)\]\([^)\s]*\)`)

func gist(text string) string {
	for line := range strings.Lines(text) {
		line = signs.ReplaceAllString(strings.TrimSpace(line), "")
		line = noteLinks.ReplaceAllStringFunc(line, func(link string) string {
			parts := noteLinks.FindStringSubmatch(link)
			if parts[2] != "" {
				return parts[2]
			}
			return parts[1]
		})
		line = strings.TrimSpace(softSigns.ReplaceAllString(webLinks.ReplaceAllString(line, "$1"), ""))
		if strings.ContainsFunc(line, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) {
			if runes := []rune(line); len(runes) > 60 {
				line = strings.TrimSpace(string(runes[:60]))
			}
			return line
		}
	}
	return ""
}

func (n Note) empty() bool {
	return n.Title == "" && strings.TrimSpace(n.Text) == "" && len(n.Files) == 0
}

func (n Note) baseName() string {
	if n.Day != "" {
		return n.Day
	}
	if name := safeName(n.Title); name != "" {
		return name
	}
	if n.Kind == "board" {
		return "Whiteboard"
	}
	if name := safeName(gist(n.Text)); name != "" {
		return name
	}
	return "New note"
}

func (n Note) ending() string {
	if n.Kind == "board" {
		return ".canvas"
	}
	return ".md"
}

func (n Note) folder(books map[string]string) string {
	switch {
	case n.Pattern:
		return patterns
	case n.Day != "":
		return dailyFolder
	}
	return books[n.Book]
}

var pictureLink = regexp.MustCompile(`(!\[[^\]]*\]\()([^)\s]+)(\))`)
var encodedPath = strings.NewReplacer("%", "%25", " ", "%20", "(", "%28", ")", "%29")
var webStart = regexp.MustCompile(`^[a-zA-Z][a-zA-Z0-9+.-]*:|^/|^#`)

func movePictures(text, folder string, out bool) string {
	if folder == "" || !strings.Contains(text, "](") {
		return text
	}
	return pictureLink.ReplaceAllStringFunc(text, func(link string) string {
		parts := pictureLink.FindStringSubmatch(link)
		if webStart.MatchString(parts[2]) {
			return link
		}
		if !out {
			if moved := path.Join(encodedPath.Replace(folder), parts[2]); !strings.HasPrefix(moved, "..") {
				return parts[1] + moved + parts[3]
			}
			return link
		}
		return parts[1] + fromFolder(folder, parts[2]) + parts[3]
	})
}

func fromFolder(folder, link string) string {
	steps, inside := strings.Split(link, "/"), strings.Split(folder, "/")
	for len(steps) > 1 && len(inside) > 0 {
		if name, err := url.PathUnescape(steps[0]); err != nil || name != inside[0] {
			break
		}
		steps, inside = steps[1:], inside[1:]
	}
	return strings.Repeat("../", len(inside)) + strings.Join(steps, "/")
}

func (n Note) content(folder string, pathOf func(id string) string) []byte {
	if n.Kind == "board" {
		return wallOut(n.Text, pathOf)
	}
	var head strings.Builder
	head.WriteString(n.Head)
	if n.Head != "" && !strings.HasSuffix(n.Head, "\n") {
		head.WriteString("\n")
	}
	if n.Day == "" && n.Title != "" && n.Title != safeName(n.Title) {
		title, _ := json.Marshal(n.Title)
		fmt.Fprintf(&head, "title: %s\n", title)
	}
	if len(n.Files) > 0 {
		head.WriteString("files:\n")
		for _, file := range n.Files {
			path := file.Path
			if file.Folder {
				path = strings.TrimRight(path, `/\`) + string(filepath.Separator)
			}
			quoted, _ := json.Marshal(path)
			fmt.Fprintf(&head, "  - %s\n", quoted)
		}
	}
	text := movePictures(n.Text, folder, true)
	if text != "" && !strings.HasSuffix(text, "\n") {
		text += "\n"
	}
	if head.Len() == 0 {
		if strings.HasPrefix(text, "---\n") {
			return []byte("---\n---\n" + text)
		}
		return []byte(text)
	}
	return []byte("---\n" + head.String() + "---\n" + text)
}

func unquote(value string) string {
	value = strings.TrimSpace(value)
	var text string
	if strings.HasPrefix(value, `"`) && json.Unmarshal([]byte(value), &text) == nil {
		return text
	}
	if len(value) > 1 && value[0] == '\'' && value[len(value)-1] == '\'' {
		return strings.ReplaceAll(value[1:len(value)-1], "''", "'")
	}
	return value
}

func readContent(raw []byte, folder, ending string) (note Note) {
	text := strings.ReplaceAll(strings.TrimPrefix(string(raw), "\ufeff"), "\r\n", "\n")
	if ending == ".canvas" {
		return Note{Kind: "board", Text: text, Files: wallFiles(text)}
	}
	note.Files = []File{}
	if rest, ok := strings.CutPrefix(text, "---\n"); ok {
		head, body, closed := strings.Cut("\n"+rest, "\n---\n")
		if !closed {
			head, closed = strings.CutSuffix("\n"+rest, "\n---")
			body = ""
		}
		if closed {
			text = body
			listing := false
			for line := range strings.Lines(strings.TrimPrefix(head, "\n")) {
				line = strings.TrimSuffix(line, "\n")
				item, isItem := strings.CutPrefix(strings.TrimSpace(line), "- ")
				if listing && isItem {
					path := unquote(item)
					clean := strings.TrimRight(path, `/\`)
					note.Files = append(note.Files, File{Path: clean, Name: lastPart(clean), Folder: clean != path})
					continue
				}
				listing = strings.TrimSpace(line) == "files:"
				if title, ok := strings.CutPrefix(line, "title:"); ok {
					note.Title = unquote(title)
				} else if !listing {
					note.Head += line + "\n"
				}
			}
		}
	}
	note.Text = movePictures(strings.TrimSuffix(text, "\n"), folder, false)
	return note
}

func lastPart(path string) string { return path[strings.LastIndexAny(path, `/\`)+1:] }

func (s *Store) openShelf(folder string) *shelf {
	if s.filed == nil {
		s.filed = &shelf{}
		if raw, err := os.ReadFile(filepath.Join(s.Folder, filedName)); err == nil {
			json.Unmarshal(raw, s.filed)
		}
	}
	if s.filed.Folder != folder || s.filed.Notes == nil {
		s.filed = &shelf{Folder: folder, Notes: map[string]place{}}
	}
	return s.filed
}

func (s *Store) keepShelf() {
	if raw, err := json.Marshal(s.filed); err == nil {
		writeFile(filepath.Join(s.Folder, filedName), raw)
	}
}

func writeFile(path string, raw []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".upfront-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(raw)
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Chmod(file.Name(), 0o644)
	}
	if err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

func (s *Store) ready(folder string) error {
	if folder == filepath.Join(s.Folder, "Notes") {
		return os.MkdirAll(folder, 0o700)
	}
	info, err := os.Stat(folder)
	if err == nil && !info.IsDir() {
		err = &fs.PathError{Op: "open", Path: folder, Err: errors.New("this is not a folder")}
	}
	return err
}

func (s *Store) NotesTrouble() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.trouble
}

func (s *Store) tell(folder string, err error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch {
	case err == nil:
		s.trouble = ""
	case errors.Is(err, fs.ErrNotExist):
		s.trouble = "Upfront can't find " + folder + ". Your notes are safe inside the app. If the folder is on a drive, plug it in."
	default:
		s.trouble = "Upfront can't write to " + folder + ". Your notes are safe inside the app."
	}
	return err
}

func (s *Store) FileNotes() error {
	s.filing.Lock()
	defer s.filing.Unlock()
	return s.fileNotes()
}

func (s *Store) fileNotes() error {
	s.mu.Lock()
	data, root := s.copyData(), s.notesFolder()
	s.mu.Unlock()
	if err := s.ready(root); err != nil {
		return s.tell(root, err)
	}
	filed := s.openShelf(root)
	books := map[string]string{}
	for _, book := range data.Books {
		if books[book.ID] = safeName(book.Name); books[book.ID] == "" {
			books[book.ID] = "Notebook"
		}
	}
	live, taken := map[string]Note{}, map[string]string{}
	for _, note := range data.Notes {
		if note.Gone == 0 && !note.empty() {
			live[note.ID] = note
		}
	}
	for id, at := range filed.Notes {
		if _, ok := live[id]; ok {
			taken[strings.ToLower(at.Path)] = id
		}
	}
	pathOf := func(id string) string { return filed.Notes[id].Path }
	slices.SortStableFunc(data.Notes, func(a, b Note) int { return strings.Compare(a.Kind, b.Kind) })
	changed := false
	var trouble error
	for id, at := range filed.Notes {
		if _, ok := live[id]; ok {
			continue
		}
		s.clearFile(root, at, true)
		delete(filed.Notes, id)
		changed = true
	}
	for _, note := range data.Notes {
		if _, ok := live[note.ID]; !ok {
			continue
		}
		at, known := filed.Notes[note.ID]
		dir := note.folder(books)
		if known && under(at.Path, dir) {
			dir = dirOf(at.Path)
		}
		wanted := path.Join(dir, note.baseName()+note.ending())
		if known && fits(at.Path, wanted) {
			wanted = at.Path
		}
		for n := 2; ; n++ {
			owner, busy := taken[strings.ToLower(wanted)]
			if !busy && !strings.EqualFold(at.Path, wanted) {
				_, err := os.Lstat(filepath.Join(root, filepath.FromSlash(wanted)))
				busy = err == nil
			}
			if !busy || owner == note.ID {
				break
			}
			wanted = path.Join(dir, fmt.Sprintf("%s %d%s", note.baseName(), n, note.ending()))
		}
		raw := note.content(dir, pathOf)
		own, full := sum(raw), filepath.Join(root, filepath.FromSlash(wanted))
		if known && at.Path == wanted && at.Own == own {
			if _, err := os.Lstat(full); err == nil {
				continue
			}
		}
		if known {
			s.keepOutside(root, note.ID, at)
		}
		err := os.MkdirAll(filepath.Dir(full), 0o755)
		if err == nil && known && at.Path != wanted && strings.EqualFold(at.Path, wanted) {
			os.Rename(filepath.Join(root, filepath.FromSlash(at.Path)), full)
		}
		if err == nil {
			err = writeFile(full, raw)
		}
		info, statErr := os.Stat(full)
		if err = errors.Join(err, statErr); err != nil {
			trouble = err
			continue
		}
		if known && at.Path != wanted {
			delete(taken, strings.ToLower(at.Path))
			if !strings.EqualFold(at.Path, wanted) {
				s.clearFile(root, at, false)
			}
		}
		taken[strings.ToLower(wanted)] = note.ID
		filed.Notes[note.ID] = place{wanted, own, own, info.Size(), info.ModTime().UnixMilli()}
		changed = true
	}
	if changed {
		s.keepShelf()
	}
	return s.tell(root, trouble)
}

var counted = regexp.MustCompile(`^ \d{1,4}$`)

func dirOf(inside string) string {
	if dir := path.Dir(inside); dir != "." {
		return dir
	}
	return ""
}

func under(inside, folder string) bool {
	dir := dirOf(inside)
	return dir == folder || folder != "" && strings.HasPrefix(dir, folder+"/")
}

func fits(have, wanted string) bool {
	ending := path.Ext(wanted)
	name, ok := strings.CutSuffix(have, ending)
	if !ok {
		return false
	}
	rest, ok := strings.CutPrefix(name, strings.TrimSuffix(wanted, ending))
	return ok && (rest == "" || counted.MatchString(rest))
}

func (s *Store) keepOutside(root, id string, at place) {
	full := filepath.Join(root, filepath.FromSlash(at.Path))
	info, err := os.Stat(full)
	if err != nil || info.Size() == at.Size && info.ModTime().UnixMilli() == at.Mod {
		return
	}
	if raw, err := os.ReadFile(full); err == nil && sum(raw) != at.Sum {
		note := readContent(raw, dirOf(at.Path), strings.ToLower(path.Ext(at.Path)))
		note.ID, note.Updated = id, info.ModTime().UnixMilli()
		s.mu.Lock()
		s.keepVersion(note, true)
		s.mu.Unlock()
	}
}

func (s *Store) clearFile(root string, at place, aside bool) {
	full := filepath.Join(root, filepath.FromSlash(at.Path))
	raw, err := os.ReadFile(full)
	if err != nil || sum(raw) != at.Sum {
		return
	}
	if aside {
		copy := filepath.Join(s.Folder, "Removed", s.Now().Format("2006-01-02 150405"), filepath.FromSlash(at.Path))
		if os.MkdirAll(filepath.Dir(copy), 0o700) != nil || os.WriteFile(copy, raw, 0o600) != nil {
			return
		}
	}
	os.Remove(full)
	for dir := filepath.Dir(full); dir != root && strings.HasPrefix(dir, root); dir = filepath.Dir(dir) {
		if os.Remove(dir) != nil {
			break
		}
	}
}

func (s *Store) ClearRemoved() {
	folder := filepath.Join(s.Folder, "Removed")
	entries, _ := os.ReadDir(folder)
	for _, entry := range entries {
		if when, err := time.ParseInLocation("2006-01-02 150405", entry.Name(), time.Local); err == nil && s.Now().Sub(when) > keepGone {
			os.RemoveAll(filepath.Join(folder, entry.Name()))
		}
	}
}

type found struct {
	path string
	size int64
	mod  int64
}

func walk(root string) ([]found, error) {
	list := []found{}
	err := filepath.WalkDir(root, func(full string, entry fs.DirEntry, err error) error {
		if err != nil {
			if full == root {
				return err
			}
			return nil
		}
		name := entry.Name()
		if full != root && strings.HasPrefix(name, ".") || entry.IsDir() && name == "node_modules" {
			if entry.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		ending := strings.ToLower(filepath.Ext(name))
		if entry.IsDir() || !entry.Type().IsRegular() || ending != ".md" && ending != ".canvas" {
			return nil
		}
		info, err := entry.Info()
		if err != nil || info.Size() > mostText {
			return nil
		}
		if len(list) >= mostFiles {
			return fs.SkipAll
		}
		inside, err := filepath.Rel(root, full)
		if err == nil {
			list = append(list, found{filepath.ToSlash(inside), info.Size(), info.ModTime().UnixMilli()})
		}
		return nil
	})
	return list, err
}

func (s *Store) Gather() (Changes, error) {
	s.filing.Lock()
	defer s.filing.Unlock()
	root := s.NotesFolder()
	if err := s.ready(root); err != nil {
		return Changes{}, s.tell(root, err)
	}
	files, err := walk(root)
	if err != nil {
		return Changes{}, s.tell(root, err)
	}
	filed := s.openShelf(root)
	byPath, seen := map[string]string{}, map[string]bool{}
	for id, at := range filed.Notes {
		byPath[at.Path] = id
	}
	fresh, news := []found{}, false
	type edit struct {
		id   string
		file found
		raw  []byte
	}
	edits := []edit{}
	for _, file := range files {
		id, known := byPath[file.path]
		if !known {
			fresh = append(fresh, file)
			continue
		}
		seen[id] = true
		at := filed.Notes[id]
		if at.Size == file.size && at.Mod == file.mod {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(file.path)))
		if err != nil {
			continue
		}
		if sum(raw) == at.Sum {
			at.Size, at.Mod = file.size, file.mod
			filed.Notes[id], news = at, true
			continue
		}
		edits = append(edits, edit{id, file, raw})
	}
	missing := map[string]string{}
	for id, at := range filed.Notes {
		if !seen[id] {
			missing[at.Sum] = id
		}
	}
	added := []edit{}
	for _, file := range fresh {
		raw, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(file.path)))
		if err != nil || !utf8.Valid(raw) {
			continue
		}
		added = append(added, edit{missing[sum(raw)], file, raw})
		delete(missing, sum(raw))
	}
	if len(edits)+len(added) == 0 {
		if news {
			s.keepShelf()
		}
		return Changes{}, s.tell(root, nil)
	}

	changes := Changes{}
	err = s.change(func(data *Data) error {
		books, folders := map[string]string{}, map[string]string{}
		for _, book := range data.Books {
			books[book.ID] = safeName(book.Name)
			folders[strings.ToLower(books[book.ID])] = book.ID
		}
		where := func(inside string) (book, day string, pattern bool) {
			top, rest, nested := strings.Cut(inside, "/")
			base := strings.TrimSuffix(path.Base(inside), path.Ext(inside))
			switch {
			case !nested:
				return "", "", false
			case top == patterns:
				return "", "", true
			case top == dailyFolder && !strings.Contains(rest, "/"):
				if _, err := time.Parse(time.DateOnly, base); err == nil {
					return "", base, false
				}
			}
			id := folders[strings.ToLower(top)]
			if id == "" {
				id = newID()
				book := Book{ID: id, Name: top, Colour: bookColours[len(data.Books)%len(bookColours)], Order: float64(len(data.Books) + 1)}
				data.Books = append(data.Books, book)
				folders[strings.ToLower(top)], books[id] = id, safeName(top)
				changes.Books = append(changes.Books, book)
			}
			return id, "", false
		}
		pathOf := func(id string) string { return filed.Notes[id].Path }
		take := func(id string, change edit, moved bool) {
			ending := strings.ToLower(path.Ext(change.file.path))
			dir := dirOf(change.file.path)
			read := readContent(change.raw, dir, ending)
			read.ID, read.Updated = id, change.file.mod
			read.Book, read.Day, read.Pattern = where(change.file.path)
			at := slices.IndexFunc(data.Notes, func(n Note) bool { return n.ID == id })
			base := strings.TrimSuffix(path.Base(change.file.path), path.Ext(change.file.path))
			if read.Day == "" && !fits(base+".md", safeName(read.Title)+".md") {
				read.Title = base
			}
			if at >= 0 {
				old := data.Notes[at]
				if known, ok := filed.Notes[id]; ok && known.Path == change.file.path {
					read.Title = old.Title
				}
				if sum(old.content(dir, pathOf)) != filed.Notes[id].Own && old.Updated > change.file.mod && !moved {
					s.keepVersion(read, true)
					if _, ok := filed.Notes[id]; !ok {
						filed.Notes[id] = place{change.file.path, sum(change.raw), "", change.file.size, change.file.mod}
					}
					return
				}
				if old.Text != read.Text {
					s.keepVersion(old, true)
					delete(s.kept, id)
				}
				read.Updated = max(old.Updated, change.file.mod)
				data.Notes[at] = read
			} else {
				data.Notes = append(data.Notes, read)
			}
			changes.Notes = append(changes.Notes, read)
			own := sum(read.content(dir, pathOf))
			filed.Notes[id] = place{change.file.path, sum(change.raw), own, change.file.size, change.file.mod}
		}
		for _, change := range edits {
			take(change.id, change, false)
		}
		for _, change := range added {
			id := change.id
			if id == "" {
				id = homeless(data.Notes, filed, books, change.file.path)
			}
			if id == "" {
				id = newID()
			}
			take(id, change, change.id != "")
		}
		return nil
	})
	if err != nil {
		s.filed = nil
		return Changes{}, err
	}
	s.keepShelf()
	return changes, s.tell(root, nil)
}

func homeless(notes []Note, filed *shelf, books map[string]string, inside string) string {
	for _, note := range notes {
		if _, known := filed.Notes[note.ID]; !known && note.Gone == 0 && !note.empty() && strings.EqualFold(path.Join(note.folder(books), note.baseName()+note.ending()), inside) {
			return note.ID
		}
	}
	return ""
}

var bookColours = []string{"#d8663f", "#4a78d6", "#2f9d72", "#9a5fd0", "#c98a17", "#d24f86", "#2b9aa8", "#7a8a2e"}

func (s *Store) SetNotesFolder(folder string) (Changes, error) {
	if folder != "" {
		info, err := os.Stat(folder)
		if err != nil {
			return Changes{}, err
		}
		if !info.IsDir() {
			return Changes{}, errors.New("choose a folder, not a file")
		}
		inside, err := filepath.Rel(s.Folder, folder)
		if err == nil && !strings.HasPrefix(inside, "..") {
			return Changes{}, errors.New("this folder belongs to Upfront. Choose another one, or make a new one")
		}
	}
	if err := s.FileNotes(); err != nil && folder != "" && !errors.Is(err, fs.ErrNotExist) {
		return Changes{}, err
	}
	s.filing.Lock()
	before := s.NotesFolder()
	old := s.openShelf(before)
	s.filing.Unlock()
	next := folder
	if next == "" {
		next = filepath.Join(s.Folder, "Notes")
	}
	if err := copyPictures(filepath.Join(before, picturesName), filepath.Join(next, picturesName), false); err != nil {
		return Changes{}, err
	}
	if err := s.Set(func(settings *Settings) { settings.NotesFolder = folder }); err != nil {
		return Changes{}, err
	}
	changes, err := s.Gather()
	if err == nil {
		err = s.FileNotes()
	}
	if err != nil {
		s.Set(func(settings *Settings) { settings.NotesFolder = "" })
		return Changes{}, err
	}
	if before == filepath.Join(s.Folder, "Notes") && folder != "" {
		s.filing.Lock()
		for _, at := range old.Notes {
			s.clearFile(before, at, true)
		}
		s.filing.Unlock()
	}
	return changes, nil
}

func copyPictures(from, to string, newer bool) error {
	entries, err := os.ReadDir(from)
	if err != nil || len(entries) == 0 {
		return nil
	}
	if err := os.MkdirAll(to, 0o755); err != nil {
		return err
	}
	for _, entry := range entries {
		info, err := entry.Info()
		if err != nil || !info.Mode().IsRegular() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		target := filepath.Join(to, entry.Name())
		if have, err := os.Stat(target); err == nil && (!newer || have.Size() == info.Size() && !info.ModTime().After(have.ModTime())) {
			continue
		}
		if err := copyFile(filepath.Join(from, entry.Name()), target); err != nil {
			return err
		}
	}
	return nil
}

func copyFile(from, to string) error {
	in, err := os.Open(from)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.CreateTemp(filepath.Dir(to), ".upfront-*")
	if err != nil {
		return err
	}
	defer os.Remove(out.Name())
	_, err = io.Copy(out, in)
	if closeErr := out.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Chmod(out.Name(), 0o644)
	}
	if err != nil {
		return err
	}
	return os.Rename(out.Name(), to)
}
