package main

import (
	"embed"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"log/slog"
	"mime"
	"net/url"
	"os"
	"path/filepath"
	goruntime "runtime"
	"slices"
	"strings"
	"time"

	"github.com/PRAVEENCHOURASIA01/all_in_one_project_manager/planner"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend
var assets embed.FS

//go:embed build/appicon.png
var icon []byte

const name = "Upfront"

type Planner struct {
	app     *application.App
	store   *planner.Store
	main    *application.WebviewWindow
	message string
	testing bool
}

type Start struct {
	planner.Data
	System    string `json:"system"`
	Message   string `json:"message"`
	Autostart bool   `json:"autostart"`
}

func (p *Planner) Load() Start {
	on, _ := p.app.Autostart.IsEnabled()
	if _, file := appImage(); file != "" {
		on = planner.StartsAlone(file)
	}
	return Start{p.store.Data(), goruntime.GOOS, p.message, on}
}

func (p *Planner) Put(kind string, value json.RawMessage) error {
	switch kind {
	case "items":
		var item planner.Item
		if err := json.Unmarshal(value, &item); err != nil {
			return err
		}
		return explain(p.store.PutItem(item))
	case "notes":
		var note planner.Note
		if err := json.Unmarshal(value, &note); err != nil {
			return err
		}
		return explain(p.store.PutNote(note))
	}
	return errors.New("unknown kind " + kind)
}

func (p *Planner) Remove(kind, id string) error {
	switch kind {
	case "items":
		return explain(p.store.RemoveItem(id))
	case "notes":
		return explain(p.store.RemoveNote(id))
	}
	return errors.New("unknown kind " + kind)
}

func (p *Planner) SetTheme(theme string) error {
	return explain(p.store.Set(func(s *planner.Settings) { s.Theme = theme }))
}

func (p *Planner) SetName(name string) error {
	return explain(p.store.Set(func(s *planner.Settings) { s.Name = name; s.Welcomed = true }))
}

func (p *Planner) SetTabs(tabs []string) error {
	return explain(p.store.Set(func(s *planner.Settings) { s.Tabs = tabs }))
}

func (p *Planner) SetAutostart(on bool) error {
	if p.testing {
		return nil
	}
	if app, file := appImage(); file != "" {
		return explain(planner.StartAlone(file, app, on))
	}
	if on {
		return p.app.Autostart.Enable()
	}
	return p.app.Autostart.Disable()
}

func appImage() (app, file string) {
	folder, err := os.UserConfigDir()
	if app = os.Getenv("APPIMAGE"); app == "" || goruntime.GOOS != "linux" || err != nil {
		return "", ""
	}
	return app, filepath.Join(folder, "autostart", "upfront.desktop")
}

func allowWebView() {
	if app, _ := appImage(); app == "" {
		return
	}
	if limit, err := os.ReadFile("/proc/sys/kernel/apparmor_restrict_unprivileged_userns"); err == nil && strings.TrimSpace(string(limit)) == "1" {
		os.Setenv("WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS", "1")
	}
}

func (p *Planner) ChooseFiles() ([]planner.File, error) {
	dialog := p.app.Dialog.OpenFile().CanChooseFiles(true).SetTitle("Choose files to link").AttachToWindow(p.main)
	paths, err := dialog.PromptForMultipleSelection()
	return planner.Describe(paths), err
}

func (p *Planner) FindFile(name string) ([]planner.File, error) {
	path, err := p.app.Dialog.OpenFile().CanChooseFiles(true).SetTitle("Where is " + name + " now?").AttachToWindow(p.main).PromptForSingleSelection()
	return planner.Describe([]string{path}), err
}

func (p *Planner) MissingFiles(paths []string) []string { return planner.Missing(paths) }

func (p *Planner) OpenFile(path string) error {
	if err := p.reachable(path); err != nil {
		return err
	}
	return p.app.Browser.OpenFile(path)
}

func (p *Planner) RevealFile(path string) error {
	if err := p.reachable(path); err != nil {
		return err
	}
	return p.app.Env.OpenFileManager(path, true)
}

func (p *Planner) reachable(path string) error {
	if !p.store.Linked(path) {
		return errors.New("No note links to that file.")
	}
	if len(planner.Missing([]string{path})) > 0 {
		return errors.New(filepath.Base(path) + " was moved or deleted.")
	}
	return nil
}

func (p *Planner) Backups() planner.BackupStatus { return p.store.BackupStatus() }

func (p *Planner) ChooseBackupFolder() (planner.BackupStatus, error) {
	folder, err := p.app.Dialog.OpenFile().CanChooseFiles(false).CanChooseDirectories(true).CanCreateDirectories(true).
		SetTitle("Choose where backups go").AttachToWindow(p.main).PromptForSingleSelection()
	if err == nil && folder != "" {
		err = p.store.SetBackupFolder(folder)
	}
	return p.store.BackupStatus(), explain(err)
}

func (p *Planner) StopBackupFolder() (planner.BackupStatus, error) {
	err := p.store.SetBackupFolder("")
	return p.store.BackupStatus(), explain(err)
}

func (p *Planner) ChooseBackup() (string, error) {
	return p.app.Dialog.OpenFile().CanChooseFiles(true).AddFilter("Upfront backups", "*.json").
		SetTitle("Choose a backup").AttachToWindow(p.main).PromptForSingleSelection()
}

func (p *Planner) Restore(path string) error {
	if err := p.store.Restore(path); err != nil {
		return explain(err)
	}
	p.app.Event.Emit("restored")
	return nil
}

func explain(err error) error {
	var system *fs.PathError
	switch {
	case err == nil:
		return nil
	case errors.Is(err, fs.ErrPermission):
		return errors.New("Upfront isn't allowed to write there. Choose another folder, or allow it in your computer's privacy settings.")
	case errors.As(err, &system):
		return errors.New("That could not be saved: " + system.Err.Error() + ".")
	}
	return err
}

func page(path, theme string, dark bool) string {
	if theme == "auto" || theme == "" {
		theme = "daylight"
		if dark {
			theme = "night"
		}
	}
	return path + "?theme=" + url.QueryEscape(theme) + "&system=" + goruntime.GOOS
}

func main() {
	mime.AddExtensionType(".js", "text/javascript")
	allowWebView()
	folder, testing := os.Getenv("UPFRONT_TEST_FOLDER"), true
	if folder == "" {
		settings, err := os.UserConfigDir()
		if err != nil {
			log.Fatal(err)
		}
		folder, testing = filepath.Join(settings, name), false
	}
	store, message, err := planner.Open(folder, time.Now)
	if err != nil {
		log.Fatal(err)
	}
	files, _ := fs.Sub(assets, "frontend")
	p := &Planner{store: store, message: message, testing: testing}
	id := "io.github.praveenchourasia01.upfront"
	if testing {
		id += ".test-" + filepath.Base(folder)
	}
	p.app = application.New(application.Options{
		Name:        name,
		Description: "Your day, always in front of you",
		Icon:        icon,
		LogLevel:    slog.LevelWarn,
		Services:    []application.Service{application.NewService(p)},
		Assets:      application.AssetOptions{Handler: application.BundledAssetFileServer(files), DisableLogging: true},
		Mac:         application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
		Linux:       application.LinuxOptions{ApplicationID: id, ProgramName: "upfront"},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: id,
			OnSecondInstanceLaunch: func(application.SecondInstanceData) {
				p.main.Show()
				p.main.UnMinimise()
				p.main.Focus()
			},
		},
		OnShutdown: func() { p.store.BackUp(true) },
	})
	p.open(store.Data().Settings.Theme)
	go func() {
		for range time.Tick(time.Minute) {
			p.store.BackUp(false)
		}
	}()
	if err := p.app.Run(); err != nil {
		log.Fatal(err)
	}
}

func (p *Planner) open(theme string) {
	dark := p.app.Env.IsDarkMode()
	colour := application.NewRGB(238, 240, 250)
	if slices.Contains([]string{"night", "lagoon", "plum"}, theme) || dark && theme == "auto" {
		colour = application.NewRGB(14, 16, 26)
	}
	p.main = p.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "main",
		Title:            name,
		Width:            1180,
		Height:           760,
		MinWidth:         900,
		MinHeight:        560,
		URL:              page("/", theme, dark),
		BackgroundColour: colour,
		EnableFileDrop:   true,
		Mac:              application.MacWindow{TitleBar: application.MacTitleBarHiddenInset},
	})
	p.app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) { p.fit() })
	p.main.OnWindowEvent(events.Common.WindowFilesDropped, func(event *application.WindowEvent) {
		if files := planner.Describe(event.Context().DroppedFiles()); len(files) > 0 {
			p.app.Event.Emit("dropped", files)
		}
	})
}

func (p *Planner) fit() {
	screen := p.app.Screen.GetPrimary()
	if screen == nil || screen.WorkArea.Width == 0 {
		return
	}
	width, height := min(1180, screen.WorkArea.Width), min(760, screen.WorkArea.Height)
	if width < 1180 || height < 760 {
		p.main.SetSize(width, height)
		p.main.Center()
	}
}
