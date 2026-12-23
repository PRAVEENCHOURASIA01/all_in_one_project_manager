package planner

import (
	"archive/zip"
	"cmp"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

type Saved struct {
	Path     string `json:"path"`
	Notes    int    `json:"notes"`
	Pictures int    `json:"pictures"`
}

func (s *Store) SaveAll(to string) (saved Saved, err error) {
	data, root := s.Data(), s.NotesFolder()
	held, err := os.CreateTemp(filepath.Dir(to), ".upfront-*")
	if err != nil {
		return saved, err
	}
	defer os.Remove(held.Name())
	defer held.Close()
	parcel, now := zip.NewWriter(held), s.Now()
	add := func(name string, changed time.Time, fill func(io.Writer) error) {
		if err != nil {
			return
		}
		var out io.Writer
		if out, err = parcel.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Deflate, Modified: changed}); err == nil {
			err = fill(out)
		}
	}
	books := map[string]string{}
	for _, book := range data.Books {
		books[book.ID] = cmp.Or(safeName(book.Name), "Notebook")
	}
	taken, names := map[string]bool{}, map[string]string{}
	slices.SortStableFunc(data.Notes, func(a, b Note) int { return strings.Compare(a.Kind, b.Kind) })
	for _, note := range data.Notes {
		if note.Gone != 0 || note.empty() {
			continue
		}
		dir := note.folder(books)
		name := path.Join(dir, note.baseName()+note.ending())
		for n := 2; taken[strings.ToLower(name)]; n++ {
			name = path.Join(dir, fmt.Sprintf("%s %d%s", note.baseName(), n, note.ending()))
		}
		taken[strings.ToLower(name)] = true
		names[note.ID] = name
		add("Notes/"+name, time.UnixMilli(note.Updated), func(out io.Writer) error {
			_, err := out.Write(note.content(dir, func(id string) string { return names[id] }))
			return err
		})
		saved.Notes++
	}
	for _, folder := range []string{picturesName, filesName} {
		entries, _ := os.ReadDir(filepath.Join(root, folder))
		for _, entry := range entries {
			info, infoErr := entry.Info()
			if infoErr != nil || !info.Mode().IsRegular() || strings.HasPrefix(entry.Name(), ".") {
				continue
			}
			add("Notes/"+folder+"/"+entry.Name(), info.ModTime(), func(out io.Writer) error {
				in, err := os.Open(filepath.Join(root, folder, entry.Name()))
				if err != nil {
					return err
				}
				defer in.Close()
				_, err = io.Copy(out, in)
				return err
			})
			if folder == picturesName {
				saved.Pictures++
			}
		}
	}
	add("Tasks.csv", now, func(out io.Writer) error { return taskTable(out, data) })
	add("Charts.csv", now, func(out io.Writer) error { return numberTable(out, data) })
	add("Upfront "+now.Format(time.DateOnly)+".json", now, func(out io.Writer) error {
		data.Settings = Settings{}
		raw, err := json.MarshalIndent(data, "", "  ")
		if err == nil {
			_, err = out.Write(raw)
		}
		return err
	})
	err = errors.Join(err, parcel.Close())
	if closeErr := held.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Chmod(held.Name(), 0o644)
	}
	if err == nil {
		err = os.Rename(held.Name(), to)
	}
	saved.Path = to
	return saved, err
}

func table(out io.Writer, rows [][]string) error {
	if _, err := io.WriteString(out, "\ufeff"); err != nil {
		return err
	}
	to := csv.NewWriter(out)
	to.UseCRLF = true
	return to.WriteAll(rows)
}

func taskTable(out io.Writer, data Data) error {
	books := map[string]string{}
	for _, book := range data.Books {
		books[book.ID] = book.Name
	}
	rows := [][]string{{"Task", "Day", "Time", "Minutes", "Finished", "Priority", "Notebook", "Tags", "Repeats", "Steps"}}
	items := slices.Clone(data.Items)
	slices.SortStableFunc(items, func(a, b Item) int { return cmp.Or(strings.Compare(a.Day, b.Day), strings.Compare(a.Time, b.Time)) })
	for _, item := range items {
		minutes, steps := "", []string{}
		if item.Length > 0 {
			minutes = strconv.Itoa(item.Length)
		}
		for _, step := range item.Steps {
			mark := "[ ] "
			if step.Done {
				mark = "[x] "
			}
			steps = append(steps, mark+step.Text)
		}
		rows = append(rows, []string{item.Text, item.Day, item.Time, minutes, item.Done, []string{"", "Low", "Medium", "High"}[min(3, max(0, item.Level))], books[item.Book], strings.Join(item.Tags, ", "), item.Repeat, strings.Join(steps, "\n")})
	}
	return table(out, rows)
}

func numberTable(out io.Writer, data Data) error {
	rows := [][]string{{"Chart", "Day", "Amount", "Unit", "About"}}
	numbers := slices.Clone(data.Numbers)
	slices.SortStableFunc(numbers, func(a, b Number) int { return cmp.Or(strings.Compare(a.Name, b.Name), strings.Compare(a.Day, b.Day)) })
	for _, number := range numbers {
		rows = append(rows, []string{number.Name, number.Day, strconv.FormatFloat(number.Amount, 'f', -1, 64), number.Unit, number.About})
	}
	return table(out, rows)
}

var keptPicture = regexp.MustCompile(`(!\[[^\]]*\]\()([^)\s]+)(\))`)

func (s *Store) CopyName(id string) (string, error) {
	for _, note := range s.Data().Notes {
		if note.ID == id {
			return note.baseName(), nil
		}
	}
	return "", errors.New("this note is not there any more")
}

func (s *Store) SaveMarkdown(id, to string) error {
	data := s.Data()
	at := slices.IndexFunc(data.Notes, func(n Note) bool { return n.ID == id })
	if at < 0 {
		return errors.New("this note is not there any more")
	}
	note := data.Notes[at]
	note.Files, note.Head = nil, ""
	folder := strings.TrimSuffix(filepath.Base(to), filepath.Ext(to)) + " pictures"
	var trouble error
	if note.Kind == "" {
		note.Text = keptPicture.ReplaceAllStringFunc(note.Text, func(link string) string {
			parts := keptPicture.FindStringSubmatch(link)
			if webStart.MatchString(parts[2]) {
				return link
			}
			from, err := s.Picture(parts[2])
			if err != nil {
				return link
			}
			place := filepath.Join(filepath.Dir(to), folder)
			if err := os.MkdirAll(place, 0o755); err != nil {
				trouble = err
				return link
			}
			if err := copyFile(from, filepath.Join(place, filepath.Base(from))); err != nil {
				trouble = err
				return link
			}
			return parts[1] + encodedPath.Replace(folder+"/"+filepath.Base(from)) + parts[3]
		})
	}
	if trouble != nil {
		return trouble
	}
	text := strings.TrimRight(note.Text, "\n") + "\n"
	if note.Kind == "" && note.Title != "" {
		text = "# " + note.Title + "\n\n" + text
	}
	return writeFile(to, []byte(text))
}

func SavePage(to, page string) error {
	if !strings.HasPrefix(page, "<!doctype html>") {
		return errors.New("this page is not complete")
	}
	if info, err := os.Stat(filepath.Dir(to)); err != nil || !info.IsDir() {
		return &fs.PathError{Op: "open", Path: filepath.Dir(to), Err: fs.ErrNotExist}
	}
	return writeFile(to, []byte(page))
}
