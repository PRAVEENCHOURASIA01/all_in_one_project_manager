package main

import (
	"embed"
	"encoding/json"
	"errors"
	"fmt"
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
	"sync"
	"sync/atomic"
	"time"

	"github.com/PRAVEENCHOURASIA01/all_in_one_project_manager/planner"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"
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
	alerts  *notifications.NotificationService
	tray    *application.SystemTray
	asked   sync.Once
	message string
	testing bool
	from    string
	full    atomic.Bool
	closing atomic.Bool
	filing  chan struct{}
	saved   string
	given   sync.Map
}

type Start struct {
	planner.Data
	System    string `json:"system"`
	Message   string `json:"message"`
	Autostart bool   `json:"autostart"`
	Shortcut  string `json:"shortcut"`
	Full      bool   `json:"full"`
}

func (p *Planner) Load() Start {
	on, _ := p.app.Autostart.IsEnabled()
	if _, file := appImage(); file != "" {
		on = planner.StartsAlone(file)
	}
	return Start{p.store.Data(), goruntime.GOOS, p.message, on, shortcut(), p.full.Load()}
}

func (p *Planner) Put(kind string, values json.RawMessage) error {
	switch kind {
	case "items":
		var items []planner.Item
		if err := json.Unmarshal(values, &items); err != nil {
			return err
		}
		if slices.ContainsFunc(items, func(i planner.Item) bool { return i.Time != "" && i.Done == "" }) {
			go p.askToRemind()
		}
		return explain(p.store.PutItem(items...))
	case "notes":
		var notes []planner.Note
		if err := json.Unmarshal(values, &notes); err != nil {
			return err
		}
		defer p.fileSoon()
		return explain(p.store.PutNote(notes...))
	case "numbers":
		var numbers []planner.Number
		if err := json.Unmarshal(values, &numbers); err != nil {
			return err
		}
		return explain(p.store.PutNumber(numbers...))
	case "books":
		var books []planner.Book
		if err := json.Unmarshal(values, &books); err != nil {
			return err
		}
		defer p.fileSoon()
		return explain(p.store.PutBook(books...))
	case "cards":
		var cards []planner.Card
		if err := json.Unmarshal(values, &cards); err != nil {
			return err
		}
		return explain(p.store.PutCard(cards...))
	}
	return errors.New("unknown kind " + kind)
}

func (p *Planner) Remove(kind string, ids []string) error {
	switch kind {
	case "items":
		return explain(p.store.RemoveItem(ids...))
	case "notes":
		defer p.fileSoon()
		return explain(p.store.RemoveNote(ids...))
	case "numbers":
		return explain(p.store.RemoveNumber(ids...))
	case "books":
		defer p.fileSoon()
		return explain(p.store.RemoveBook(ids...))
	case "cards":
		return explain(p.store.RemoveCard(ids...))
	}
	return errors.New("unknown kind " + kind)
}

func (p *Planner) SetReminders(minutes int, stay, hinted bool) error {
	err := p.store.Set(func(s *planner.Settings) { s.Remind, s.Stay, s.Hinted = minutes, stay, hinted })
	if err == nil {
		p.showTray(stay)
	}
	return explain(err)
}

func (p *Planner) RemindAgain(id string, minutes int) {
	p.store.RemindAgain(id, time.Now().Add(time.Duration(minutes)*time.Minute))
}

func (p *Planner) SetChoices(choices planner.Choices) error {
	before := p.store.Data().Settings.Quick
	err := p.store.Set(func(s *planner.Settings) { s.Choices = choices })
	if err == nil && before != choices.Quick {
		if err := p.listen(choices.Quick); err != nil {
			p.store.Set(func(s *planner.Settings) { s.Quick = before })
			return err
		}
	}
	return explain(err)
}

func (p *Planner) SetTheme(theme string) error {
	return explain(p.store.Set(func(s *planner.Settings) { s.Theme = theme }))
}

func (p *Planner) SetBackground(background planner.Background) error {
	return explain(p.store.SetBackground(background))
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
	return p.give(paths), err
}

func (p *Planner) give(paths []string) []planner.File {
	files := planner.Describe(paths)
	for _, file := range files {
		p.given.Store(file.Path, true)
	}
	return files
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
	p.fileSoon()
	return nil
}

func explain(err error) error {
	var system *fs.PathError
	var moved *os.LinkError
	switch {
	case err == nil:
		return nil
	case errors.Is(err, fs.ErrPermission):
		return errors.New("Upfront isn't allowed to write there. Choose another folder, or allow it in your computer's privacy settings.")
	case errors.As(err, &system):
		return errors.New("That could not be saved: " + system.Err.Error() + ".")
	case errors.As(err, &moved):
		return errors.New("That could not be saved: " + moved.Err.Error() + ".")
	}
	return err
}

func page(path, theme string, dark bool, background planner.Background) string {
	if theme == "auto" || theme == "" {
		theme = "daylight"
		if dark {
			theme = "night"
		}
	}
	address := path + "?theme=" + url.QueryEscape(theme) + "&system=" + goruntime.GOOS
	if background.Kind != "" {
		address += "&shades=" + url.QueryEscape(strings.Join(background.Shades, ","))
	}
	return address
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
	p := &Planner{store: store, message: message, testing: testing, filing: make(chan struct{}, 1)}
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
		Assets:      application.AssetOptions{Handler: p.serve(application.BundledAssetFileServer(files)), DisableLogging: true},
		Linux:       application.LinuxOptions{ApplicationID: id, ProgramName: "upfront"},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID:               id,
			OnSecondInstanceLaunch: func(application.SecondInstanceData) { p.show() },
		},
		OnShutdown: func() {
			p.store.FileNotes()
			p.store.BackUp(true)
		},
	})
	settings := store.Data().Settings
	p.open(settings.Theme, settings.Background)
	p.showTray(settings.Stay)
	go p.remind()
	go func() {
		for range time.Tick(time.Minute) {
			p.store.BackUp(false)
			p.gather()
		}
	}()
	if err := p.app.Run(); err != nil {
		log.Fatal(err)
	}
}

func (p *Planner) open(theme string, background planner.Background) {
	dark := p.app.Env.IsDarkMode()
	colour := application.NewRGB(238, 240, 250)
	if slices.Contains([]string{"night", "lagoon", "plum"}, theme) || dark && theme == "auto" {
		colour = application.NewRGB(14, 16, 26)
	}
	if background.Kind != "" {
		var red, green, blue uint8
		fmt.Sscanf(background.Shades[0], "#%02x%02x%02x", &red, &green, &blue)
		colour = application.NewRGB(red, green, blue)
	}
	p.main = p.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "main",
		Title:            name,
		Width:            1180,
		Height:           760,
		MinWidth:         900,
		MinHeight:        560,
		URL:              page("/", theme, dark, background),
		BackgroundColour: colour,
		EnableFileDrop:   true,
		Mac:              application.MacWindow{TitleBar: application.MacTitleBarHiddenInset},
	})
	p.main.RegisterHook(events.Common.WindowClosing, func(event *application.WindowEvent) {
		if p.leaveFull() {
			event.Cancel()
		} else if p.store.Data().Settings.Stay {
			event.Cancel()
			p.main.Hide()
		} else if goruntime.GOOS == "darwin" {
			p.app.Quit()
		}
	})
	p.watchScreen()
	p.app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		p.fit()
		go p.keepFiling()
		go func() {
			if err := p.listen(p.store.Data().Settings.Quick); err != nil {
				p.app.Logger.Warn("no quick add", "reason", err)
			}
		}()
	})
	p.main.OnWindowEvent(events.Common.WindowFocus, func(*application.WindowEvent) { go p.gather() })
	p.main.OnWindowEvent(events.Common.WindowFilesDropped, func(event *application.WindowEvent) {
		if files := p.give(event.Context().DroppedFiles()); len(files) > 0 {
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
