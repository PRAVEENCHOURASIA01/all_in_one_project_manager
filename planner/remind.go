package planner

import (
	"strconv"
	"time"
)

type Reminder struct {
	ID   string    `json:"id"`
	Text string    `json:"text"`
	At   time.Time `json:"at"`
}

func (s *Store) Due(from, to time.Time) []Reminder {
	s.mu.Lock()
	defer s.mu.Unlock()
	due := []Reminder{}
	lead := s.data.Settings.Remind
	if lead < 0 {
		return due
	}
	passed := func(at time.Time) bool { return at.After(from) && !at.After(to) }
	for _, item := range s.data.Items {
		if item.Done != "" || item.Time == "" {
			continue
		}
		at, err := time.ParseInLocation("2006-01-02 15:04", item.Day+" "+item.Time, to.Location())
		if err != nil {
			continue
		}
		again, asked := s.later[item.ID]
		if asked && passed(again) {
			delete(s.later, item.ID)
			due = append(due, Reminder{item.ID, item.Text, at})
			continue
		}
		key := item.ID + item.Day + item.Time
		if s.told[key] || !passed(at) && !passed(at.Add(-time.Duration(lead)*time.Minute)) {
			continue
		}
		if s.told == nil {
			s.told = map[string]bool{}
		}
		s.told[key] = true
		due = append(due, Reminder{item.ID, item.Text, at})
	}
	return due
}

func (s *Store) RemindAgain(id string, at time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.later == nil {
		s.later = map[string]time.Time{}
	}
	s.later[id] = at
}

func (f Focus) Over(at time.Time) (time.Time, bool) {
	if f.Since == 0 || f.Goal <= 0 {
		return time.Time{}, false
	}
	end := time.UnixMilli(f.Since - f.Kept).Add(time.Duration(f.Goal) * time.Minute)
	return end, !end.After(at)
}

func (s *Store) FocusOver(from, to time.Time) (Focus, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	focus := s.data.Settings.Focus
	end, over := focus.Over(to)
	return focus, over && end.After(from)
}

func (r Reminder) When(now time.Time) string {
	clock := r.At.Format("15:04")
	switch minutes := int(r.At.Sub(now).Round(time.Minute).Minutes()); {
	case minutes > 1:
		return "In " + plural(minutes) + ", at " + clock
	case minutes >= -1:
		return "Now"
	}
	return "It was at " + clock
}

func plural(minutes int) string {
	if minutes%60 == 0 {
		if minutes == 60 {
			return "1 hour"
		}
		return strconv.Itoa(minutes/60) + " hours"
	}
	return strconv.Itoa(minutes) + " minutes"
}
