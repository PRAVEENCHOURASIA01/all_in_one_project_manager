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
	p.main.OnWindowEvent(events.Mac.WindowDidEnterFullScreen, func(*application.WindowEvent) {
		p.full.Store(true)
		p.app.Event.Emit("full", true)
	})
	p.main.OnWindowEvent(events.Mac.WindowWillExitFullScreen, func(*application.WindowEvent) {
		p.app.Event.Emit("full", false)
	})
	p.main.OnWindowEvent(events.Mac.WindowDidExitFullScreen, func(*application.WindowEvent) {
		p.full.Store(false)
		next, _ := p.next.Swap("").(string)
		go p.finish(next)
	})
}

func (p *Planner) leaveFull(next string) bool {
	if !p.full.Load() {
		return false
	}
	p.next.Store(next)
	p.main.UnFullscreen()
	return true
}

func (p *Planner) finish(button string) {
	switch button {
	case "close":
		time.Sleep(settle)
		p.main.Close()
	case "small":
		time.Sleep(settle)
		p.main.Minimise()
		for range 8 {
			time.Sleep(settle / 4)
			if p.main.IsMinimised() {
				return
			}
		}
		p.app.Hide()
	}
}

func (p *Planner) Press(button string) {
	if p.leaveFull(button) {
		return
	}
	switch button {
	case "close":
		p.main.Close()
	case "small":
		p.main.Minimise()
	}
}
