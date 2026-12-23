package main

import (
	"errors"
	"os"
	goruntime "runtime"
	"strings"
)

func shortcut() string {
	if goruntime.GOOS == "darwin" {
		return "Option+Shift+Space"
	}
	if goruntime.GOOS == "linux" && (os.Getenv("WAYLAND_DISPLAY") != "" || strings.EqualFold(os.Getenv("XDG_SESSION_TYPE"), "wayland")) {
		return ""
	}
	return "Ctrl+Shift+Space"
}

func (p *Planner) listen(on bool) error {
	keys := shortcut()
	if keys == "" || on == p.app.GlobalShortcut.IsRegistered(keys) {
		return nil
	}
	if !on {
		return p.app.GlobalShortcut.Unregister(keys)
	}
	if err := p.app.GlobalShortcut.Register(keys, func() { go p.quickAdd() }); err != nil {
		p.app.Logger.Warn("the shortcut is taken", "reason", err)
		return errors.New("Another app already uses " + keys + ". Turn it off there first.")
	}
	return nil
}

func (p *Planner) quickAdd() {
	p.from = ""
	switch {
	case !p.main.IsVisible():
		p.from = "hidden"
	case p.main.IsMinimised():
		p.from = "small"
	case !p.main.IsFocused():
		p.from = "behind"
	}
	p.show()
	p.app.Event.Emit("quick", p.from != "")
}

func (p *Planner) GoBack() {
	switch {
	case p.from == "":
	case goruntime.GOOS == "darwin":
		p.app.Hide()
	case p.from == "hidden":
		p.main.Hide()
	default:
		p.main.Minimise()
	}
	p.from = ""
}
