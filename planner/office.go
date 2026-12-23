package planner

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"html"
	"io"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

const mostInside = 64 << 20

type leaf struct {
	name string
	text string
}

type parcel struct{ files map[string]*zip.File }

func openParcel(file string) (*parcel, func(), error) {
	reader, err := zip.OpenReader(file)
	if err != nil {
		return nil, nil, err
	}
	p := &parcel{map[string]*zip.File{}}
	for _, inside := range reader.File {
		p.files[strings.TrimPrefix(path.Clean("/"+inside.Name), "/")] = inside
	}
	return p, func() { reader.Close() }, nil
}

func (p *parcel) read(name string) []byte {
	file := p.files[strings.TrimPrefix(path.Clean("/"+name), "/")]
	if file == nil {
		return nil
	}
	reader, err := file.Open()
	if err != nil {
		return nil
	}
	defer reader.Close()
	data, _ := io.ReadAll(io.LimitReader(reader, mostInside))
	return data
}

func (p *parcel) links(name string) map[string]string {
	folder, file := path.Split(name)
	var list struct {
		Links []struct {
			ID     string `xml:"Id,attr"`
			Target string `xml:"Target,attr"`
		} `xml:"Relationship"`
	}
	xml.Unmarshal(p.read(folder+"_rels/"+file+".rels"), &list)
	links := map[string]string{}
	for _, link := range list.Links {
		if strings.HasPrefix(link.Target, "/") {
			links[link.ID] = strings.TrimPrefix(link.Target, "/")
		} else {
			links[link.ID] = path.Join(folder, link.Target)
		}
	}
	return links
}

func (p *parcel) numbered(shape *regexp.Regexp) []string {
	names := []string{}
	for name := range p.files {
		if shape.MatchString(name) {
			names = append(names, name)
		}
	}
	order := func(name string) int { n, _ := strconv.Atoi(shape.FindStringSubmatch(name)[1]); return n }
	sort.Slice(names, func(a, b int) bool { return order(names[a]) < order(names[b]) })
	return names
}

func each(data []byte, visit func(token xml.Token, attr func(string) string)) {
	decoder := xml.NewDecoder(bytes.NewReader(data))
	decoder.Strict = false
	decoder.CharsetReader = func(_ string, input io.Reader) (io.Reader, error) { return input, nil }
	for {
		token, err := decoder.RawToken()
		if err != nil {
			return
		}
		visit(token, func(name string) string {
			if start, ok := token.(xml.StartElement); ok {
				for _, one := range start.Attr {
					if one.Name.Local == name {
						return one.Value
					}
				}
			}
			return ""
		})
	}
}

func officeText(data []byte) string {
	var out strings.Builder
	in, hidden := 0, 0
	each(data, func(token xml.Token, _ func(string) string) {
		switch token := token.(type) {
		case xml.StartElement:
			switch token.Name.Local {
			case "t":
				in++
			case "tab":
				out.WriteByte(' ')
			case "br", "cr":
				out.WriteByte('\n')
			case "del", "Fallback":
				hidden++
			}
		case xml.EndElement:
			switch token.Name.Local {
			case "t":
				in--
			case "p":
				out.WriteByte('\n')
			case "tc":
				out.WriteByte(' ')
			case "del", "Fallback":
				hidden--
			}
		case xml.CharData:
			if in > 0 && hidden == 0 {
				out.Write(token)
			}
		}
	})
	return out.String()
}

func readWord(file string) ([]leaf, error) {
	p, done, err := openParcel(file)
	if err != nil {
		return nil, err
	}
	defer done()
	main := "word/document.xml"
	for _, target := range p.links("") {
		if strings.HasSuffix(target, "document.xml") || strings.HasSuffix(target, "document2.xml") {
			main = target
		}
	}
	text := officeText(p.read(main))
	for _, more := range []string{"word/footnotes.xml", "word/endnotes.xml"} {
		text += officeText(p.read(more))
	}
	return []leaf{{"", text}}, nil
}

var slideShape, sheetShape = regexp.MustCompile(`^ppt/slides/slide(\d+)\.xml$`), regexp.MustCompile(`^xl/worksheets/sheet(\d+)\.xml$`)

func readSlides(file string) ([]leaf, error) {
	p, done, err := openParcel(file)
	if err != nil {
		return nil, err
	}
	defer done()
	names, links := []string{}, p.links("ppt/presentation.xml")
	each(p.read("ppt/presentation.xml"), func(token xml.Token, _ func(string) string) {
		if start, ok := token.(xml.StartElement); ok && start.Name.Local == "sldId" {
			for _, one := range start.Attr {
				if one.Name.Local == "id" && one.Name.Space != "" {
					names = append(names, links[one.Value])
				}
			}
		}
	})
	if len(names) == 0 {
		names = p.numbered(slideShape)
	}
	leaves := []leaf{}
	for n, name := range names {
		text := officeText(p.read(name))
		for _, target := range p.links(name) {
			if strings.Contains(target, "notesSlide") {
				text += "\n" + officeText(p.read(target))
			}
		}
		leaves = append(leaves, leaf{"Slide " + strconv.Itoa(n+1), text})
	}
	return leaves, nil
}

func readSheets(file string) ([]leaf, error) {
	p, done, err := openParcel(file)
	if err != nil {
		return nil, err
	}
	defer done()
	shared := []string{}
	var one strings.Builder
	in, sound := false, 0
	each(p.read("xl/sharedStrings.xml"), func(token xml.Token, _ func(string) string) {
		switch token := token.(type) {
		case xml.StartElement:
			switch token.Name.Local {
			case "si":
				one.Reset()
			case "t":
				in = true
			case "rPh":
				sound++
			}
		case xml.EndElement:
			switch token.Name.Local {
			case "si":
				shared = append(shared, one.String())
			case "t":
				in = false
			case "rPh":
				sound--
			}
		case xml.CharData:
			if in && sound == 0 {
				one.Write(token)
			}
		}
	})
	type sheet struct{ name, file string }
	sheets, links := []sheet{}, p.links("xl/workbook.xml")
	each(p.read("xl/workbook.xml"), func(token xml.Token, attr func(string) string) {
		if start, ok := token.(xml.StartElement); ok && start.Name.Local == "sheet" {
			sheets = append(sheets, sheet{attr("name"), links[attr("id")]})
		}
	})
	if len(sheets) == 0 {
		for _, name := range p.numbered(sheetShape) {
			sheets = append(sheets, sheet{"", name})
		}
	}
	leaves := []leaf{}
	for _, sheet := range sheets {
		var out, cell strings.Builder
		kind, keep := "", false
		each(p.read(sheet.file), func(token xml.Token, attr func(string) string) {
			switch token := token.(type) {
			case xml.StartElement:
				switch token.Name.Local {
				case "c":
					kind = attr("t")
					cell.Reset()
				case "v", "t":
					keep = true
				}
			case xml.EndElement:
				switch token.Name.Local {
				case "v", "t":
					keep = false
				case "c":
					words := cell.String()
					if n, err := strconv.Atoi(words); kind == "s" && err == nil && n >= 0 && n < len(shared) {
						words = shared[n]
					}
					if words != "" {
						out.WriteString(words + "  ")
					}
				case "row":
					out.WriteByte('\n')
				}
			case xml.CharData:
				if keep {
					cell.Write(token)
				}
			}
		})
		leaves = append(leaves, leaf{sheet.name, out.String()})
	}
	return leaves, nil
}

func readOpen(file string) ([]leaf, error) {
	p, done, err := openParcel(file)
	if err != nil {
		return nil, err
	}
	defer done()
	leaves, text, deep := []leaf{}, &strings.Builder{}, 0
	each(p.read("content.xml"), func(token xml.Token, attr func(string) string) {
		switch token := token.(type) {
		case xml.StartElement:
			switch token.Name.Local {
			case "p", "h":
				deep++
			case "s":
				text.WriteByte(' ')
			case "tab":
				text.WriteByte(' ')
			case "line-break":
				text.WriteByte('\n')
			case "table", "page":
				if token.Name.Space == "table" && filepath.Ext(file) == ".ods" || token.Name.Space == "draw" {
					leaves = append(leaves, leaf{"", text.String()})
					text.Reset()
					leaves = append(leaves, leaf{attr("name"), ""})
				}
			}
		case xml.EndElement:
			switch token.Name.Local {
			case "p", "h":
				deep--
				text.WriteByte('\n')
			}
		case xml.CharData:
			if deep > 0 {
				text.Write(token)
			}
		}
	})
	leaves = append(leaves, leaf{"", text.String()})
	joined := []leaf{}
	name := ""
	for _, one := range leaves {
		if one.name != "" {
			name = one.name
		} else if strings.TrimSpace(one.text) != "" {
			joined = append(joined, leaf{name, one.text})
		}
	}
	return joined, nil
}

func readBook(file string) ([]leaf, error) {
	p, done, err := openParcel(file)
	if err != nil {
		return nil, err
	}
	defer done()
	root := ""
	each(p.read("META-INF/container.xml"), func(token xml.Token, attr func(string) string) {
		if start, ok := token.(xml.StartElement); ok && start.Name.Local == "rootfile" && root == "" {
			root = attr("full-path")
		}
	})
	files, order := map[string]string{}, []string{}
	each(p.read(root), func(token xml.Token, attr func(string) string) {
		if start, ok := token.(xml.StartElement); ok {
			switch start.Name.Local {
			case "item":
				files[attr("id")] = path.Join(path.Dir(root), attr("href"))
			case "itemref":
				order = append(order, attr("idref"))
			}
		}
	})
	leaves := []leaf{}
	for _, id := range order {
		leaves = append(leaves, leaf{"", webText(words(p.read(files[id])))})
	}
	return leaves, nil
}

var (
	webQuiet = regexp.MustCompile(`(?is)<(script|style|noscript|template)\b.*?</(script|style|noscript|template)\s*>|<!--.*?-->|<head\b.*?</head\s*>|<title\b.*?</title\s*>`)
	webLine  = regexp.MustCompile(`(?i)<(?:br|/p|/div|/li|/h[1-6]|/tr|/td|/th|/title|/section|/article|/blockquote|/pre|hr)\b[^>]*>`)
	webTag   = regexp.MustCompile(`(?s)<[a-zA-Z/!?][^>]*>`)
	gaps     = regexp.MustCompile(`[ \t\x{a0}]+`)
	webName  = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title`)
)

func webText(page string) string {
	name := ""
	if found := webName.FindStringSubmatch(page); found != nil {
		name = found[1] + "\n"
	}
	page = strings.ReplaceAll(strings.ReplaceAll(webQuiet.ReplaceAllString(page, " "), "\r", " "), "\n", " ")
	return html.UnescapeString(name + webTag.ReplaceAllString(webLine.ReplaceAllString(page, "\n"), ""))
}

func words(data []byte) string {
	switch {
	case bytes.HasPrefix(data, []byte{0xef, 0xbb, 0xbf}):
		data = data[3:]
	case bytes.HasPrefix(data, []byte{0xff, 0xfe}), bytes.HasPrefix(data, []byte{0xfe, 0xff}):
		low := data[0] == 0xff
		units := make([]uint16, 0, len(data)/2)
		for i := 2; i+1 < len(data); i += 2 {
			if low {
				units = append(units, uint16(data[i])|uint16(data[i+1])<<8)
			} else {
				units = append(units, uint16(data[i])<<8|uint16(data[i+1]))
			}
		}
		return string(utf16.Decode(units))
	}
	if utf8.Valid(data) {
		return string(data)
	}
	upper := []rune(upperWin)
	letters := make([]rune, len(data))
	for i, c := range data {
		if letters[i] = rune(c); c >= 0x80 && c < 0xa0 {
			letters[i] = upper[c-0x80]
		}
	}
	return string(letters)
}

var richQuiet = []string{"fonttbl", "colortbl", "stylesheet", "info", "pict", "themedata", "colorschememapping", "datastore", "latentstyles", "listtable", "listoverridetable", "generator", "header", "footer"}

func richText(data []byte) string {
	var out strings.Builder
	quiet, stack, skip := false, []bool{}, 0
	upper := []rune(upperWin)
	write := func(r rune) {
		if skip > 0 {
			skip--
		} else if !quiet {
			out.WriteRune(r)
		}
	}
	for at := 0; at < len(data); at++ {
		switch c := data[at]; c {
		case '{':
			stack = append(stack, quiet)
		case '}':
			if len(stack) > 0 {
				quiet, stack = stack[len(stack)-1], stack[:len(stack)-1]
			}
		case '\r', '\n':
		case '\\':
			if at+1 >= len(data) {
				return out.String()
			}
			at++
			c = data[at]
			if c == '\'' && at+2 < len(data) {
				value, _ := strconv.ParseUint(string(data[at+1:at+3]), 16, 8)
				at += 2
				if value >= 0x80 && value < 0xa0 {
					write(upper[value-0x80])
				} else {
					write(rune(value))
				}
				continue
			}
			if c == '*' {
				quiet = true
				continue
			}
			if c == '\n' || c == '\r' {
				write('\n')
				continue
			}
			if c|32 < 'a' || c|32 > 'z' {
				if c == '~' {
					c = ' '
				}
				write(rune(c))
				continue
			}
			from := at
			for at < len(data) && data[at]|32 >= 'a' && data[at]|32 <= 'z' {
				at++
			}
			word, start := string(data[from:at]), at
			if at < len(data) && data[at] == '-' {
				at++
			}
			for at < len(data) && number(data[at]) {
				at++
			}
			value, _ := strconv.Atoi(string(data[start:at]))
			if at >= len(data) || data[at] != ' ' {
				at--
			}
			switch word {
			case "par", "line", "row", "page", "sect":
				write('\n')
			case "tab", "cell":
				write(' ')
			case "u":
				if value < 0 {
					value += 65536
				}
				write(rune(value))
				skip = 1
			default:
				if slices.Contains(richQuiet, word) {
					quiet = true
				}
			}
		default:
			if c >= 0x80 && c < 0xa0 {
				write(upper[c-0x80])
			} else {
				write(rune(c))
			}
		}
	}
	return out.String()
}

var errUnknownKind = errors.New("this kind of file cannot be searched")
