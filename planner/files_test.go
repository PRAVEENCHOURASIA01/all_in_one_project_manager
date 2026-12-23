package planner

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func fresh(t *testing.T) (*Store, *clock, string) {
	t.Helper()
	s, c := open(t)
	return s, c, filepath.Join(s.Folder, "Notes")
}

func look(t *testing.T, root string) map[string]string {
	t.Helper()
	all := map[string]string{}
	filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err == nil && !entry.IsDir() {
			raw, _ := os.ReadFile(path)
			inside, _ := filepath.Rel(root, path)
			all[filepath.ToSlash(inside)] = string(raw)
		}
		return nil
	})
	return all
}

func same(t *testing.T, got map[string]string, want map[string]string) {
	t.Helper()
	if len(got) != len(want) {
		t.Errorf("got %d files %q, want %d", len(got), keys(got), len(want))
	}
	for name, text := range want {
		if have, ok := got[name]; !ok || have != text {
			t.Errorf("%s: got %q (there: %v), want %q", name, have, ok, text)
		}
	}
}

func keys(all map[string]string) []string {
	names := []string{}
	for name := range all {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}

func outside(t *testing.T, path, text string, at time.Time) {
	t.Helper()
	check(t, os.MkdirAll(filepath.Dir(path), 0o755))
	check(t, os.WriteFile(path, []byte(text), 0o644))
	check(t, os.Chtimes(path, at, at))
}

func note(s *Store, id string) Note {
	for _, n := range s.Data().Notes {
		if n.ID == id {
			return n
		}
	}
	return Note{}
}

func TestNotesBecomeFiles(t *testing.T) {
	s, _, root := fresh(t)
	check(t, s.PutBook(Book{ID: "b1", Name: "Physics: light", Colour: "#d8663f"}))
	check(t, s.PutNote(
		Note{ID: "1", Title: "Plan", Text: "# Hi\n- one"},
		Note{ID: "2", Text: "First **line** here\nmore"},
		Note{ID: "3", Title: "Lab", Text: "![](Pictures/a.png)", Book: "b1", Files: []File{{Path: "/x/y.pdf", Name: "y.pdf"}, {Path: "/x/z", Name: "z", Folder: true}}},
		Note{ID: "4"},
		Note{ID: "5", Title: "Plan", Text: "another"},
		Note{ID: "6", Day: "2026-12-23", Text: "today"},
		Note{ID: "7", Title: "A/B: test?", Text: "odd"},
		Note{ID: "8", Title: "con", Text: "x"},
		Note{ID: "9", Title: "Wall", Kind: "board", Text: `{"nodes":[],"edges":[]}`},
		Note{ID: "10", Title: "Exam", Text: "t", Pattern: true},
		Note{ID: "11", Title: "Old", Text: "gone", Gone: 5},
	))
	check(t, s.FileNotes())
	want := map[string]string{
		"Plan.md":                   "# Hi\n- one\n",
		"First line here.md":        "First **line** here\nmore\n",
		"Physics light/Lab.md":      "---\nfiles:\n  - \"/x/y.pdf\"\n  - \"/x/z/\"\n---\n![](../Pictures/a.png)\n",
		"Plan 2.md":                 "another\n",
		"Daily notes/2026-12-23.md": "today\n",
		"A B test.md":               "---\ntitle: \"A/B: test?\"\n---\nodd\n",
		"con_.md":                   "---\ntitle: \"con\"\n---\nx\n",
		"Wall.canvas":               `{"nodes":[],"edges":[]}`,
		"Templates/Exam.md":         "t\n",
	}
	if os.PathSeparator == '\\' {
		want["Physics light/Lab.md"] = "---\nfiles:\n  - \"/x/y.pdf\"\n  - \"/x/z\\\\\"\n---\n![](../Pictures/a.png)\n"
	}
	same(t, look(t, root), want)
	changes, err := s.Gather()
	check(t, err)
	if len(changes.Notes) != 0 {
		t.Errorf("nothing changed outside, but got %+v", changes.Notes)
	}
	check(t, s.FileNotes())
	same(t, look(t, root), want)
}

func TestRenamingMovesTheFile(t *testing.T) {
	s, _, root := fresh(t)
	check(t, s.PutBook(Book{ID: "b", Name: "Maths", Colour: "#d8663f"}))
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "a"}, Note{ID: "2", Title: "Other", Text: "b"}))
	check(t, s.FileNotes())
	check(t, s.PutNote(Note{ID: "1", Title: "New plan", Text: "a", Book: "b"}))
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"Maths/New plan.md": "a\n", "Other.md": "b\n"})
	check(t, s.PutBook(Book{ID: "b", Name: "Algebra", Colour: "#d8663f"}))
	check(t, s.PutNote(Note{ID: "2", Title: "other", Text: "b"}))
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"Algebra/New plan.md": "a\n", "other.md": "b\n"})
	n := note(s, "1")
	n.Gone = 1
	check(t, s.PutNote(n))
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"other.md": "b\n"})
	n.Gone = 0
	check(t, s.PutNote(n))
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"Algebra/New plan.md": "a\n", "other.md": "b\n"})
}

func TestChangesMadeOutside(t *testing.T) {
	s, c, root := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "a", Updated: c.at.UnixMilli()}, Note{ID: "2", Text: "no title", Updated: c.at.UnixMilli()}))
	check(t, s.FileNotes())
	later := c.at.Add(time.Hour)
	outside(t, filepath.Join(root, "Plan.md"), "a\nb\n", later)
	outside(t, filepath.Join(root, "no title.md"), "no title, changed\n", later)
	outside(t, filepath.Join(root, "Biology", "Unit 1", "Cells.md"), "---\ntags: [x]\nfiles:\n  - '/a/it''s.pdf'\n---\nCells ![](img/c.png)\n", later)
	outside(t, filepath.Join(root, "Daily notes", "2026-12-22.md"), "yesterday", later)
	outside(t, filepath.Join(root, ".obsidian", "x.md"), "hidden", later)
	changes, err := s.Gather()
	check(t, err)
	if len(changes.Notes) != 4 || len(changes.Books) != 1 || changes.Books[0].Name != "Biology" {
		t.Fatalf("got %+v", changes)
	}
	if n := note(s, "1"); n.Text != "a\nb" || n.Title != "Plan" || n.Updated != later.UnixMilli() {
		t.Errorf("got %+v", n)
	}
	if n := note(s, "2"); n.Text != "no title, changed" || n.Title != "" {
		t.Errorf("got %+v", n)
	}
	if old, err := s.Version("1", c.at.UnixMilli()); err != nil || old != "a" {
		t.Errorf("the older text was not kept: %q %v", old, err)
	}
	at := slices.IndexFunc(changes.Notes, func(n Note) bool { return n.Title == "Cells" })
	cells := changes.Notes[at]
	if cells.Book != changes.Books[0].ID || cells.Text != "Cells ![](Biology/Unit%201/img/c.png)" || cells.Head != "tags: [x]\n" || len(cells.Files) != 1 || cells.Files[0].Path != "/a/it's.pdf" {
		t.Errorf("got %+v", cells)
	}
	before := look(t, root)
	check(t, s.FileNotes())
	after := look(t, root)
	if before["Biology/Unit 1/Cells.md"] != after["Biology/Unit 1/Cells.md"] {
		t.Error("a file nobody changed in the app was written again")
	}
	cells.Text += "\nmore"
	cells.Title = "Cell parts"
	check(t, s.PutNote(cells))
	check(t, s.FileNotes())
	if got := look(t, root)["Biology/Unit 1/Cell parts.md"]; got != "---\ntags: [x]\nfiles:\n  - \"/a/it's.pdf\"\n---\nCells ![](img/c.png)\nmore\n" {
		t.Errorf("got %q in %q", got, keys(look(t, root)))
	}
}

func TestPicturesInFoldersWithAnyName(t *testing.T) {
	for _, folder := range []string{"Bio", "Unit 1", "भौतिकी", "A (b)/50% off"} {
		for _, link := range []string{"Pictures/a%20b.png", "x.png", "../y.png"} {
			text := "see ![one|200](" + link + ") and [web](https://a.com/b) ![](https://a.com/c.png)"
			inside := movePictures(text, folder, false)
			if back := movePictures(inside, folder, true); back != text {
				t.Errorf("%s %s: %q became %q", folder, link, inside, back)
			}
		}
	}
	if got := movePictures("![](%E0%A4%AD%E0%A5%8C%E0%A4%A4%E0%A4%BF%E0%A4%95%E0%A5%80/x.png)", "भौतिकी", true); got != "![](x.png)" {
		t.Errorf("got %q", got)
	}
}

func TestFilesMovedOrLostOutside(t *testing.T) {
	s, c, root := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "long enough text"}, Note{ID: "2", Title: "Keep", Text: "keep me"}))
	check(t, s.FileNotes())
	check(t, os.MkdirAll(filepath.Join(root, "Work"), 0o755))
	check(t, os.Rename(filepath.Join(root, "Plan.md"), filepath.Join(root, "Work", "Big plan.md")))
	check(t, os.Remove(filepath.Join(root, "Keep.md")))
	changes, err := s.Gather()
	check(t, err)
	if len(changes.Notes) != 1 || changes.Notes[0].ID != "1" || changes.Notes[0].Title != "Big plan" || changes.Notes[0].Book == "" {
		t.Fatalf("got %+v", changes)
	}
	if len(s.Data().Notes) != 2 {
		t.Fatal("a note was lost")
	}
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"Work/Big plan.md": "long enough text\n", "Keep.md": "keep me\n"})

	outside(t, filepath.Join(root, "Keep.md"), "their words\n", c.at.Add(-time.Hour))
	check(t, s.PutNote(Note{ID: "2", Title: "Keep", Text: "my words", Updated: c.at.UnixMilli()}))
	_, err = s.Gather()
	check(t, err)
	check(t, s.FileNotes())
	if got := look(t, root)["Keep.md"]; got != "my words\n" || note(s, "2").Text != "my words" {
		t.Errorf("the newer words should win, got %q", got)
	}
	if old, err := s.Version("2", c.at.Add(-time.Hour).UnixMilli()); err != nil || old != "their words" {
		t.Errorf("the other words were lost: %q %v", old, err)
	}
	outside(t, filepath.Join(root, "Keep.md"), "again theirs\n", c.at.Add(2*time.Hour))
	check(t, s.PutNote(Note{ID: "2", Title: "Keep", Text: "typed at the same time", Updated: c.at.Add(3 * time.Hour).UnixMilli()}))
	check(t, s.FileNotes())
	if old, err := s.Version("2", c.at.Add(2*time.Hour).UnixMilli()); err != nil || old != "again theirs" {
		t.Errorf("words written outside were overwritten and lost: %q %v", old, err)
	}
}

func TestNeverOverwritesAnotherFile(t *testing.T) {
	s, _, root := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "mine"}))
	check(t, s.FileNotes())
	outside(t, filepath.Join(root, "Exam.md"), "not mine", time.Now())
	check(t, s.PutNote(Note{ID: "1", Title: "Exam", Text: "mine"}))
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"Exam.md": "not mine", "Exam 2.md": "mine\n"})
}

func TestChoosingAFolder(t *testing.T) {
	s, _, root := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Title: "Mine", Text: "a ![](Pictures/p.png)"}))
	check(t, s.FileNotes())
	outside(t, filepath.Join(root, "Pictures", "p.png"), "png", time.Now())
	vault := t.TempDir()
	outside(t, filepath.Join(vault, "Ideas.md"), "vault note", time.Now())
	outside(t, filepath.Join(vault, "photo.jpg"), "jpg", time.Now())
	changes, err := s.SetNotesFolder(vault)
	check(t, err)
	if len(changes.Notes) != 1 || changes.Notes[0].Title != "Ideas" {
		t.Fatalf("got %+v", changes)
	}
	same(t, look(t, vault), map[string]string{"Ideas.md": "vault note", "photo.jpg": "jpg", "Mine.md": "a ![](Pictures/p.png)\n", "Pictures/p.png": "png"})
	same(t, look(t, root), map[string]string{"Pictures/p.png": "png"})
	if len(look(t, filepath.Join(s.Folder, "Removed"))) != 1 {
		t.Error("the old file was not put aside")
	}
	check(t, os.Rename(vault, vault+"-away"))
	n := note(s, "1")
	n.Text = "changed while away"
	check(t, s.PutNote(n))
	if err := s.FileNotes(); err == nil || !strings.Contains(s.NotesTrouble(), "can't find") {
		t.Errorf("got %v and %q", err, s.NotesTrouble())
	}
	if _, err := s.Gather(); err == nil {
		t.Error("a missing folder should be told")
	}
	if len(s.Data().Notes) != 2 {
		t.Fatal("notes were lost with the folder")
	}
	check(t, os.Rename(vault+"-away", vault))
	_, err = s.Gather()
	check(t, err)
	check(t, s.FileNotes())
	if got := look(t, vault)["Mine.md"]; got != "changed while away\n" || s.NotesTrouble() != "" {
		t.Errorf("got %q and %q", got, s.NotesTrouble())
	}
	_, err = s.SetNotesFolder("")
	check(t, err)
	if len(look(t, vault)) != 4 {
		t.Error("the chosen folder should stay as it was")
	}
	same(t, look(t, root), map[string]string{"Pictures/p.png": "png", "Ideas.md": "vault note\n", "Mine.md": "changed while away\n"})
	if len(s.Data().Notes) != 2 {
		t.Errorf("notes were doubled: %+v", s.Data().Notes)
	}
	if _, err := s.SetNotesFolder(filepath.Join(s.Folder, "Backups")); err == nil {
		t.Error("the app's own folder must not be chosen")
	}
}

func TestLosingTheListOfFiles(t *testing.T) {
	s, _, root := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "a"}, Note{ID: "2", Text: "no title"}))
	check(t, s.FileNotes())
	check(t, os.Remove(filepath.Join(s.Folder, filedName)))
	again, _, err := Open(s.Folder, s.Now)
	check(t, err)
	_, err = again.Gather()
	check(t, err)
	check(t, again.FileNotes())
	if len(again.Data().Notes) != 2 {
		t.Errorf("notes were doubled: %+v", again.Data().Notes)
	}
	same(t, look(t, root), map[string]string{"Plan.md": "a\n", "no title.md": "no title\n"})
}

func TestLosingTheListWithNewerNotes(t *testing.T) {
	s, c, root := fresh(t)
	later := time.Now().Add(48 * time.Hour).UnixMilli()
	check(t, s.PutBook(Book{ID: "b", Name: "Physics", Colour: "#4a78d6"}))
	check(t, s.PutNote(Note{ID: "1", Title: "Light", Book: "b", Text: "Hello", Updated: later}))
	check(t, s.FileNotes())
	outside(t, filepath.Join(root, "Physics", "Light.md"), "An older text", time.Now())
	check(t, os.Remove(filepath.Join(s.Folder, "filed.json")))
	s, _, err := Open(s.Folder, c.now)
	check(t, err)
	_, err = s.Gather()
	check(t, err)
	check(t, s.FileNotes())
	_, err = s.Gather()
	check(t, err)
	if len(s.Data().Notes) != 1 || note(s, "1").Text != "Hello" {
		t.Errorf("got %+v", s.Data().Notes)
	}
	same(t, look(t, root), map[string]string{"Physics/Light.md": "Hello\n"})
}

func TestRestoringPutsFilesAside(t *testing.T) {
	s, c, root := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "a"}))
	check(t, s.BackUp(true))
	check(t, s.PutNote(Note{ID: "2", Title: "Later", Text: "b"}))
	check(t, s.FileNotes())
	c.at = c.at.Add(time.Minute)
	check(t, s.Restore(s.Backups()[0].Path))
	check(t, s.FileNotes())
	same(t, look(t, root), map[string]string{"Plan.md": "a\n"})
	aside := look(t, filepath.Join(s.Folder, "Removed"))
	if len(aside) != 1 || !strings.HasSuffix(keys(aside)[0], "/Later.md") {
		t.Errorf("got %q", keys(aside))
	}
	c.at = c.at.Add(31 * 24 * time.Hour)
	s.ClearRemoved()
	if len(look(t, filepath.Join(s.Folder, "Removed"))) != 0 {
		t.Error("old removed files stay forever")
	}
}

func TestPictures(t *testing.T) {
	s, _, root := fresh(t)
	png := "data:image/png;base64," + base64.StdEncoding.EncodeToString([]byte("one"))
	first, err := s.KeepPicture("image.png", png)
	check(t, err)
	again, err := s.KeepPicture("image.png", png)
	check(t, err)
	other, err := s.KeepPicture("image.png", "data:image/png;base64,"+base64.StdEncoding.EncodeToString([]byte("two")))
	check(t, err)
	if first != "Pictures/Picture.png" || again != first || other != "Pictures/Picture 2.png" {
		t.Errorf("got %q %q %q", first, again, other)
	}
	if _, err := s.KeepPicture("x", "data:text/html;base64,PGI+"); err == nil {
		t.Error("a page is not a picture")
	}
	drawing, err := s.KeepDrawing("", "<svg>1</svg>")
	check(t, err)
	changed, err := s.KeepDrawing(drawing, "<svg>2</svg>")
	check(t, err)
	if drawing != "Pictures/Drawing 2026-12-23.svg" || changed != drawing || look(t, root)[drawing] != "<svg>2</svg>" {
		t.Errorf("got %q %q", drawing, changed)
	}
	if _, err := s.KeepDrawing("../../x.svg", "<svg>"); err == nil {
		t.Error("a drawing must stay in its folder")
	}
	if full, err := s.Picture("Pictures/Picture%202.png"); err != nil || !strings.HasSuffix(full, "Picture 2.png") {
		t.Errorf("got %q %v", full, err)
	}
	if full, err := s.Picture("Picture 2.png"); err != nil || !strings.HasSuffix(full, "Picture 2.png") {
		t.Errorf("a picture named without its folder was not found: %q %v", full, err)
	}
	check(t, os.WriteFile(filepath.Join(s.Folder, "secret.png"), []byte("x"), 0o600))
	for _, bad := range []string{"../secret.png", "..%2Fsecret.png", `..\secret.png`, "Pictures/../../secret.png", "../upfront.json", "Plan.md", "/etc/x.png", "Pictures"} {
		if full, err := s.Picture(bad); err == nil {
			t.Errorf("%q gave %q", bad, full)
		}
	}
	if os.PathSeparator == '/' {
		check(t, os.Symlink(filepath.Join(s.Folder, "secret.png"), filepath.Join(root, "Pictures", "link.png")))
		if full, err := s.Picture("Pictures/link.png"); err == nil {
			t.Errorf("a link out of the folder gave %q", full)
		}
	}
}

func TestBackupsKeepPictures(t *testing.T) {
	s, _, root := fresh(t)
	folder := t.TempDir()
	path, err := s.KeepDrawing("", "<svg>1</svg>")
	check(t, err)
	check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: "![](" + path + ")"}))
	check(t, s.SetBackupFolder(folder))
	backed := filepath.Join(folder, "Upfront pictures", filepath.Base(path))
	if raw, err := os.ReadFile(backed); err != nil || string(raw) != "<svg>1</svg>" {
		t.Fatalf("got %q %v", raw, err)
	}
	_, err = s.KeepDrawing(path, "<svg>2</svg>")
	check(t, err)
	check(t, os.Chtimes(filepath.Join(root, path), time.Now().Add(time.Hour), time.Now().Add(time.Hour)))
	check(t, s.BackUp(true))
	if raw, _ := os.ReadFile(backed); string(raw) != "<svg>2</svg>" {
		t.Errorf("the changed drawing was not copied: %q", raw)
	}
	check(t, os.RemoveAll(filepath.Join(root, "Pictures")))
	check(t, s.Restore(s.Backups()[0].Path))
	if raw, _ := os.ReadFile(filepath.Join(root, path)); string(raw) != "<svg>2</svg>" {
		t.Errorf("the drawing did not come back: %q", raw)
	}
}

func TestVersions(t *testing.T) {
	s, c, _ := fresh(t)
	for i := range 130 {
		c.at = c.at.Add(6 * time.Minute)
		check(t, s.PutNote(Note{ID: "1", Title: "Plan", Text: strings.Repeat("x", i+1), Updated: c.at.UnixMilli()}))
	}
	list := s.Versions("1")
	if len(list) < newVersions || len(list) > newVersions+2 || list[0].Size != 129 {
		t.Errorf("got %d versions, the newest %+v", len(list), list[0])
	}
	c.at = c.at.Add(time.Second)
	check(t, s.PutNote(Note{ID: "1", Text: "quick", Updated: c.at.UnixMilli()}))
	if len(s.Versions("1")) != len(list) {
		t.Error("a version was kept again within five minutes")
	}
	check(t, s.RemoveNote("1"))
	if len(s.Versions("1")) != 0 {
		t.Error("versions stay after the note is deleted")
	}
}

func TestTrashEmptiesItself(t *testing.T) {
	s, c, _ := fresh(t)
	check(t, s.PutNote(Note{ID: "1", Text: "old", Gone: c.at.Add(-31 * 24 * time.Hour).UnixMilli()}, Note{ID: "2", Text: "new", Gone: c.at.UnixMilli()}))
	again, _, err := Open(s.Folder, c.now)
	check(t, err)
	if notes := again.Data().Notes; len(notes) != 1 || notes[0].ID != "2" {
		t.Errorf("got %+v", notes)
	}
}

func TestOpeningVersionThree(t *testing.T) {
	folder := t.TempDir()
	old := `{"version":3,"items":[{"id":"a","text":"Task","day":"2026-12-20","time":"","done":"","order":1,"repeat":"","next":"","length":0,"steps":[]}],"notes":[{"id":"n","title":"Trip","text":"To pack:\n- Charger","files":[],"updated":5}],"numbers":[],"settings":{"theme":"night","name":"Asha","tabs":["n"],"backupFolder":"","welcomed":true,"remind":30,"stay":true,"hinted":true,"rail":"hours","quick":true,"wrapped":"","countAs":"Studied","goal":25,"focus":{}}}`
	check(t, os.WriteFile(filepath.Join(folder, "upfront.json"), []byte(old), 0o600))
	c := &clock{time.Date(2026, 12, 23, 10, 0, 0, 0, time.Local)}
	s, message, err := Open(folder, c.now)
	check(t, err)
	data := s.Data()
	if message != "" || len(data.Items) != 1 || len(data.Notes) != 1 || data.Notes[0].Text != "To pack:\n- Charger" || data.Settings.Theme != "night" || data.Settings.Rail != "hours" || data.Settings.Remind != 30 {
		t.Fatalf("got %q %+v", message, data)
	}
	kept := look(t, filepath.Join(folder, "Backups"))
	if kept["Upfront before update 2026-12-23 100000.json"] != old {
		t.Errorf("no backup was made first: %q", keys(kept))
	}
	if len(s.Backups()) != 1 {
		t.Error("the backup is not in the list")
	}
	check(t, s.PutNote(Note{ID: "x", Text: "new"}))
	s, _, err = Open(folder, c.now)
	check(t, err)
	if len(look(t, filepath.Join(folder, "Backups"))) != 1 || len(s.Data().Notes) != 2 {
		t.Error("the second start should not make another copy")
	}
}

func TestWhiteboards(t *testing.T) {
	s, c, root := fresh(t)
	wall := `{"nodes":[{"id":"a","type":"file","file":"Light.md","note":"1","x":10,"y":-20.5,"width":260,"height":150},{"id":"b","type":"text","text":"a < b","x":0,"y":0,"width":100,"height":50}],"edges":[]}`
	check(t, s.PutBook(Book{ID: "b", Name: "Physics", Colour: "#4a78d6"}))
	check(t, s.PutNote(Note{ID: "0", Kind: "board", Title: "Plan", Text: wall, Updated: 1}, Note{ID: "1", Title: "Light", Book: "b", Text: "Hello", Updated: 1}))
	check(t, s.FileNotes())
	got := look(t, root)["Plan.canvas"]
	for _, want := range []string{`"file": "Physics/Light.md"`, `"y": -20.5`, `"text": "a < b"`, `"note": "1"`} {
		if !strings.Contains(got, want) {
			t.Errorf("%s is not in %s", want, got)
		}
	}
	check(t, s.PutNote(Note{ID: "1", Title: "Light and lenses", Book: "b", Text: "Hello", Updated: 2}))
	check(t, s.FileNotes())
	if got := look(t, root)["Plan.canvas"]; !strings.Contains(got, `"file": "Physics/Light and lenses.md"`) {
		t.Errorf("the note was renamed, the whiteboard says %s", got)
	}
	changes, err := s.Gather()
	check(t, err)
	if len(changes.Notes) != 0 {
		t.Errorf("nothing changed outside, but got %+v", changes.Notes)
	}
	c.at = c.at.Add(time.Hour)
	outside(t, filepath.Join(root, "Plan.canvas"), `{"nodes":[{"id":"c","type":"file","file":"/tmp/marks.xlsx","x":0,"y":0,"width":10,"height":10}]}`, c.at)
	changes, err = s.Gather()
	check(t, err)
	if len(changes.Notes) != 1 || changes.Notes[0].Kind != "board" || changes.Notes[0].Title != "Plan" || !s.Linked("/tmp/marks.xlsx") {
		t.Errorf("changed outside: %+v", changes.Notes)
	}
	check(t, s.PutNote(Note{ID: "2", Kind: "board", Text: "not json", Updated: 3}))
	check(t, s.FileNotes())
	if got := look(t, root)["Whiteboard.canvas"]; got != "not json" {
		t.Errorf("a damaged whiteboard was changed to %q", got)
	}
}
