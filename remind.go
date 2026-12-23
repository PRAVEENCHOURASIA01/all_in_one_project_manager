package main

import (
	"context"
	goruntime "runtime"
	"time"

	"github.com/PRAVEENCHOURASIA01/all_in_one_project_manager/planner"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"
)

func (p *Planner) ServiceStartup(ctx context.Context, options application.ServiceOptions) error {
	alerts := notifications.New()
	if err := alerts.ServiceStartup(ctx, options); err != nil {
		p.app.Logger.Warn("no system notifications", "reason", err)
		return nil
	}
	alerts.OnNotificationResponse(func(result notifications.NotificationResult) {
		p.show()
		if result.Error == nil {
			p.app.Event.Emit("open", result.Response.ID)
		}
	})
	p.alerts = alerts
	return nil
}

func (p *Planner) ServiceShutdown() error {
	if p.alerts != nil {
		return p.alerts.ServiceShutdown()
	}
	return nil
}

func (p *Planner) askToRemind() {
	if p.alerts != nil && p.store.Data().Settings.Remind >= 0 {
		p.asked.Do(func() { p.alerts.RequestNotificationAuthorization() })
	}
}

func (p *Planner) remind() {
	last := time.Now().Round(0)
	for range time.Tick(5 * time.Second) {
		now := time.Now().Round(0)
		due := p.store.Due(last, now)
		focus, over := p.store.FocusOver(last, now)
		last = now
		if over {
			p.app.Event.Emit("focus-over")
			p.tell(planner.Reminder{ID: focus.Item, Text: "Time’s up", At: now}, focus.Text)
		}
		if len(due) == 0 {
			continue
		}
		p.app.Event.Emit("due", due)
		for _, reminder := range due {
			p.tell(reminder, reminder.When(now))
		}
	}
}

func (p *Planner) inFront() bool { return p.main.IsVisible() && p.main.IsFocused() }

func (p *Planner) tell(reminder planner.Reminder, body string) {
	if p.alerts == nil || p.inFront() {
		return
	}
	if reminder.ID == "" {
		reminder.ID = "upfront"
	}
	if err := p.alerts.SendNotification(notifications.NotificationOptions{ID: reminder.ID, Title: reminder.Text, Body: body}); err != nil {
		p.app.Logger.Warn("a notification was not shown", "reason", err)
	}
}

func (p *Planner) show() {
	p.main.Show()
	p.main.UnMinimise()
	p.main.Focus()
}

func (p *Planner) showTray(on bool) {
	if goruntime.GOOS == "darwin" || on == (p.tray != nil) {
		return
	}
	if !on {
		p.tray.Destroy()
		p.tray = nil
		return
	}
	menu := p.app.NewMenu()
	menu.Add("Open Upfront").OnClick(func(*application.Context) { p.show() })
	menu.Add("Quit").OnClick(func(*application.Context) { p.app.Quit() })
	p.tray = p.app.SystemTray.New()
	p.tray.SetIcon(icon)
	p.tray.SetTooltip(name)
	p.tray.SetMenu(menu)
	p.tray.OnClick(p.show)
}
