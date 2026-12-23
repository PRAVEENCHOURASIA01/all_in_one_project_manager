package main

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/PRAVEENCHOURASIA01/all_in_one_project_manager/planner"
)

func (p *Planner) BringIn(kind string) (planner.Brought, error) {
	dialog := p.app.Dialog.OpenFile().AttachToWindow(p.main)
	var from []string
	var err error
	switch kind {
	case "notion":
		from, err = dialog.CanChooseFiles(true).AddFilter("Notion export", "*.zip").SetTitle("Choose the zip file from Notion").PromptForMultipleSelection()
	case "folder":
		var folder string
		folder, err = dialog.CanChooseFiles(false).CanChooseDirectories(true).SetTitle("Choose the folder with your notes").PromptForSingleSelection()
		if folder != "" {
			from = []string{folder}
		}
	case "files":
		from, err = dialog.CanChooseFiles(true).AddFilter("Notes and tables", "*.md;*.markdown;*.txt;*.html;*.htm;*.csv;*.canvas;*.zip").SetTitle("Choose notes to bring in").PromptForMultipleSelection()
	default:
		return planner.Brought{}, errors.New("There is no such way to bring notes in.")
	}
	if err != nil || len(from) == 0 {
		return planner.Brought{}, explain(err)
	}
	brought, err := p.store.BringIn(from)
	return brought, explain(err)
}

func (p *Planner) askPlace(name, kind, pattern string) (string, error) {
	dialog := p.app.Dialog.SaveFile().SetFilename(name+strings.TrimPrefix(pattern, "*")).AddFilter(kind, pattern).CanCreateDirectories(true).AttachToWindow(p.main)
	if home, err := os.UserHomeDir(); err == nil {
		if folder := filepath.Join(home, "Documents"); len(planner.Missing([]string{folder})) == 0 {
			dialog.SetDirectory(folder)
		}
	}
	to, err := dialog.PromptForSingleSelection()
	if err != nil || to == "" {
		return "", explain(err)
	}
	if ending := strings.TrimPrefix(pattern, "*"); !strings.EqualFold(filepath.Ext(to), ending) {
		to += ending
	}
	return to, nil
}

func (p *Planner) SaveAll() (planner.Saved, error) {
	to, err := p.askPlace("Upfront "+time.Now().Format(time.DateOnly), "Zip file", "*.zip")
	if err != nil || to == "" {
		return planner.Saved{}, err
	}
	saved, err := p.store.SaveAll(to)
	if err == nil {
		p.saved = to
	}
	return saved, explain(err)
}

func (p *Planner) SaveNote(id, kind, page string) (string, error) {
	name, err := p.store.CopyName(id)
	if err != nil {
		return "", err
	}
	about, pattern := "Markdown", "*.md"
	if kind == "page" {
		about, pattern = "Web page", "*.html"
	}
	to, err := p.askPlace(name, about, pattern)
	if err != nil || to == "" {
		return "", err
	}
	if kind == "page" {
		err = planner.SavePage(to, page)
	} else {
		err = p.store.SaveMarkdown(id, to)
	}
	if err != nil {
		return "", explain(err)
	}
	p.saved = to
	return filepath.Base(to), nil
}

func (p *Planner) ShowSaved() error {
	if p.saved == "" || len(planner.Missing([]string{p.saved})) > 0 {
		return errors.New("That file was moved or deleted.")
	}
	return p.app.Env.OpenFileManager(p.saved, true)
}

func (p *Planner) Print(title string, wide bool) error {
	if printPage(p.main.NativeWindow(), title, wide) {
		return nil
	}
	return p.main.Print()
}

func (p *Planner) KeepVersion(id string) { p.store.KeepNow(id) }
