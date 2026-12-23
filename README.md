# Upfront

Your tasks, reminders, calendar, charts and notes in one window. Free, works offline, and keeps everything on your computer.

- Type "Submit report Friday 5pm" and Upfront works out the day and time.
- Type "Gym every Monday 7am" and it comes back every week.
- Tasks with a time remind you before they start.
- See your day hour by hour. Drag a task onto a time, or type "physics 4pm for 2h".
- Press play on a task to start a timer. The minutes go into a chart.
- Break a task into steps. Paste a list and every line becomes a step.
- In the evening, move what is left to tomorrow with one click.
- Press Option+Shift+Space on a Mac, or Ctrl+Shift+Space on Windows, to add a task from any app. This works on Linux with X11, not with Wayland.
- Type "spent 450 food" or "studied 3h" and a chart draws itself.
- Search every task, note and chart with Cmd+F or Ctrl+F. It also looks inside linked PDF, Word and text files.
- To do, calendar, charts and notes sit in tabs at the top.
- Drag a task onto a day to move it.
- Link files to a note. The files stay where they are.
- Write notes with headings, checklists, tables, pictures, drawings, maths and code. Each one is saved as an ordinary Markdown file.
- Sort notes into notebooks, add tags, link them to each other and see them on a map.
- Put cards, notes and pictures on a whiteboard. Open a note as a mind map or as slides, or have it read aloud.
- Practise with flashcards made from your notes.
- Bring notes in from Notion, Obsidian or a folder, and save everything as one zip file.
- Seven looks, or your own background: black, white, any colour or a mix. A backup is made every day you use it.

No account, no ads, no tracking.

## Which file to download

| Your computer | File | Needs |
| --- | --- | --- |
| Mac | `Upfront-Mac.dmg` | macOS 13 or newer, Apple silicon or Intel |
| Windows | `Upfront-Windows.exe` | 64-bit Windows 10 or 11 |
| Ubuntu, Debian | `Upfront-Linux.deb` | Ubuntu 24.04 or Debian 13, or newer, on a 64-bit Intel or AMD computer |
| Other Linux | `Upfront-Linux.AppImage` | A 64-bit Intel or AMD system from 2024 or newer |

Upfront has no paid certificate, so your computer warns you the first time.

**Mac:** Open the `.dmg` and drag Upfront into Applications. Open it once, and macOS will block it. Go to System Settings > Privacy & Security, click Open Anyway and enter your password.

**Windows:** Run the `.exe`. If a blue SmartScreen warning appears, click More info, then Run anyway.

**Linux (`.AppImage`):** Right-click the file, open Properties, allow it to run as a program, then double-click it.

**Linux (`.deb`):** Open it with your software installer, or run `sudo apt install ./Upfront-Linux.deb`.

## Where your data is

| System | Folder |
| --- | --- |
| Mac | `~/Library/Application Support/Upfront` |
| Windows | `%AppData%\Upfront` |
| Linux | `~/.config/Upfront` |

## Build it yourself

You need Go and the Wails command line tool:

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

Then run `build/mac.sh`, `build/windows.sh` or `build/linux.sh` on that system. The result is in `out`.

## The website

The website is in `docs`. Its demo uses the app's own files, so run `build/site.sh` after changing anything in `frontend`.

## Publish a version

Change `build/version`, commit, and push a tag with the same number, such as `v0.1.0`. GitHub builds each version on its own system and puts all four files in one release.

## Licence

MIT
