package planner

import (
	"archive/zip"
	"bytes"
	"encoding/csv"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func pack(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var raw bytes.Buffer
	parcel := zip.NewWriter(&raw)
	for _, name := range keys(files) {
		out, err := parcel.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Deflate, Modified: time.Date(2025, 3, 4, 5, 6, 0, 0, time.UTC)})
		check(t, err)
		_, err = io.WriteString(out, files[name])
		check(t, err)
	}
	check(t, parcel.Close())
	return raw.Bytes()
}

func unpack(t *testing.T, file string) map[string]string {
	t.Helper()
	parcel, err := zip.OpenReader(file)
	check(t, err)
	defer parcel.Close()
	all := map[string]string{}
	for _, entry := range parcel.File {
		in, err := entry.Open()
		check(t, err)
		raw, err := io.ReadAll(in)
		check(t, err)
		in.Close()
		all[entry.Name] = string(raw)
	}
	return all
}

func TestBringsInZip(t *testing.T) {
	s, _, root := fresh(t)
	inner := pack(t, map[string]string{
		"Biology 0123456789abcdef0123456789abcdef.md":           "# Biology\r\n\r\nCells",
		"Biology 0123456789abcdef0123456789abcdef/cell one.png": "picture",
		"Biology 0123456789abcdef0123456789abcdef/paper.pdf":    "%PDF-1.4",
		"Biology 0123456789abcdef0123456789abcdef/setup.exe":    "no",
		"../../outside.md":  "stays inside",
		"__MACOSX/._x.md":   "no",
		".hidden/secret.md": "no",
	})
	from := filepath.Join(t.TempDir(), "Export.zip")
	check(t, os.WriteFile(from, pack(t, map[string]string{"Export-Part-1.zip": string(inner), "broken.zip": "not a zip"}), 0o644))
	got, err := s.BringIn([]string{from})
	check(t, err)
	names := []string{}
	for _, page := range got.Pages {
		names = append(names, page.Path)
	}
	slices.Sort(names)
	if want := []string{"Biology 0123456789abcdef0123456789abcdef.md", "outside.md"}; !slices.Equal(names, want) {
		t.Errorf("pages %q, want %q", names, want)
	}
	at := slices.IndexFunc(got.Pages, func(p Page) bool { return strings.HasPrefix(p.Path, "Biology") })
	if page := got.Pages[at]; page.Text != "# Biology\n\nCells" || page.Changed != time.Date(2025, 3, 4, 5, 6, 0, 0, time.UTC).UnixMilli() {
		t.Errorf("page %+v", page)
	}
	if got.Name != "Export" || got.Skipped != 2 || got.Pictures["Biology 0123456789abcdef0123456789abcdef/cell one.png"] != "Pictures/cell one.png" {
		t.Errorf("name %q, skipped %d, pictures %q", got.Name, got.Skipped, got.Pictures)
	}
	paper := got.Files["Biology 0123456789abcdef0123456789abcdef/paper.pdf"]
	if raw, err := os.ReadFile(paper.Path); err != nil || string(raw) != "%PDF-1.4" || paper.Name != "paper.pdf" || filepath.Dir(paper.Path) != filepath.Join(root, "Files") {
		t.Errorf("file %+v, %q, %v", paper, raw, err)
	}
	again, err := s.BringIn([]string{from})
	check(t, err)
	if again.Files["Biology 0123456789abcdef0123456789abcdef/paper.pdf"] != paper {
		t.Errorf("the same file was kept twice: %+v", again.Files)
	}
	if entries, _ := os.ReadDir(filepath.Join(root, "Files")); len(entries) != 1 {
		t.Errorf("%d files kept", len(entries))
	}
}

func TestBringsInFolder(t *testing.T) {
	s, _, root := fresh(t)
	vault, when := t.TempDir(), time.Date(2024, 5, 6, 7, 8, 0, 0, time.Local)
	outside(t, filepath.Join(vault, "School", "Ideas.md"), "\ufeff---\ntags: [a]\n---\nHello", when)
	outside(t, filepath.Join(vault, "School", "notes.docx"), "stays where it is", when)
	outside(t, filepath.Join(vault, ".obsidian", "app.md"), "no", when)
	check(t, os.WriteFile(filepath.Join(vault, "old.txt"), []byte("caf\xe9"), 0o644))
	got, err := s.BringIn([]string{vault})
	check(t, err)
	if len(got.Pages) != 2 || got.Pages[0].Path != "School/Ideas.md" || got.Pages[0].Text != "---\ntags: [a]\n---\nHello" || got.Pages[0].Changed != when.UnixMilli() || got.Pages[1].Text != "café" {
		t.Errorf("pages %+v", got.Pages)
	}
	if file := got.Files["School/notes.docx"]; file.Path != filepath.Join(vault, "School", "notes.docx") {
		t.Errorf("file %+v", file)
	}
	if _, err := os.Stat(filepath.Join(root, "Files")); err == nil {
		t.Error("files of a folder were copied")
	}
	check(t, s.FileNotes())
	if _, err := s.BringIn([]string{root}); err == nil {
		t.Error("its own notes were brought in")
	}
	bad := filepath.Join(vault, "bad.zip")
	check(t, os.WriteFile(bad, []byte("broken"), 0o644))
	if _, err := s.BringIn([]string{bad}); err == nil || !strings.Contains(err.Error(), "damaged") {
		t.Errorf("a broken zip says %v", err)
	}
}

func TestSavesEverything(t *testing.T) {
	s, _, _ := fresh(t)
	picture, err := s.addPicture("cat.png", []byte("cat"))
	check(t, err)
	check(t, s.PutBook(Book{ID: "b", Name: "Physics", Colour: "#4a78d6"}))
	check(t, s.PutNote(
		Note{ID: "1", Title: "Light", Book: "b", Text: "See ![](" + picture + ")", Updated: 1},
		Note{ID: "2", Title: "Light", Book: "b", Text: "Two", Updated: 2},
		Note{ID: "3", Title: "Old", Text: "gone", Gone: 5, Updated: 3},
		Note{ID: "4", Day: "2026-01-02", Text: "Today", Updated: 4},
	))
	check(t, s.PutItem(Item{ID: "t", Text: "Read, \"write\"", Day: "2026-01-02", Book: "b", Tags: []string{"exam"}, Level: 3, Length: 30, Steps: []Step{{ID: "a", Text: "One", Done: true}, {ID: "b", Text: "Two"}}}))
	check(t, s.PutNumber(Number{ID: "n", Name: "Spent", Day: "2026-01-02", Amount: 12.5, Unit: "money", About: "Food"}))
	to := filepath.Join(t.TempDir(), "All.zip")
	saved, err := s.SaveAll(to)
	check(t, err)
	if saved.Notes != 3 || saved.Pictures != 1 {
		t.Errorf("saved %+v", saved)
	}
	all := unpack(t, to)
	if want := []string{"Charts.csv", "Notes/Daily notes/2026-01-02.md", "Notes/Physics/Light 2.md", "Notes/Physics/Light.md", "Notes/Pictures/cat.png", "Tasks.csv", "Upfront " + s.Now().Format(time.DateOnly) + ".json"}; !slices.Equal(keys(all), want) {
		t.Errorf("got %q, want %q", keys(all), want)
	}
	if all["Notes/Physics/Light.md"] != "See ![](../Pictures/cat.png)\n" {
		t.Errorf("note %q", all["Notes/Physics/Light.md"])
	}
	rows, err := csv.NewReader(strings.NewReader(strings.TrimPrefix(all["Tasks.csv"], "\ufeff"))).ReadAll()
	check(t, err)
	if want := []string{"Read, \"write\"", "2026-01-02", "", "30", "", "High", "Physics", "exam", "", "[x] One\n[ ] Two"}; len(rows) != 2 || !slices.Equal(rows[1], want) {
		t.Errorf("tasks %q", rows)
	}
	if !strings.Contains(all["Charts.csv"], "Spent,2026-01-02,12.5,money,Food") {
		t.Errorf("charts %q", all["Charts.csv"])
	}
	copied := filepath.Join(t.TempDir(), "Light copy.md")
	check(t, s.SaveMarkdown("1", copied))
	if raw, _ := os.ReadFile(copied); string(raw) != "# Light\n\nSee ![](Light%20copy%20pictures/cat.png)\n" {
		t.Errorf("copy %q", raw)
	}
	if raw, _ := os.ReadFile(filepath.Join(filepath.Dir(copied), "Light copy pictures", "cat.png")); string(raw) != "cat" {
		t.Errorf("picture %q", raw)
	}
	if entries, _ := os.ReadDir(filepath.Dir(to)); len(entries) != 1 {
		t.Error("something was left next to the zip")
	}
}
