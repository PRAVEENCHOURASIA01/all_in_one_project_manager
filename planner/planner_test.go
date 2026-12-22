package planner

import (
	"encoding/json"
	"os"
	"path/filepath"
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
	for _, field := range []string{`"time":""`, `"done":""`, `"files":[]`, `"tabs":[]`, `"name":""`, `"welcomed":false`} {
		if !strings.Contains(string(sent), field) {
			t.Errorf("%s is missing in %s", field, sent)
		}
	}
}

func TestBadValuesAreRefused(t *testing.T) {
	s, _ := open(t)
	for _, item := range []Item{{}, {ID: "a", Text: "x"}, {ID: "a", Text: "x", Day: "tomorrow"}, {ID: "a", Text: "x", Day: "2026-12-25", Time: "25:00"}, {ID: "a", Day: "2026-12-25"}} {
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
