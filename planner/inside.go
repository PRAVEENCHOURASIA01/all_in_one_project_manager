package planner

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	mostOfAFile = 200 << 20
	mostOfText  = 24 << 20
	mostKept    = 160 << 20
	mostFound   = 12
	aroundWords = 46
)

type Inside struct {
	Path  string `json:"path"`
	Name  string `json:"name"`
	Note  string `json:"note"`
	Place string `json:"place"`
	Line  string `json:"line"`
	More  int    `json:"more"`
	score int
}

type InsideFound struct {
	Found   []Inside `json:"found"`
	Reading int      `json:"reading"`
	Closed  []string `json:"closed"`
}

type readFile struct {
	size    int64
	changed time.Time
	leaves  []leaf
	plain   []string
	closed  bool
	used    time.Time
}

type reader struct {
	mu   sync.Mutex
	read map[string]*readFile
	busy map[string]bool
	line chan struct{}
}

func newReader() *reader {
	return &reader{read: map[string]*readFile{}, busy: map[string]bool{}, line: make(chan struct{}, 2)}
}

var textKinds = strings.Fields(".txt .md .markdown .csv .tsv .log .json .xml .yaml .yml .tex .bib .srt .vtt .ini .py .js .ts .java .c .h .cpp .cs .go .rs .rb .php .css .sql .sh .r .m .ipynb")

func readInside(path string) (leaves []leaf, err error) {
	defer func() {
		if recover() != nil {
			err = errBroken
		}
	}()
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	kind := strings.ToLower(filepath.Ext(path))
	if info.IsDir() || info.Size() > mostOfAFile {
		return nil, errUnknownKind
	}
	switch kind {
	case ".docx", ".docm", ".dotx":
		return readWord(path)
	case ".pptx", ".pptm", ".ppsx":
		return readSlides(path)
	case ".xlsx", ".xlsm":
		return readSheets(path)
	case ".odt", ".ods", ".odp":
		return readOpen(path)
	case ".epub":
		return readBook(path)
	}
	plainFile := slices.Contains(textKinds, kind)
	if !plainFile && !slices.Contains([]string{".pdf", ".rtf", ".html", ".htm", ".xhtml"}, kind) {
		return nil, errUnknownKind
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	switch {
	case kind == ".pdf":
		return readPDF(data)
	case kind == ".rtf":
		return []leaf{{"", richText(data)}}, nil
	case plainFile:
		return []leaf{{"", words(data[:min(len(data), mostOfText)])}}, nil
	}
	return []leaf{{"", webText(words(data))}}, nil
}

func readPDF(data []byte) ([]leaf, error) {
	file, root, err := openPDF(data)
	if err != nil {
		return nil, err
	}
	leaves, size := []leaf{}, 0
	file.pages(root, func(number int, page, resources pdfDict) {
		if size > mostOfText {
			return
		}
		text := file.pageText(page, resources)
		size += len(text)
		leaves = append(leaves, leaf{"Page " + strconv.Itoa(number), text})
	})
	return leaves, nil
}

var (
	brokenWord = regexp.MustCompile(`(\p{L})-[ \t]*\n[ \t]*(\p{Ll})`)
	allGaps    = regexp.MustCompile(`[\s\x{a0}]+`)
)

func (r *reader) take(path string) (*readFile, bool) {
	info, err := os.Stat(path)
	if err != nil || info.IsDir() {
		return nil, true
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if have := r.read[path]; have != nil && have.size == info.Size() && have.changed.Equal(info.ModTime()) {
		have.used = time.Now()
		return have, true
	}
	if !r.busy[path] {
		r.busy[path] = true
		go r.fetch(path, info.Size(), info.ModTime())
	}
	return nil, false
}

func (r *reader) fetch(path string, size int64, changed time.Time) {
	r.line <- struct{}{}
	defer func() { <-r.line }()
	leaves, err := readInside(path)
	file := &readFile{size: size, changed: changed, used: time.Now()}
	left := mostOfText
	for _, one := range leaves {
		text := strings.TrimSpace(allGaps.ReplaceAllString(brokenWord.ReplaceAllString(one.text, "$1$2"), " "))
		if text == "" || left <= 0 {
			continue
		}
		left -= len(text)
		file.leaves = append(file.leaves, leaf{one.name, text})
		file.plain = append(file.plain, plain(text))
	}
	file.closed = err != errUnknownKind && len(file.leaves) == 0 && size > 0
	r.mu.Lock()
	defer r.mu.Unlock()
	r.read[path] = file
	delete(r.busy, path)
	r.tidy()
}

func (r *reader) tidy() {
	total, paths := 0, []string{}
	weight := func(path string) int {
		sum := 0
		for n, one := range r.read[path].leaves {
			sum += len(one.text) + len(r.read[path].plain[n])
		}
		return sum
	}
	for path := range r.read {
		total += weight(path)
		paths = append(paths, path)
	}
	sort.Slice(paths, func(a, b int) bool { return r.read[paths[a]].used.Before(r.read[paths[b]].used) })
	for _, path := range paths {
		if total <= mostKept || len(r.read) < 2 {
			return
		}
		total -= weight(path)
		delete(r.read, path)
	}
}

func (s *Store) LookInside(typed string) InsideFound {
	result := InsideFound{Found: []Inside{}, Closed: []string{}}
	words := strings.Fields(plain(typed))
	type linked struct {
		file File
		note string
	}
	files, seen := []linked{}, map[string]bool{}
	s.mu.Lock()
	for _, note := range s.data.Notes {
		if note.Gone != 0 {
			continue
		}
		for _, file := range note.Files {
			if !file.Folder && !seen[file.Path] {
				seen[file.Path] = true
				files = append(files, linked{file, note.ID})
			}
		}
	}
	s.mu.Unlock()
	for _, one := range files {
		read, done := s.reader.take(one.file.Path)
		if !done {
			result.Reading++
			continue
		}
		if read == nil {
			continue
		}
		if read.closed {
			result.Closed = append(result.Closed, one.file.Name)
		}
		if len(strings.Join(words, "")) < 2 {
			continue
		}
		var best Inside
		pages := 0
		for n, text := range read.plain {
			score, at := match(text, words)
			if score == 0 {
				continue
			}
			pages++
			if score > best.score {
				best = Inside{Path: one.file.Path, Name: one.file.Name, Note: one.note, Place: read.leaves[n].name, Line: around(read.leaves[n].text, text, at), score: score}
			}
		}
		if pages > 0 {
			best.More = pages - 1
			result.Found = append(result.Found, best)
		}
	}
	sort.SliceStable(result.Found, func(a, b int) bool { return result.Found[a].score > result.Found[b].score })
	result.Found = result.Found[:min(len(result.Found), mostFound)]
	return result
}

func match(text string, words []string) (score, at int) {
	at = -1
	for _, word := range words {
		if !strings.Contains(text, word) {
			return 0, 0
		}
	}
	if whole := strings.Join(words, " "); len(words) > 1 {
		if at = strings.Index(text, whole); at >= 0 {
			return 100, at
		}
	}
	best := 0
	for from, tries := 0, 0; tries < 200; tries++ {
		next := strings.Index(text[from:], words[0])
		if next < 0 {
			break
		}
		from += next
		near := text[max(0, from-160):min(len(text), from+160)]
		here := 10
		if from == 0 || !strings.ContainsAny(text[from-1:from], "abcdefghijklmnopqrstuvwxyz0123456789") {
			here += 5
		}
		for _, word := range words[1:] {
			if strings.Contains(near, word) {
				here += 10
			}
		}
		if here > best {
			best, at = here, from
		}
		from += len(words[0])
	}
	return best, at
}

func around(text, simple string, at int) string {
	letters := []rune(text)
	middle := len([]rune(simple[:max(0, at)]))
	if count := len([]rune(simple)); count != len(letters) && count > 0 {
		middle = middle * len(letters) / count
	}
	from, to := max(0, middle-aroundWords), min(len(letters), middle+2*aroundWords)
	for from > 0 && from < middle && letters[from-1] != ' ' {
		from++
	}
	for to < len(letters) && to > middle+aroundWords && letters[to] != ' ' {
		to--
	}
	line := strings.TrimSpace(string(letters[from:to]))
	if from > 0 {
		line = "…" + line
	}
	if to < len(letters) {
		line += "…"
	}
	return line
}
