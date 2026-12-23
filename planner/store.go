package planner

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

type Item struct {
	ID     string   `json:"id"`
	Text   string   `json:"text"`
	Day    string   `json:"day"`
	Time   string   `json:"time"`
	Done   string   `json:"done"`
	Order  float64  `json:"order"`
	Repeat string   `json:"repeat"`
	Next   string   `json:"next"`
	Length int      `json:"length"`
	Steps  []Step   `json:"steps"`
	Book   string   `json:"book,omitempty"`
	Tags   []string `json:"tags,omitempty"`
	Level  int      `json:"level,omitempty"`
	Doing  bool     `json:"doing,omitempty"`
}

type Step struct {
	ID   string `json:"id"`
	Text string `json:"text"`
	Done bool   `json:"done"`
}

type Number struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Unit   string  `json:"unit"`
	Amount float64 `json:"amount"`
	About  string  `json:"about"`
	Day    string  `json:"day"`
	At     int64   `json:"at"`
}

type File struct {
	Path   string `json:"path"`
	Name   string `json:"name"`
	Folder bool   `json:"folder"`
}

type Note struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Text    string `json:"text"`
	Files   []File `json:"files"`
	Updated int64  `json:"updated"`
	Kind    string `json:"kind,omitempty"`
	Book    string `json:"book,omitempty"`
	Day     string `json:"day,omitempty"`
	Pattern bool   `json:"pattern,omitempty"`
	Gone    int64  `json:"gone,omitempty"`
	Head    string `json:"head,omitempty"`
}

type Book struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Colour string  `json:"colour"`
	Order  float64 `json:"order"`
}

type Card struct {
	ID    string `json:"id"`
	Level int    `json:"level"`
	Due   string `json:"due"`
	Right int    `json:"right"`
	Wrong int    `json:"wrong"`
	Off   bool   `json:"off,omitempty"`
}

type Settings struct {
	Theme        string     `json:"theme"`
	Name         string     `json:"name"`
	Tabs         []string   `json:"tabs"`
	BackupFolder string     `json:"backupFolder"`
	Welcomed     bool       `json:"welcomed"`
	Remind       int        `json:"remind"`
	Stay         bool       `json:"stay"`
	Hinted       bool       `json:"hinted"`
	Background   Background `json:"background"`
	NotesFolder  string     `json:"notesFolder"`
	Choices
}

type Background struct {
	Kind    string   `json:"kind"`
	Colours []string `json:"colours"`
	Shades  []string `json:"shades"`
	Dark    bool     `json:"dark"`
}

type Choices struct {
	Rail    string   `json:"rail"`
	Quick   bool     `json:"quick"`
	Wrapped string   `json:"wrapped"`
	CountAs string   `json:"countAs"`
	Goal    int      `json:"goal"`
	Focus   Focus    `json:"focus"`
	Board   bool     `json:"board"`
	Beside  string   `json:"beside"`
	Folded  []string `json:"folded"`
	Voice   string   `json:"voice"`
	Pace    float64  `json:"pace"`
}

type Focus struct {
	Item  string `json:"item"`
	Text  string `json:"text"`
	Goal  int    `json:"goal"`
	Since int64  `json:"since"`
	Kept  int64  `json:"kept"`
}

type Data struct {
	Version  int      `json:"version"`
	Items    []Item   `json:"items"`
	Notes    []Note   `json:"notes"`
	Numbers  []Number `json:"numbers"`
	Books    []Book   `json:"books"`
	Cards    []Card   `json:"cards"`
	Settings Settings `json:"settings"`
	was      int
}

const (
	fileName = "upfront.json"
	version  = 4
)

var colourShape = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
var timeShape = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)
var repeatShape = regexp.MustCompile(`^(day [1-9]\d{0,2}|week [1-9]\d? [0-6](,[0-6]){0,6}|month [1-9]\d? ([1-9]|[12]\d|3[01])|year [1-9]\d? (0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]))$`)

type Store struct {
	Folder string
	Now    func() time.Time

	mu         sync.Mutex
	data       Data
	unbacked   bool
	lastBackup time.Time
	backing    sync.Mutex
	problem    string
	told       map[string]bool
	later      map[string]time.Time
	filing     sync.Mutex
	filed      *shelf
	trouble    string
	kept       map[string]time.Time
	reader     *reader
}

func empty() Data {
	return Data{Version: version, Items: []Item{}, Notes: []Note{}, Numbers: []Number{}, Books: []Book{}, Cards: []Card{}, Settings: Settings{Theme: "auto", Tabs: []string{}, Remind: 10, Background: Background{Colours: []string{}, Shades: []string{}}, Choices: Choices{Rail: "month", Quick: true, CountAs: "Studied", Goal: 25, Folded: []string{}}}}
}

func Open(folder string, now func() time.Time) (*Store, string, error) {
	s := &Store{Folder: folder, Now: now, data: empty(), reader: newReader()}
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return nil, "", err
	}
	path := filepath.Join(folder, fileName)
	data, err := read(path)
	switch {
	case err == nil:
		s.data = data
		return s, s.moveOn(path), nil
	case errors.Is(err, fs.ErrNotExist):
		return s, "", nil
	case errors.Is(err, errDamaged):
		aside := filepath.Join(folder, "damaged "+now().Format("2006-01-02 150405")+".json")
		if err := os.Rename(path, aside); err != nil {
			return nil, "", err
		}
		for _, backup := range s.Backups() {
			if data, err := read(backup.Path); err == nil {
				s.data = data
				return s, "Your data file was damaged, so Upfront opened the backup from " + backup.When.Format("2 January, 15:04") + ".", s.save()
			}
		}
		return s, "Your data file was damaged and there was no backup to open. The damaged file is kept at " + aside + ".", nil
	}
	return nil, "", err
}

var errDamaged = errors.New("this file is damaged or was not made by Upfront")

func read(path string) (Data, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return Data{}, err
	}
	data := empty()
	data.Version = 0
	if err := json.Unmarshal(raw, &data); err != nil || data.Version == 0 {
		return Data{}, errDamaged
	}
	if data.Version > version {
		return Data{}, errors.New("this file was made by a newer Upfront. Update the app, then try again")
	}
	if data.Items == nil {
		data.Items = []Item{}
	}
	if data.Notes == nil {
		data.Notes = []Note{}
	}
	if data.Numbers == nil {
		data.Numbers = []Number{}
	}
	for i := range data.Items {
		if data.Items[i].Steps == nil {
			data.Items[i].Steps = []Step{}
		}
	}
	if data.Books == nil {
		data.Books = []Book{}
	}
	if data.Cards == nil {
		data.Cards = []Card{}
	}
	if data.Settings.Folded == nil {
		data.Settings.Folded = []string{}
	}
	data.was, data.Version = data.Version, version
	return data, nil
}

const keepGone = 30 * 24 * time.Hour

func (s *Store) moveOn(path string) string {
	limit := s.Now().Add(-keepGone).UnixMilli()
	s.data.Notes = slices.DeleteFunc(s.data.Notes, func(n Note) bool {
		old := n.Gone > 0 && n.Gone < limit
		if old {
			os.RemoveAll(s.versionsOf(n.ID))
		}
		return old
	})
	if s.data.was == version {
		return ""
	}
	raw, err := os.ReadFile(path)
	if err == nil {
		err = os.MkdirAll(s.ownBackups(), 0o700)
	}
	if err == nil {
		err = os.WriteFile(filepath.Join(s.ownBackups(), "Upfront before update "+s.Now().Format("2006-01-02 150405")+".json"), raw, 0o600)
	}
	if err != nil {
		return "Upfront could not make a backup before this update. Check that there is free space on your disk."
	}
	return ""
}

func write(path string, data Data) error {
	raw, err := json.MarshalIndent(data, "", " ")
	if err != nil {
		return err
	}
	file, err := os.CreateTemp(filepath.Dir(path), ".upfront-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	_, err = file.Write(raw)
	if err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

func (s *Store) save() error {
	return write(filepath.Join(s.Folder, fileName), s.data)
}

func (s *Store) copyData() Data {
	data := s.data
	data.Items = slices.Clone(data.Items)
	data.Notes = slices.Clone(data.Notes)
	data.Numbers = slices.Clone(data.Numbers)
	data.Books = slices.Clone(data.Books)
	data.Cards = slices.Clone(data.Cards)
	return data
}

func (s *Store) Data() Data {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.copyData()
}

func (s *Store) change(edit func(*Data) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	before := s.data
	s.data = s.copyData()
	err := edit(&s.data)
	if err == nil {
		err = s.save()
	}
	if err != nil {
		s.data = before
		return err
	}
	s.unbacked = true
	return nil
}

func (s *Store) PutItem(items ...Item) error {
	for i, item := range items {
		if item.ID == "" || item.Text == "" {
			return errors.New("this task is not complete")
		}
		if item.Length < 0 || item.Length > 24*60 {
			return fmt.Errorf("%d minutes is not a length for a task", item.Length)
		}
		if slices.ContainsFunc(item.Steps, func(s Step) bool { return s.ID == "" || s.Text == "" }) {
			return errors.New("a step of this task is not complete")
		}
		if item.Steps == nil {
			items[i].Steps = []Step{}
		}
		if _, err := time.Parse(time.DateOnly, item.Day); err != nil {
			return fmt.Errorf("%q is not a day", item.Day)
		}
		if item.Time != "" && !timeShape.MatchString(item.Time) {
			return fmt.Errorf("%q is not a time", item.Time)
		}
		if item.Repeat != "" && !repeatShape.MatchString(item.Repeat) {
			return fmt.Errorf("%q is not a way to repeat", item.Repeat)
		}
		if item.Level < 0 || item.Level > 3 {
			return fmt.Errorf("%d is not a level", item.Level)
		}
	}
	return s.change(func(data *Data) error {
		for _, item := range items {
			data.Items = put(data.Items, item, func(i Item) string { return i.ID })
		}
		return nil
	})
}

func (s *Store) PutNote(notes ...Note) error {
	for i := range notes {
		if notes[i].ID == "" {
			return errors.New("this note is not complete")
		}
		if notes[i].Files == nil {
			notes[i].Files = []File{}
		}
		if notes[i].Kind != "" && notes[i].Kind != "board" {
			return fmt.Errorf("%q is not a kind of note", notes[i].Kind)
		}
		if notes[i].Day != "" {
			if _, err := time.Parse(time.DateOnly, notes[i].Day); err != nil {
				return fmt.Errorf("%q is not a day", notes[i].Day)
			}
		}
	}
	return s.change(func(data *Data) error {
		for _, note := range notes {
			if at := slices.IndexFunc(data.Notes, func(old Note) bool { return old.ID == note.ID }); at >= 0 && data.Notes[at].Text != note.Text {
				s.keepVersion(data.Notes[at], false)
			}
			data.Notes = put(data.Notes, note, func(n Note) string { return n.ID })
		}
		return nil
	})
}

func (s *Store) PutNumber(numbers ...Number) error {
	for _, number := range numbers {
		if number.ID == "" || number.Name == "" {
			return errors.New("this number is not complete")
		}
		if _, err := time.Parse(time.DateOnly, number.Day); err != nil {
			return fmt.Errorf("%q is not a day", number.Day)
		}
	}
	return s.change(func(data *Data) error {
		for _, number := range numbers {
			data.Numbers = put(data.Numbers, number, func(n Number) string { return n.ID })
		}
		return nil
	})
}

func (s *Store) PutBook(books ...Book) error {
	for _, book := range books {
		if book.ID == "" || strings.TrimSpace(book.Name) == "" {
			return errors.New("this notebook has no name")
		}
		if !colourShape.MatchString(book.Colour) {
			return fmt.Errorf("%q is not a colour", book.Colour)
		}
	}
	return s.change(func(data *Data) error {
		for _, book := range books {
			data.Books = put(data.Books, book, func(b Book) string { return b.ID })
		}
		return nil
	})
}

func (s *Store) PutCard(cards ...Card) error {
	for _, card := range cards {
		if card.ID == "" {
			return errors.New("this card is not complete")
		}
		if card.Due != "" {
			if _, err := time.Parse(time.DateOnly, card.Due); err != nil {
				return fmt.Errorf("%q is not a day", card.Due)
			}
		}
	}
	return s.change(func(data *Data) error {
		for _, card := range cards {
			data.Cards = put(data.Cards, card, func(c Card) string { return c.ID })
		}
		return nil
	})
}

func put[T any](list []T, value T, id func(T) string) []T {
	at := slices.IndexFunc(list, func(old T) bool { return id(old) == id(value) })
	if at < 0 {
		return append(list, value)
	}
	list[at] = value
	return list
}

func (s *Store) RemoveItem(ids ...string) error {
	return s.change(func(data *Data) error {
		data.Items = slices.DeleteFunc(data.Items, func(i Item) bool { return slices.Contains(ids, i.ID) })
		return nil
	})
}

func (s *Store) RemoveNote(ids ...string) error {
	err := s.change(func(data *Data) error {
		data.Notes = slices.DeleteFunc(data.Notes, func(n Note) bool { return slices.Contains(ids, n.ID) })
		return nil
	})
	if err == nil {
		for _, id := range ids {
			os.RemoveAll(s.versionsOf(id))
		}
	}
	return err
}

func (s *Store) RemoveBook(ids ...string) error {
	return s.change(func(data *Data) error {
		data.Books = slices.DeleteFunc(data.Books, func(b Book) bool { return slices.Contains(ids, b.ID) })
		for i := range data.Notes {
			if slices.Contains(ids, data.Notes[i].Book) {
				data.Notes[i].Book = ""
			}
		}
		for i := range data.Items {
			if slices.Contains(ids, data.Items[i].Book) {
				data.Items[i].Book = ""
			}
		}
		return nil
	})
}

func (s *Store) RemoveCard(ids ...string) error {
	return s.change(func(data *Data) error {
		data.Cards = slices.DeleteFunc(data.Cards, func(c Card) bool { return slices.Contains(ids, c.ID) })
		return nil
	})
}

func (s *Store) RemoveNumber(ids ...string) error {
	return s.change(func(data *Data) error {
		data.Numbers = slices.DeleteFunc(data.Numbers, func(n Number) bool { return slices.Contains(ids, n.ID) })
		return nil
	})
}

func (s *Store) Set(edit func(*Settings)) error {
	return s.change(func(data *Data) error {
		edit(&data.Settings)
		return nil
	})
}

func (s *Store) SetBackground(background Background) error {
	if background.Kind != "" && (len(background.Shades) == 0 || len(background.Shades) > 4 || len(background.Colours) != len(background.Shades)) {
		return errors.New("this background is not complete")
	}
	for _, colour := range slices.Concat(background.Colours, background.Shades) {
		if !colourShape.MatchString(colour) {
			return fmt.Errorf("%q is not a colour", colour)
		}
	}
	return s.Set(func(settings *Settings) { settings.Background = background })
}

func (s *Store) Linked(path string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, note := range s.data.Notes {
		for _, file := range note.Files {
			if file.Path == path {
				return true
			}
		}
	}
	return false
}

func Describe(paths []string) []File {
	files := []File{}
	for _, path := range paths {
		if info, err := os.Stat(path); err == nil {
			files = append(files, File{Path: path, Name: filepath.Base(path), Folder: info.IsDir()})
		}
	}
	return files
}

func Missing(paths []string) []string {
	missing := []string{}
	for _, path := range paths {
		if _, err := os.Stat(path); err != nil {
			missing = append(missing, path)
		}
	}
	return missing
}
