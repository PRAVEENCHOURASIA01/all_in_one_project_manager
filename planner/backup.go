package planner

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"time"
)

const (
	keepBackups = 30
	backupEvery = 5 * time.Minute

	backedPictures = "Upfront pictures"
)

var dailyShape = regexp.MustCompile(`^Upfront \d{4}-\d{2}-\d{2}\.json$`)
var backupShape = regexp.MustCompile(`^Upfront (before (?:restore|update) )?\d{4}-\d{2}-\d{2}( \d{6})?\.json$`)

type Backup struct {
	Path  string    `json:"path"`
	When  time.Time `json:"when"`
	Items int       `json:"items"`
	Notes int       `json:"notes"`
	Mine  bool      `json:"mine"`
}

type BackupStatus struct {
	Folder  string   `json:"folder"`
	Problem string   `json:"problem"`
	List    []Backup `json:"list"`
}

func (s *Store) ownBackups() string { return filepath.Join(s.Folder, "Backups") }

func (s *Store) BackUp(now bool) error {
	s.backing.Lock()
	defer s.backing.Unlock()
	s.mu.Lock()
	at := s.Now()
	due := s.unbacked && (at.Sub(s.lastBackup) >= backupEvery || at.Format(time.DateOnly) != s.lastBackup.Format(time.DateOnly))
	if !now && !due {
		s.mu.Unlock()
		return nil
	}
	data := s.copyData()
	s.unbacked = false
	s.lastBackup = at
	s.mu.Unlock()

	name := "Upfront " + at.Format(time.DateOnly) + ".json"
	own := s.ownBackups()
	err := os.MkdirAll(own, 0o700)
	if err == nil {
		err = write(filepath.Join(own, name), data)
	}
	prune(own)

	problem := ""
	if folder := data.Settings.BackupFolder; folder != "" {
		if chosenErr := write(filepath.Join(folder, name), data); chosenErr != nil {
			problem = "Upfront can't write to " + folder + "."
			if errors.Is(chosenErr, fs.ErrNotExist) {
				problem = "Upfront can't find " + folder + ". If it's on a drive, plug it in."
			}
			err = errors.Join(err, chosenErr)
		} else {
			prune(folder)
			if err := copyPictures(filepath.Join(s.NotesFolder(), picturesName), filepath.Join(folder, backedPictures), true); err != nil {
				problem = "Upfront could not copy the pictures of your notes to " + folder + "."
			}
		}
	}
	s.mu.Lock()
	s.problem = problem
	if err != nil {
		s.unbacked = true
	}
	s.mu.Unlock()
	return err
}

func prune(folder string) {
	names := []string{}
	entries, _ := os.ReadDir(folder)
	for _, entry := range entries {
		if entry.Type().IsRegular() && dailyShape.MatchString(entry.Name()) {
			names = append(names, entry.Name())
		}
	}
	slices.Sort(names)
	for len(names) > keepBackups {
		os.Remove(filepath.Join(folder, names[0]))
		names = names[1:]
	}
}

func (s *Store) Backups() []Backup {
	s.mu.Lock()
	chosen := s.data.Settings.BackupFolder
	s.mu.Unlock()
	list := []Backup{}
	for _, folder := range []string{chosen, s.ownBackups()} {
		if folder == "" {
			continue
		}
		entries, _ := os.ReadDir(folder)
		for _, entry := range entries {
			info, err := entry.Info()
			if err != nil || !info.Mode().IsRegular() || !backupShape.MatchString(entry.Name()) {
				continue
			}
			path := filepath.Join(folder, entry.Name())
			data, err := read(path)
			if err != nil {
				continue
			}
			list = append(list, Backup{Path: path, When: info.ModTime(), Items: len(data.Items), Notes: len(data.Notes), Mine: folder == chosen})
		}
	}
	slices.SortStableFunc(list, func(a, b Backup) int { return b.When.Compare(a.When) })
	return list
}

func (s *Store) BackupStatus() BackupStatus {
	list := s.Backups()
	s.mu.Lock()
	defer s.mu.Unlock()
	return BackupStatus{Folder: s.data.Settings.BackupFolder, Problem: s.problem, List: list}
}

func (s *Store) SetBackupFolder(folder string) error {
	if folder != "" {
		if err := write(filepath.Join(folder, "Upfront "+s.Now().Format(time.DateOnly)+".json"), s.Data()); err != nil {
			return err
		}
	}
	if err := s.Set(func(settings *Settings) { settings.BackupFolder = folder }); err != nil {
		return err
	}
	return s.BackUp(true)
}

func (s *Store) Restore(path string) error {
	data, err := read(path)
	if err != nil {
		return err
	}
	own := s.ownBackups()
	if err := os.MkdirAll(own, 0o700); err != nil {
		return err
	}
	if err := write(filepath.Join(own, "Upfront before restore "+s.Now().Format("2006-01-02 150405")+".json"), s.Data()); err != nil {
		return err
	}
	if err := copyPictures(filepath.Join(filepath.Dir(path), backedPictures), filepath.Join(s.NotesFolder(), picturesName), false); err != nil {
		return err
	}
	return s.change(func(current *Data) error {
		current.Items, current.Notes, current.Numbers, current.Books, current.Cards = data.Items, data.Notes, data.Numbers, data.Books, data.Cards
		return nil
	})
}
