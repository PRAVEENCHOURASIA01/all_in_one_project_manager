package main

import (
	"errors"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/PRAVEENCHOURASIA01/all_in_one_project_manager/planner"
)

const writeAfter = 1200 * time.Millisecond

type NotesPlace struct {
	Folder  string `json:"folder"`
	Chosen  bool   `json:"chosen"`
	Trouble string `json:"trouble"`
}

func (p *Planner) fileSoon() {
	select {
	case p.filing <- struct{}{}:
	default:
	}
}

func (p *Planner) keepFiling() {
	p.gather()
	p.store.ClearRemoved()
	p.file()
	for range p.filing {
		time.Sleep(writeAfter)
		p.file()
	}
}

func (p *Planner) file() {
	before := p.store.NotesTrouble()
	p.store.FileNotes()
	if now := p.store.NotesTrouble(); now != "" && now != before {
		p.app.Event.Emit("notes-trouble", now)
	}
}

func (p *Planner) gather() {
	changes, err := p.store.Gather()
	if err == nil && len(changes.Notes)+len(changes.Books) > 0 {
		p.app.Event.Emit("gathered", changes)
		p.fileSoon()
	}
}

func (p *Planner) NotesPlace() NotesPlace {
	return NotesPlace{p.store.NotesFolder(), p.store.Data().Settings.NotesFolder != "", p.store.NotesTrouble()}
}

func (p *Planner) ChooseNotesFolder() (NotesPlace, error) {
	folder, err := p.app.Dialog.OpenFile().CanChooseFiles(false).CanChooseDirectories(true).CanCreateDirectories(true).
		SetTitle("Choose where your notes are kept").AttachToWindow(p.main).PromptForSingleSelection()
	if err != nil || folder == "" {
		return p.NotesPlace(), explain(err)
	}
	return p.moveNotes(folder)
}

func (p *Planner) ResetNotesFolder() (NotesPlace, error) { return p.moveNotes("") }

func (p *Planner) moveNotes(folder string) (NotesPlace, error) {
	changes, err := p.store.SetNotesFolder(folder)
	if len(changes.Notes)+len(changes.Books) > 0 {
		p.app.Event.Emit("gathered", changes)
	}
	return p.NotesPlace(), explain(err)
}

func (p *Planner) OpenNotesFolder() error {
	p.store.FileNotes()
	return p.app.Env.OpenFileManager(p.store.NotesFolder(), false)
}

func (p *Planner) OpenWeb(address string) error {
	page, err := url.Parse(address)
	if err != nil || !slices.Contains([]string{"http", "https", "mailto"}, strings.ToLower(page.Scheme)) {
		return errors.New("This link does not lead to a web page.")
	}
	return p.app.Browser.OpenURL(page.String())
}

func (p *Planner) KeepPicture(name, data string) (string, error) {
	path, err := p.store.KeepPicture(name, data)
	return path, explain(err)
}

func (p *Planner) ChoosePicture() (string, error) {
	path, err := p.app.Dialog.OpenFile().CanChooseFiles(true).AddFilter("Pictures", "*.png;*.jpg;*.jpeg;*.gif;*.webp;*.svg;*.avif;*.bmp").
		SetTitle("Choose a picture").AttachToWindow(p.main).PromptForSingleSelection()
	if err != nil || path == "" {
		return "", explain(err)
	}
	path, err = p.store.CopyPicture(path)
	return path, explain(err)
}

func (p *Planner) TakePicture(from string) (string, error) {
	if _, ok := p.given.Load(from); !ok {
		return "", errors.New("Choose this picture again, please.")
	}
	path, err := p.store.CopyPicture(from)
	return path, explain(err)
}

func (p *Planner) KeepDrawing(name, svg string) (string, error) {
	path, err := p.store.KeepDrawing(name, svg)
	return path, explain(err)
}

func (p *Planner) Versions(id string) []planner.Version { return p.store.Versions(id) }

func (p *Planner) Version(id string, when int64) (string, error) { return p.store.Version(id, when) }

func (p *Planner) LookInside(typed string) planner.InsideFound { return p.store.LookInside(typed) }

var pictureKinds = map[string]string{".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".avif": "image/avif", ".bmp": "image/bmp"}

func (p *Planner) serve(pages http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		inside, ok := strings.CutPrefix(r.URL.EscapedPath(), "/kept/")
		if !ok {
			pages.ServeHTTP(w, r)
			return
		}
		path, err := p.store.Picture(inside)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		raw, err := os.ReadFile(path)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", pictureKinds[strings.ToLower(filepath.Ext(path))])
		w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache")
		w.Write(raw)
	})
}
