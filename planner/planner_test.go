package planner

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"
)

type clock struct{ at time.Time }

func (c *clock) now() time.Time { return c.at }

func open(t *testing.T) (*Store, *clock) {
	t.Helper()
	c := &clock{time.Date(2026, 12, 23, 10, 0, 0, 0, time.Local)}
	s, message, err := Open(filepath.Join(t.TempDir(), "Upfront"), c.now)
	check(t, err)
	if message != "" {
		t.Fatalf("a new start should have nothing to say, got %q", message)
	}
	return s, c
}

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func task(id, text string) Item { return Item{ID: id, Text: text, Day: "2026-12-25", Time: "17:00"} }

func TestEverythingIsThereAfterRestart(t *testing.T) {
	s, c := open(t)
	check(t, s.PutItem(task("a", "Submit report")))
	check(t, s.PutItem(task("b", "Call the bank")))
	check(t, s.PutItem(task("a", "Submit the report")))
	check(t, s.RemoveItem("b"))
	check(t, s.PutNote(Note{ID: "n", Title: "Physics", Files: []File{{Path: "/x/a.pdf", Name: "a.pdf"}}}))
	check(t, s.Set(func(settings *Settings) { settings.Theme = "plum"; settings.Name = "Asha" }))

	again, _, err := Open(s.Folder, c.now)
	check(t, err)
	data := again.Data()
	if len(data.Items) != 1 || data.Items[0].Text != "Submit the report" || data.Items[0].Time != "17:00" {
		t.Fatalf("items: %+v", data.Items)
	}
	if len(data.Notes) != 1 || data.Notes[0].Files[0].Name != "a.pdf" || data.Settings.Theme != "plum" || data.Settings.Name != "Asha" {
		t.Fatalf("notes and settings: %+v", data)
	}
}

func TestTheScreenGetsEveryField(t *testing.T) {
	s, _ := open(t)
	check(t, s.PutItem(Item{ID: "a", Text: "Buy milk", Day: "2026-12-25"}))
	check(t, s.PutNote(Note{ID: "n"}))
	sent, err := json.Marshal(s.Data())
	check(t, err)
	for _, field := range []string{`"time":""`, `"done":""`, `"files":[]`, `"tabs":[]`, `"name":""`, `"welcomed":false`, `"numbers":[]`, `"repeat":""`, `"remind":10`} {
		if !strings.Contains(string(sent), field) {
			t.Errorf("%s is missing in %s", field, sent)
		}
	}
}

func TestBadValuesAreRefused(t *testing.T) {
	s, _ := open(t)
	for _, item := range []Item{{}, {ID: "a", Text: "x"}, {ID: "a", Text: "x", Day: "tomorrow"}, {ID: "a", Text: "x", Day: "2026-12-25", Time: "25:00"}, {ID: "a", Day: "2026-12-25"}, {ID: "a", Text: "x", Day: "2026-12-25", Repeat: "sometimes"}, {ID: "a", Text: "x", Day: "2026-12-25", Repeat: "week 1 7"}} {
		if s.PutItem(item) == nil {
			t.Errorf("accepted %+v", item)
		}
	}
	if len(s.Data().Items) != 0 {
		t.Fatal("a refused task was kept")
	}
}

func TestFailedSaveChangesNothing(t *testing.T) {
	s, _ := open(t)
	check(t, s.PutItem(task("a", "Keep me")))
	folder := s.Folder
	s.Folder = filepath.Join(folder, "gone")
	if s.PutItem(task("a", "Lost")) == nil {
		t.Fatal("a failed save must be reported")
	}
	if got := s.Data().Items[0].Text; got != "Keep me" {
		t.Fatalf("the screen would show %q but the disk has the old text", got)
	}
}

func TestManyChangesAtOnce(t *testing.T) {
	s, c := open(t)
	var all sync.WaitGroup
	for i := range 40 {
		all.Go(func() {
			if err := s.PutItem(task(string(rune('A'+i)), "x")); err != nil {
				t.Error(err)
			}
		})
	}
	all.Wait()
	again, _, err := Open(s.Folder, c.now)
	check(t, err)
	if len(again.Data().Items) != 40 {
		t.Fatalf("%d of 40 tasks were saved", len(again.Data().Items))
	}
}

func TestDamagedFileOpensTheBackup(t *testing.T) {
	s, c := open(t)
	check(t, s.PutItem(task("a", "Submit report")))
	check(t, s.BackUp(true))
	for _, bad := range []string{"{ half a fi", "", "{}", "[]", "null"} {
		check(t, os.WriteFile(filepath.Join(s.Folder, fileName), []byte(bad), 0o600))
		c.at = c.at.Add(time.Second)
		again, message, err := Open(s.Folder, c.now)
		check(t, err)
		if len(again.Data().Items) != 1 || !strings.Contains(message, "backup") {
			t.Fatalf("%q: %d items, message %q", bad, len(again.Data().Items), message)
		}
	}
	kept, _ := filepath.Glob(filepath.Join(s.Folder, "damaged *.json"))
	if len(kept) != 5 {
		t.Fatalf("%d of 5 damaged files were kept", len(kept))
	}
}

func TestNewerFileIsLeftAlone(t *testing.T) {
	s, c := open(t)
	path := filepath.Join(s.Folder, fileName)
	check(t, os.WriteFile(path, []byte(`{"version":99,"items":[]}`), 0o600))
	if _, _, err := Open(s.Folder, c.now); err == nil {
		t.Fatal("a file from a newer app must not be opened")
	}
	if raw, _ := os.ReadFile(path); !strings.Contains(string(raw), "99") {
		t.Fatal("the newer file was changed")
	}
}

func TestBackupTiming(t *testing.T) {
	s, c := open(t)
	chosen := t.TempDir()
	check(t, s.SetBackupFolder(chosen))
	name := filepath.Join(chosen, "Upfront 2026-12-23.json")
	count := func() int {
		data, err := read(name)
		check(t, err)
		return len(data.Items)
	}
	check(t, s.PutItem(task("a", "x")))
	check(t, s.BackUp(false))
	if count() != 0 {
		t.Fatal("backed up again too soon")
	}
	c.at = c.at.Add(backupEvery)
	check(t, s.BackUp(false))
	if count() != 1 {
		t.Fatal("the change never reached the backup")
	}
	c.at = c.at.AddDate(0, 0, 1)
	check(t, s.PutItem(task("b", "y")))
	check(t, s.BackUp(false))
	if count() != 1 {
		t.Fatal("yesterday's backup was changed")
	}
	if _, err := os.Stat(filepath.Join(chosen, "Upfront 2026-12-24.json")); err != nil {
		t.Fatal(err)
	}
}

func TestOldBackupsAreClearedButNothingElse(t *testing.T) {
	s, c := open(t)
	chosen := t.TempDir()
	mine := filepath.Join(chosen, "My essay 2020-01-01.json")
	check(t, os.WriteFile(mine, []byte("mine"), 0o600))
	check(t, s.SetBackupFolder(chosen))
	for range keepBackups + 5 {
		c.at = c.at.AddDate(0, 0, 1)
		check(t, s.BackUp(true))
	}
	entries, _ := os.ReadDir(chosen)
	if len(entries) != keepBackups+1 {
		t.Fatalf("%d files, want %d backups and the user's own file", len(entries), keepBackups)
	}
	if raw, _ := os.ReadFile(mine); string(raw) != "mine" {
		t.Fatal("the user's own file was touched")
	}
}

func TestUnpluggedDrive(t *testing.T) {
	s, _ := open(t)
	chosen := filepath.Join(t.TempDir(), "usb")
	check(t, os.Mkdir(chosen, 0o700))
	check(t, s.SetBackupFolder(chosen))
	check(t, os.RemoveAll(chosen))
	check(t, s.PutItem(task("a", "x")))
	if s.BackUp(true) == nil || !strings.Contains(s.BackupStatus().Problem, "plug it in") {
		t.Fatalf("status: %+v", s.BackupStatus())
	}
	if _, err := os.Stat(chosen); err == nil {
		t.Fatal("a missing drive must not be replaced by a new folder")
	}
	if own := s.Backups(); len(own) != 1 || own[0].Items != 1 {
		t.Fatalf("the copy on this computer should still be made: %+v", own)
	}
	check(t, os.Mkdir(chosen, 0o700))
	check(t, s.BackUp(true))
	if problem := s.BackupStatus().Problem; problem != "" {
		t.Fatalf("still complaining: %s", problem)
	}
}

func TestRestoreCanBeUndone(t *testing.T) {
	s, c := open(t)
	check(t, s.PutItem(task("a", "Old")))
	check(t, s.BackUp(true))
	backup := s.Backups()[0].Path
	check(t, s.RemoveItem("a"))
	check(t, s.PutItem(task("b", "New")))
	check(t, s.Set(func(settings *Settings) { settings.Theme = "plum" }))
	c.at = c.at.Add(time.Minute)
	check(t, s.Restore(backup))
	data := s.Data()
	if len(data.Items) != 1 || data.Items[0].Text != "Old" || data.Settings.Theme != "plum" {
		t.Fatalf("after restore: %+v", data)
	}
	before, _ := filepath.Glob(filepath.Join(s.ownBackups(), "Upfront before restore *.json"))
	if len(before) != 1 {
		t.Fatal("what was there before the restore was not kept")
	}
	check(t, s.Restore(before[0]))
	if s.Data().Items[0].Text != "New" {
		t.Fatal("the restore could not be undone")
	}
	bad := filepath.Join(t.TempDir(), "photo.json")
	check(t, os.WriteFile(bad, []byte("not ours"), 0o600))
	if s.Restore(bad) == nil || len(s.Data().Items) != 1 {
		t.Fatal("restoring the wrong file must change nothing")
	}
}

func TestFiles(t *testing.T) {
	s, _ := open(t)
	folder := t.TempDir()
	path := filepath.Join(folder, "Lecture 4.pdf")
	check(t, os.WriteFile(path, []byte("x"), 0o600))
	files := Describe([]string{path, folder, filepath.Join(folder, "nothing")})
	if len(files) != 2 || files[0].Name != "Lecture 4.pdf" || files[0].Folder || !files[1].Folder {
		t.Fatalf("%+v", files)
	}
	if s.Linked(path) {
		t.Fatal("nothing links to it yet")
	}
	check(t, s.PutNote(Note{ID: "n", Files: files}))
	if !s.Linked(path) {
		t.Fatal("the note links to it")
	}
	check(t, os.Remove(path))
	if missing := Missing([]string{path, folder}); len(missing) != 1 || missing[0] != path {
		t.Fatalf("%v", missing)
	}
}

func TestStartingWithTheComputer(t *testing.T) {
	file := filepath.Join(t.TempDir(), "autostart", "upfront.desktop")
	check(t, StartAlone(file, "/home/asha/My Apps/50% $x.AppImage", true))
	written, err := os.ReadFile(file)
	check(t, err)
	if want := `Exec="/home/asha/My Apps/50%% \\$x.AppImage"`; !strings.Contains(string(written), want+"\n") || !StartsAlone(file) {
		t.Fatalf("want %s in:\n%s", want, written)
	}
	check(t, StartAlone(file, "", false))
	check(t, StartAlone(file, "", false))
	if StartsAlone(file) {
		t.Fatal("still starts with the computer")
	}
	if StartAlone(file, "/home/a\nExec=evil", true) == nil {
		t.Fatal("a line break got into the entry")
	}
}

func TestRepeatsAndNumbersAreKept(t *testing.T) {
	s, c := open(t)
	for i, repeat := range []string{"day 1", "week 2 1,3,5", "month 1 31", "year 1 02-29"} {
		check(t, s.PutItem(Item{ID: string(rune('a' + i)), Text: "x", Day: "2026-12-25", Repeat: repeat}))
	}
	check(t, s.PutNumber(Number{ID: "1", Name: "Spent", Unit: "money", Amount: 450.5, About: "food", Day: "2026-12-23"}, Number{ID: "2", Name: "Spent", Amount: 20, Day: "2026-12-23"}))
	if s.PutNumber(Number{ID: "3", Name: "Spent", Day: "soon"}) == nil {
		t.Fatal("accepted a number without a real day")
	}
	check(t, s.BackUp(true))
	check(t, s.RemoveNumber("1", "2"))
	again, _, err := Open(s.Folder, c.now)
	check(t, err)
	if len(again.Data().Numbers) != 0 || again.Data().Items[1].Repeat != "week 2 1,3,5" {
		t.Fatalf("%+v", again.Data())
	}
	check(t, again.Restore(again.Backups()[0].Path))
	if got := again.Data().Numbers; len(got) != 2 || got[0].Amount != 450.5 {
		t.Fatalf("the backup lost the numbers: %+v", got)
	}
}

func TestAFileFromTheFirstVersionStillOpens(t *testing.T) {
	s, c := open(t)
	old := `{"version":1,"items":[{"id":"a","text":"Call","day":"2026-12-23","time":"","done":"","order":1}],"notes":[],"settings":{"theme":"plum","name":"Asha","tabs":[],"backupFolder":"","welcomed":true}}`
	check(t, os.WriteFile(filepath.Join(s.Folder, fileName), []byte(old), 0o600))
	again, message, err := Open(s.Folder, c.now)
	check(t, err)
	data := again.Data()
	if message != "" || len(data.Items) != 1 || data.Settings.Remind != 10 || data.Settings.Name != "Asha" || data.Numbers == nil || data.Version != version {
		t.Fatalf("%q %+v", message, data)
	}
}

func TestReminders(t *testing.T) {
	s, _ := open(t)
	at := func(clock string) time.Time {
		when, err := time.ParseInLocation("2006-01-02 15:04", "2026-12-23 "+clock, time.Local)
		check(t, err)
		return when
	}
	want := func(from, to string, texts ...string) {
		t.Helper()
		got := []string{}
		for _, reminder := range s.Due(at(from), at(to)) {
			got = append(got, reminder.Text)
		}
		if strings.Join(got, ",") != strings.Join(texts, ",") {
			t.Fatalf("%s to %s: got %v, want %v", from, to, got, texts)
		}
	}
	check(t, s.PutItem(
		Item{ID: "a", Text: "Dentist", Day: "2026-12-23", Time: "17:00"},
		Item{ID: "b", Text: "Read", Day: "2026-12-23"},
		Item{ID: "c", Text: "Over", Day: "2026-12-23", Time: "17:00", Done: "2026-12-23"},
		Item{ID: "d", Text: "Friday", Day: "2026-12-25", Time: "17:00"}))
	want("10:00", "16:49")
	want("16:49", "16:50", "Dentist")
	want("16:50", "17:30")
	s.RemindAgain("a", at("17:40"))
	want("17:30", "17:39")
	want("17:39", "17:40", "Dentist")
	want("17:40", "18:30")
	check(t, s.PutItem(Item{ID: "e", Text: "Soon", Day: "2026-12-23", Time: "18:35"}))
	want("18:30", "18:34")
	want("18:34", "18:35", "Soon")
	check(t, s.PutItem(Item{ID: "f", Text: "Slept through", Day: "2026-12-23", Time: "19:30"}))
	want("18:40", "21:00", "Slept through")
	check(t, s.Set(func(settings *Settings) { settings.Remind = -1 }))
	check(t, s.PutItem(Item{ID: "g", Text: "Quiet", Day: "2026-12-23", Time: "22:00"}))
	want("21:00", "23:00")
	dentist := Reminder{At: at("17:00")}
	for clock, words := range map[string]string{"16:50": "In 10 minutes, at 17:00", "16:00": "In 1 hour, at 17:00", "17:00": "Now", "18:00": "It was at 17:00"} {
		if got := dentist.When(at(clock)); got != words {
			t.Errorf("%s: %q, want %q", clock, got, words)
		}
	}
}

func TestStepsLengthsAndChoicesAreKept(t *testing.T) {
	s, c := open(t)
	choices := Choices{Rail: "hours", CountAs: "Worked", Goal: 45, Wrapped: "2026-12-22", Folded: []string{}, Focus: Focus{Item: "a", Text: "Project", Goal: 45, Since: 1000, Kept: 500}}
	check(t, s.PutItem(Item{ID: "a", Text: "Project", Day: "2026-12-23", Time: "16:00", Length: 90, Steps: []Step{{ID: "x", Text: "Outline", Done: true}, {ID: "y", Text: "Write"}}}, Item{ID: "b", Text: "Read", Day: "2026-12-23"}))
	check(t, s.Set(func(settings *Settings) { settings.Choices = choices }))
	again, _, err := Open(s.Folder, c.now)
	check(t, err)
	data := again.Data()
	if got := data.Items[0]; got.Length != 90 || len(got.Steps) != 2 || !got.Steps[0].Done || got.Steps[1].Text != "Write" {
		t.Fatalf("%+v", got)
	}
	if data.Items[1].Steps == nil || !reflect.DeepEqual(data.Settings.Choices, choices) {
		t.Fatalf("%+v", data)
	}
	for _, bad := range []Item{{ID: "c", Text: "Long", Day: "2026-12-23", Length: 1441}, {ID: "c", Text: "Back", Day: "2026-12-23", Length: -5}, {ID: "c", Text: "Empty", Day: "2026-12-23", Steps: []Step{{ID: "z"}}}} {
		if s.PutItem(bad) == nil {
			t.Errorf("%q should not be saved", bad.Text)
		}
	}
}

func TestAFileFromTheSecondVersionStillOpens(t *testing.T) {
	s, c := open(t)
	old := `{"version":2,"items":[{"id":"a","text":"Gym","day":"2026-12-23","time":"07:00","done":"","order":1,"repeat":"day 1","next":""}],"notes":[],"numbers":[{"id":"n","name":"Spent","unit":"money","amount":5,"about":"","day":"2026-12-23","at":1}],"settings":{"theme":"plum","name":"Asha","tabs":[],"backupFolder":"","welcomed":true,"remind":-1,"stay":true,"hinted":true}}`
	check(t, os.WriteFile(filepath.Join(s.Folder, fileName), []byte(old), 0o600))
	again, message, err := Open(s.Folder, c.now)
	check(t, err)
	data := again.Data()
	want := Choices{Rail: "month", Quick: true, CountAs: "Studied", Goal: 25, Folded: []string{}}
	if message != "" || data.Items[0].Repeat != "day 1" || data.Items[0].Steps == nil || len(data.Numbers) != 1 || data.Settings.Remind != -1 || !data.Settings.Stay || !reflect.DeepEqual(data.Settings.Choices, want) {
		t.Fatalf("%q %+v", message, data)
	}
}

func TestTheFocusTimerEndsOnce(t *testing.T) {
	s, c := open(t)
	start := c.at
	set := func(focus Focus) {
		check(t, s.Set(func(settings *Settings) { settings.Focus = focus }))
	}
	over := func(from, to time.Duration) bool {
		_, yes := s.FocusOver(start.Add(from), start.Add(to))
		return yes
	}
	if over(0, time.Hour) {
		t.Fatal("no timer is running")
	}
	set(Focus{Goal: 25, Since: start.UnixMilli()})
	if over(0, 24*time.Minute) || !over(24*time.Minute, 26*time.Minute) || over(26*time.Minute, time.Hour) {
		t.Fatal("it should end once, after 25 minutes")
	}
	set(Focus{Goal: 25, Since: start.UnixMilli(), Kept: (10 * time.Minute).Milliseconds()})
	if !over(14*time.Minute, 16*time.Minute) {
		t.Fatal("the 10 minutes before the pause should count")
	}
	set(Focus{Goal: 25, Kept: (30 * time.Minute).Milliseconds()})
	if over(0, time.Hour) {
		t.Fatal("a paused timer should not end")
	}
}
