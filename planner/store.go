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
	"sync"
	"time"
)

type Item struct {
	ID     string  `json:"id"`
	Text   string  `json:"text"`
	Day    string  `json:"day"`
	Time   string  `json:"time"`
	Done   string  `json:"done"`
	Order  float64 `json:"order"`
	Repeat string  `json:"repeat"`
	Next   string  `json:"next"`
	Length int     `json:"length"`
	Steps  []Step  `json:"steps"`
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
}

type Settings struct {
	Theme        string   `json:"theme"`
	Name         string   `json:"name"`
	Tabs         []string `json:"tabs"`
	BackupFolder string   `json:"backupFolder"`
	Welcomed     bool     `json:"welcomed"`
	Remind       int      `json:"remind"`
	Stay         bool     `json:"stay"`
	Hinted       bool     `json:"hinted"`
	Choices
}

type Choices struct {
	Rail    string `json:"rail"`
	Quick   bool   `json:"quick"`
	Wrapped string `json:"wrapped"`
	CountAs string `json:"countAs"`
	Goal    int    `json:"goal"`
	Focus   Focus  `json:"focus"`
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
	Settings Settings `json:"settings"`
}

const (
	fileName = "upfront.json"
	version  = 3
)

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
}

func empty() Data {
	return Data{Version: version, Items: []Item{}, Notes: []Note{}, Numbers: []Number{}, Settings: Settings{Theme: "auto", Tabs: []string{}, Remind: 10, Choices: Choices{Rail: "month", Quick: true, CountAs: "Studied", Goal: 25}}}
}

func Open(folder string, now func() time.Time) (*Store, string, error) {
	s := &Store{Folder: folder, Now: now, data: empty()}
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return nil, "", err
	}
	path := filepath.Join(folder, fileName)
	data, err := read(path)
	switch {
	case err == nil:
		s.data = data
		return s, "", nil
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
	data.Version = version
	return data, nil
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
	}
	return s.change(func(data *Data) error {
		for _, note := range notes {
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
	return s.change(func(data *Data) error {
		data.Notes = slices.DeleteFunc(data.Notes, func(n Note) bool { return slices.Contains(ids, n.ID) })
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
