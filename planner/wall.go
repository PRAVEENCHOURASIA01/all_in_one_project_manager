package planner

import (
	"bytes"
	"encoding/json"
	"path/filepath"
	"regexp"
	"strings"
)

var windowsDrive = regexp.MustCompile(`^[A-Za-z]:[\\/]`)

func readWall(text string) (map[string]any, []map[string]any) {
	reader := json.NewDecoder(strings.NewReader(text))
	reader.UseNumber()
	wall := map[string]any{}
	if reader.Decode(&wall) != nil {
		return nil, nil
	}
	list, _ := wall["nodes"].([]any)
	nodes := []map[string]any{}
	for _, one := range list {
		if node, ok := one.(map[string]any); ok {
			nodes = append(nodes, node)
		}
	}
	return wall, nodes
}

func wallOut(text string, pathOf func(id string) string) []byte {
	wall, nodes := readWall(text)
	changed := false
	for _, node := range nodes {
		id, _ := node["note"].(string)
		if id == "" {
			continue
		}
		if inside := pathOf(id); inside != "" && node["file"] != inside {
			node["file"] = inside
			changed = true
		}
	}
	if !changed {
		return []byte(text)
	}
	var out bytes.Buffer
	writer := json.NewEncoder(&out)
	writer.SetEscapeHTML(false)
	writer.SetIndent("", "\t")
	if writer.Encode(wall) != nil {
		return []byte(text)
	}
	return out.Bytes()
}

func wallFiles(text string) []File {
	files := []File{}
	_, nodes := readWall(text)
	for _, node := range nodes {
		full, _ := node["file"].(string)
		if node["type"] == "file" && (strings.HasPrefix(full, "/") || filepath.IsAbs(full) || windowsDrive.MatchString(full)) {
			files = append(files, File{Path: full, Name: lastPart(full)})
		}
	}
	return files
}
