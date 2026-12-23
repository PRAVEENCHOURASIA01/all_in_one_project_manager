package planner

import (
	"cmp"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
)

const (
	versionEvery = 5 * time.Minute
	newVersions  = 20
	allVersions  = 80
)

type Version struct {
	When int64 `json:"when"`
	Size int   `json:"size"`
}

func (s *Store) versionsOf(id string) string {
	safe := strings.Map(func(r rune) rune {
		if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' {
			return r
		}
		return '_'
	}, id)
	return filepath.Join(s.Folder, "Versions", safe)
}

func (s *Store) keepVersion(note Note, always bool) {
	if strings.TrimSpace(note.Text) == "" {
		return
	}
	now := s.Now()
	if s.kept == nil {
		s.kept = map[string]time.Time{}
	}
	if last, ok := s.kept[note.ID]; ok && !always && now.Sub(last) < versionEvery {
		return
	}
	folder := s.versionsOf(note.ID)
	if os.MkdirAll(folder, 0o700) != nil {
		return
	}
	when := note.Updated
	if when <= 0 {
		when = now.UnixMilli()
	}
	if os.WriteFile(filepath.Join(folder, strconv.FormatInt(when, 10)+".md"), []byte(note.Text), 0o600) == nil {
		s.kept[note.ID] = now
		thin(folder)
	}
}

func (s *Store) KeepNow(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if at := slices.IndexFunc(s.data.Notes, func(n Note) bool { return n.ID == id }); at >= 0 {
		s.keepVersion(s.data.Notes[at], true)
	}
}

func stamps(folder string) []Version {
	list := []Version{}
	entries, _ := os.ReadDir(folder)
	for _, entry := range entries {
		when, err := strconv.ParseInt(strings.TrimSuffix(entry.Name(), ".md"), 10, 64)
		info, infoErr := entry.Info()
		if err == nil && infoErr == nil && info.Mode().IsRegular() {
			list = append(list, Version{when, int(info.Size())})
		}
	}
	slices.SortFunc(list, func(a, b Version) int { return cmp.Compare(b.When, a.When) })
	return list
}

func thin(folder string) {
	days := map[string]bool{}
	for i, version := range stamps(folder) {
		day := time.UnixMilli(version.When).Format(time.DateOnly)
		if i >= newVersions && days[day] || i >= allVersions {
			os.Remove(filepath.Join(folder, strconv.FormatInt(version.When, 10)+".md"))
		}
		days[day] = true
	}
}

func (s *Store) Versions(id string) []Version { return stamps(s.versionsOf(id)) }

func (s *Store) Version(id string, when int64) (string, error) {
	raw, err := os.ReadFile(filepath.Join(s.versionsOf(id), strconv.FormatInt(when, 10)+".md"))
	if err != nil {
		return "", errors.New("this older version is not there any more")
	}
	return string(raw), nil
}
