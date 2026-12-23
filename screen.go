package main

import (
	goruntime "runtime"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

const settle = 500 * time.Millisecond

func (p *Planner) watchScreen() {
	if goruntime.GOOS != "darwin" {
		return
	}
	hideFullScreenBar()
	p.main.OnWindowEvent(events.Mac.WindowDidEnterFullScreen, func(*application.WindowEvent) {
		p.full.Store(true)
		p.app.Event.Emit("full", true)
	})
	p.main.OnWindowEvent(events.Mac.WindowWillExitFullScreen, func(*application.WindowEvent) {
		p.app.Event.Emit("full", false)
	})
	p.main.OnWindowEvent(events.Mac.WindowDidExitFullScreen, func(*application.WindowEvent) {
		p.full.Store(false)
		if p.closing.Swap(false) {
			time.AfterFunc(settle, func() { p.main.Close() })
		}
	})
}

func (p *Planner) leaveFull() bool {
	if !p.full.Load() {
		return false
	}
	p.closing.Store(true)
	p.main.UnFullscreen()
	return true
}

func (p *Planner) Press(button string) {
	switch button {
	case "close":
		p.main.Close()
	case "small":
		p.app.Hide()
	case "full":
		p.main.UnFullscreen()
	case "fill":
		p.main.Fullscreen()
	}
}
