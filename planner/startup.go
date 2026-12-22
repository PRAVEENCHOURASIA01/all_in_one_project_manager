package planner

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

var quote = strings.NewReplacer(`\`, `\\\\`, `"`, `\\"`, "`", "\\\\`", `$`, `\\$`, `%`, `%%`)

func StartsAlone(file string) bool {
	_, err := os.Stat(file)
	return err == nil
}

func StartAlone(file, app string, on bool) error {
	if !on {
		if err := os.Remove(file); !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		return nil
	}
	if strings.ContainsAny(app, "\r\n") {
		return errors.New("Move Upfront to a folder with a simpler name first.")
	}
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return err
	}
	entry := "[Desktop Entry]\nType=Application\nName=Upfront\nExec=\"" + quote.Replace(app) + "\"\nTerminal=false\n"
	return os.WriteFile(file, []byte(entry), 0o644)
}
