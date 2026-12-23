package planner

import (
	"bytes"
	"compress/zlib"
	"encoding/ascii85"
	"errors"
	"io"
	"math"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf16"
)

var (
	errLocked = errors.New("this PDF is locked with a password")
	errBroken = errors.New("this PDF could not be read")
)

const mostUnpacked = 96 << 20

type (
	pdfName string
	pdfWord string
	pdfRef  int
	pdfDict map[pdfName]any
	pdfCode struct {
		dict pdfDict
		raw  []byte
	}
	pdfPlace struct{ at, stream, index int }
)

type pdfLexer struct {
	data []byte
	at   int
}

func blank(c byte) bool {
	return c <= ' ' && (c == ' ' || c == '\n' || c == '\r' || c == '\t' || c == 0 || c == '\f')
}
func mark(c byte) bool   { return strings.IndexByte("()<>[]{}/%", c) >= 0 }
func number(c byte) bool { return c >= '0' && c <= '9' }

func (l *pdfLexer) skip() {
	for l.at < len(l.data) {
		if c := l.data[l.at]; blank(c) {
			l.at++
		} else if c == '%' {
			for l.at < len(l.data) && l.data[l.at] != '\n' && l.data[l.at] != '\r' {
				l.at++
			}
		} else {
			return
		}
	}
}

func (l *pdfLexer) next(deep int) (any, bool) {
	l.skip()
	if l.at >= len(l.data) || deep > 60 {
		return nil, false
	}
	switch c := l.data[l.at]; {
	case c == '/':
		l.at++
		return l.name(), true
	case c == '(':
		return l.text(), true
	case c == '<':
		if l.at+1 < len(l.data) && l.data[l.at+1] == '<' {
			l.at += 2
			return l.dict(deep), true
		}
		return l.hex(), true
	case c == '[':
		l.at++
		list := []any{}
		for {
			l.skip()
			if l.at >= len(l.data) {
				return list, true
			}
			if l.data[l.at] == ']' {
				l.at++
				return list, true
			}
			value, ok := l.next(deep + 1)
			if !ok {
				return list, true
			}
			list = append(list, value)
		}
	case mark(c):
		l.at++
		return pdfWord(string(c)), true
	}
	from := l.at
	for l.at < len(l.data) && !blank(l.data[l.at]) && !mark(l.data[l.at]) {
		l.at++
	}
	word := string(l.data[from:l.at])
	if first := word[0]; number(first) || first == '-' || first == '+' || first == '.' {
		value, err := strconv.ParseFloat(word, 64)
		if err != nil {
			value, _ = strconv.ParseFloat(strings.TrimLeft(word[:min(len(word), 24)], "+-"), 64)
		}
		if number(first) && value == math.Trunc(value) && value < 1<<31 {
			if after, ok := l.reference(); ok {
				l.at = after
				return pdfRef(int(value)), true
			}
		}
		return value, true
	}
	switch word {
	case "true":
		return true, true
	case "false":
		return false, true
	case "null":
		return nil, true
	}
	return pdfWord(word), true
}

func (l *pdfLexer) reference() (int, bool) {
	at := l.at
	for at < len(l.data) && blank(l.data[at]) {
		at++
	}
	from := at
	for at < len(l.data) && number(l.data[at]) {
		at++
	}
	if at == from || at-from > 5 {
		return 0, false
	}
	gap := at
	for at < len(l.data) && blank(l.data[at]) {
		at++
	}
	if at == gap || at >= len(l.data) || l.data[at] != 'R' {
		return 0, false
	}
	return at + 1, at+1 >= len(l.data) || blank(l.data[at+1]) || mark(l.data[at+1])
}

func (l *pdfLexer) name() pdfName {
	name := []byte{}
	for l.at < len(l.data) && !blank(l.data[l.at]) && !mark(l.data[l.at]) {
		c := l.data[l.at]
		if c == '#' && l.at+2 < len(l.data) {
			if value, err := strconv.ParseUint(string(l.data[l.at+1:l.at+3]), 16, 8); err == nil {
				name = append(name, byte(value))
				l.at += 3
				continue
			}
		}
		name = append(name, c)
		l.at++
	}
	return pdfName(name)
}

func (l *pdfLexer) text() []byte {
	l.at++
	text, deep := []byte{}, 1
	for l.at < len(l.data) {
		c := l.data[l.at]
		l.at++
		switch c {
		case '(':
			deep++
		case ')':
			if deep--; deep == 0 {
				return text
			}
		case '\\':
			if l.at >= len(l.data) {
				return text
			}
			c = l.data[l.at]
			l.at++
			switch c {
			case 'n':
				c = '\n'
			case 'r':
				c = '\r'
			case 't':
				c = '\t'
			case 'b':
				c = '\b'
			case 'f':
				c = '\f'
			case '\r':
				if l.at < len(l.data) && l.data[l.at] == '\n' {
					l.at++
				}
				continue
			case '\n':
				continue
			default:
				if c >= '0' && c <= '7' {
					value := int(c - '0')
					for n := 0; n < 2 && l.at < len(l.data) && l.data[l.at] >= '0' && l.data[l.at] <= '7'; n++ {
						value = value*8 + int(l.data[l.at]-'0')
						l.at++
					}
					c = byte(value)
				}
			}
		}
		text = append(text, c)
	}
	return text
}

func (l *pdfLexer) hex() []byte {
	l.at++
	digits := []byte{}
	for l.at < len(l.data) && l.data[l.at] != '>' {
		if !blank(l.data[l.at]) {
			digits = append(digits, l.data[l.at])
		}
		l.at++
	}
	l.at++
	return unhex(digits)
}

func unhex(digits []byte) []byte {
	value := func(c byte) byte {
		switch {
		case number(c):
			return c - '0'
		case c >= 'a' && c <= 'f':
			return c - 'a' + 10
		case c >= 'A' && c <= 'F':
			return c - 'A' + 10
		}
		return 0
	}
	if len(digits)%2 == 1 {
		digits = append(digits, '0')
	}
	out := make([]byte, len(digits)/2)
	for i := range out {
		out[i] = value(digits[2*i])<<4 | value(digits[2*i+1])
	}
	return out
}

func (l *pdfLexer) dict(deep int) pdfDict {
	dict := pdfDict{}
	for {
		l.skip()
		if l.at >= len(l.data) {
			return dict
		}
		if l.data[l.at] == '>' {
			l.at = min(len(l.data), l.at+2)
			return dict
		}
		key, ok := l.next(deep + 1)
		if !ok {
			return dict
		}
		name, ok := key.(pdfName)
		if !ok {
			continue
		}
		value, ok := l.next(deep + 1)
		if !ok {
			return dict
		}
		if word, ok := value.(pdfWord); ok && word == ">" {
			l.at++
			return dict
		}
		dict[name] = value
	}
}

type pdfFile struct {
	data   []byte
	places map[int]pdfPlace
	starts []int
	known  map[int]any
	busy   map[int]bool
	packs  map[int][]byte
	fonts  map[any]*pdfFont
	lock   *pdfLock
	budget int
	until  time.Time
}

func openPDF(data []byte) (*pdfFile, pdfDict, error) {
	f := &pdfFile{data: data, places: map[int]pdfPlace{}, known: map[int]any{}, busy: map[int]bool{}, packs: map[int][]byte{}, fonts: map[any]*pdfFont{}, budget: 4 * mostUnpacked, until: time.Now().Add(25 * time.Second)}
	if !bytes.Contains(data[:min(len(data), 2048)], []byte("%PDF")) {
		return nil, nil, errBroken
	}
	owners := map[int]int{}
	for at := 0; ; {
		found := bytes.Index(data[at:], []byte("obj"))
		if found < 0 {
			break
		}
		at += found + 3
		if id, start, ok := f.header(at - 3); ok {
			f.places[id] = pdfPlace{at: at}
			f.starts = append(f.starts, start)
			owners[start] = id
		}
	}
	if len(f.places) == 0 {
		return nil, nil, errBroken
	}
	if err := f.unlock(); err != nil {
		return nil, nil, err
	}
	for at := 0; ; {
		found := bytes.Index(data[at:], []byte("/ObjStm"))
		if found < 0 {
			break
		}
		at += found + 7
		n := sort.SearchInts(f.starts, at) - 1
		if n < 0 {
			continue
		}
		f.unpackList(owners[f.starts[n]], f.starts[n])
	}
	root := f.root()
	if root == nil {
		return nil, nil, errBroken
	}
	return f, root, nil
}

func (f *pdfFile) header(at int) (id, start int, ok bool) {
	back := func(at int, want func(byte) bool) int {
		for at > 0 && want(f.data[at-1]) {
			at--
		}
		return at
	}
	gap := back(at, blank)
	edition := back(gap, number)
	middle := back(edition, blank)
	start = back(middle, number)
	if gap == at && edition == gap || edition == gap || middle == edition || start == middle || middle-start > 9 {
		return 0, 0, false
	}
	id, err := strconv.Atoi(string(f.data[start:middle]))
	return id, start, err == nil
}

func (f *pdfFile) unpackList(id, start int) {
	pack, ok := f.object(pdfRef(id)).(pdfCode)
	if !ok || pack.dict["Type"] != pdfName("ObjStm") {
		return
	}
	data := f.unpack(pack, id)
	first, count := int(f.float(pack.dict["First"])), int(f.float(pack.dict["N"]))
	if first <= 0 || first > len(data) {
		return
	}
	f.packs[id] = data
	head := pdfLexer{data: data[:first]}
	for range count {
		number, ok := head.next(0)
		offset, fine := head.next(0)
		if !ok || !fine {
			return
		}
		inner, place := int(f.float(number)), first+int(f.float(offset))
		if old, have := f.places[inner]; have && f.where(old) > start || place < 0 || place > len(data) {
			continue
		}
		f.places[inner] = pdfPlace{at: place, stream: id}
		delete(f.known, inner)
	}
}

func (f *pdfFile) where(place pdfPlace) int {
	if place.stream != 0 {
		return f.places[place.stream].at
	}
	return place.at
}

func (f *pdfFile) root() pdfDict {
	try := func(value any) pdfDict {
		if dict, ok := f.object(value).(pdfDict); ok && dict["Pages"] != nil {
			return dict
		}
		return nil
	}
	for at := len(f.data); at > 0; {
		at = bytes.LastIndex(f.data[:at], []byte("/Root"))
		if at < 0 {
			break
		}
		lexer := pdfLexer{data: f.data, at: at + 5}
		if value, ok := lexer.next(0); ok {
			if dict := try(value); dict != nil {
				return dict
			}
		}
	}
	for id := range f.places {
		if dict := try(pdfRef(id)); dict != nil && dict["Type"] == pdfName("Catalog") {
			return dict
		}
	}
	return nil
}

func (f *pdfFile) object(value any) any {
	for range 12 {
		ref, ok := value.(pdfRef)
		if !ok {
			return value
		}
		value = f.fetch(int(ref))
	}
	return nil
}

func (f *pdfFile) fetch(id int) any {
	if value, ok := f.known[id]; ok {
		return value
	}
	place, ok := f.places[id]
	if !ok || f.busy[id] {
		return nil
	}
	f.busy[id] = true
	defer delete(f.busy, id)
	lexer := pdfLexer{data: f.data, at: place.at}
	if place.stream != 0 {
		lexer.data = f.packs[place.stream]
	}
	value, _ := lexer.next(0)
	if dict, ok := value.(pdfDict); ok && place.stream == 0 {
		lexer.skip()
		if bytes.HasPrefix(f.data[lexer.at:], []byte("stream")) {
			value = pdfCode{dict, f.streamAt(lexer.at+6, dict)}
		}
	}
	f.known[id] = value
	return value
}

func (f *pdfFile) streamAt(at int, dict pdfDict) []byte {
	if at < len(f.data) && f.data[at] == '\r' {
		at++
	}
	if at < len(f.data) && f.data[at] == '\n' {
		at++
	}
	if length := int(f.float(dict["Length"])); length > 0 && at+length <= len(f.data) {
		rest := pdfLexer{data: f.data, at: at + length}
		for rest.at < len(rest.data) && blank(rest.data[rest.at]) {
			rest.at++
		}
		if bytes.HasPrefix(f.data[rest.at:], []byte("endstream")) {
			return f.data[at : at+length]
		}
	}
	end := bytes.Index(f.data[at:], []byte("endstream"))
	if end < 0 {
		return f.data[at:]
	}
	return f.data[at : at+end]
}

func (f *pdfFile) float(value any) float64 {
	number, _ := f.object(value).(float64)
	return number
}

func (f *pdfFile) dict(value any) pdfDict {
	switch value := f.object(value).(type) {
	case pdfDict:
		return value
	case pdfCode:
		return value.dict
	}
	return nil
}

func (f *pdfFile) list(value any) []any {
	switch value := f.object(value).(type) {
	case []any:
		return value
	case nil:
		return nil
	default:
		return []any{value}
	}
}

func (f *pdfFile) unpack(code pdfCode, id int) []byte {
	data := code.raw
	filters, options := f.list(code.dict["Filter"]), f.list(code.dict["DecodeParms"])
	if f.lock != nil && code.dict["Type"] != pdfName("XRef") && !(len(filters) > 0 && f.object(filters[0]) == pdfName("Crypt")) {
		data = f.lock.open(data, id)
	}
	for n, filter := range filters {
		var option pdfDict
		if n < len(options) {
			option = f.dict(options[n])
		}
		switch f.object(filter) {
		case pdfName("FlateDecode"), pdfName("Fl"):
			data = f.predict(inflate(data, min(mostUnpacked, f.budget)), option)
		case pdfName("LZWDecode"), pdfName("LZW"):
			early := 1
			if option["EarlyChange"] != nil {
				early = int(f.float(option["EarlyChange"]))
			}
			data = f.predict(unLZW(data, early, min(mostUnpacked, f.budget)), option)
		case pdfName("ASCII85Decode"), pdfName("A85"):
			if end := bytes.IndexByte(data, '~'); end >= 0 {
				data = data[:end]
			}
			data, _ = io.ReadAll(ascii85.NewDecoder(bytes.NewReader(bytes.TrimPrefix(bytes.TrimSpace(data), []byte("<~")))))
		case pdfName("ASCIIHexDecode"), pdfName("AHx"):
			lexer := pdfLexer{data: append([]byte("<"), data...)}
			data = lexer.hex()
		case pdfName("RunLengthDecode"), pdfName("RL"):
			data = unRun(data)
		case pdfName("Crypt"):
		default:
			return nil
		}
		f.budget -= len(data)
		if f.budget <= 0 {
			return nil
		}
	}
	return data
}

func inflate(data []byte, most int) []byte {
	reader, err := zlib.NewReader(bytes.NewReader(data))
	if err != nil {
		return nil
	}
	defer reader.Close()
	out, _ := io.ReadAll(io.LimitReader(reader, int64(most)))
	return out
}

func unRun(data []byte) []byte {
	out := []byte{}
	for at := 0; at < len(data) && data[at] != 128; {
		n := int(data[at])
		at++
		if n < 128 {
			end := min(len(data), at+n+1)
			out = append(out, data[at:end]...)
			at = end
		} else if at < len(data) {
			out = append(out, bytes.Repeat(data[at:at+1], 257-n)...)
			at++
		}
	}
	return out
}

func unLZW(data []byte, early, most int) []byte {
	out, table := []byte{}, make([][]byte, 258, 4096)
	for i := range 256 {
		table[i] = []byte{byte(i)}
	}
	bits, held, width := 0, 0, 9
	var before []byte
	for _, c := range data {
		held, bits = held<<8|int(c), bits+8
		if bits < width {
			continue
		}
		bits -= width
		code := held >> bits & (1<<width - 1)
		held &= 1<<bits - 1
		if code == 257 || len(out) > most {
			break
		}
		if code == 256 {
			table, width, before = table[:258], 9, nil
			continue
		}
		var part []byte
		switch {
		case code < len(table) && code != 256:
			part = table[code]
		case before != nil:
			part = append(slices.Clone(before), before[0])
		default:
			return out
		}
		out = append(out, part...)
		if before != nil && len(table) < 4096 {
			table = append(table, append(slices.Clone(before), part[0]))
		}
		before = part
		switch size := len(table) + early; {
		case size >= 2048:
			width = 12
		case size >= 1024:
			width = 11
		case size >= 512:
			width = 10
		default:
			width = 9
		}
	}
	return out
}

func (f *pdfFile) predict(data []byte, option pdfDict) []byte {
	kind := int(f.float(option["Predictor"]))
	if kind < 10 {
		return data
	}
	number := func(name pdfName, usual int) int {
		if option[name] == nil {
			return usual
		}
		return int(f.float(option[name]))
	}
	size := max(1, number("Colors", 1)*number("BitsPerComponent", 8)/8)
	row := (number("Colors", 1)*number("BitsPerComponent", 8)*number("Columns", 1) + 7) / 8
	if row <= 0 || row > len(data) {
		return data
	}
	out, above := make([]byte, 0, len(data)), make([]byte, row)
	for at := 0; at+1 < len(data); at += row + 1 {
		how, line := data[at], slices.Clone(data[at+1:min(len(data), at+1+row)])
		for i := range line {
			var left, up, corner byte
			up = above[i]
			if i >= size {
				left, corner = line[i-size], above[i-size]
			}
			switch how {
			case 1:
				line[i] += left
			case 2:
				line[i] += up
			case 3:
				line[i] += byte((int(left) + int(up)) / 2)
			case 4:
				line[i] += paeth(left, up, corner)
			}
		}
		out = append(out, line...)
		copy(above, line)
	}
	return out
}

func paeth(a, b, c byte) byte {
	p := int(a) + int(b) - int(c)
	pa, pb, pc := abs(p-int(a)), abs(p-int(b)), abs(p-int(c))
	if pa <= pb && pa <= pc {
		return a
	}
	if pb <= pc {
		return b
	}
	return c
}

func abs(n int) int { return max(n, -n) }

func (f *pdfFile) pages(root pdfDict, each func(number int, page, resources pdfDict)) {
	seen, count := map[any]bool{}, 0
	var walk func(value any, resources pdfDict, deep int)
	walk = func(value any, resources pdfDict, deep int) {
		if ref, ok := value.(pdfRef); ok {
			if seen[ref] {
				return
			}
			seen[ref] = true
		}
		node := f.dict(value)
		if node == nil || deep > 60 || time.Now().After(f.until) {
			return
		}
		if own := f.dict(node["Resources"]); own != nil {
			resources = own
		}
		if kids := f.list(node["Kids"]); node["Kids"] != nil && node["Type"] != pdfName("Page") {
			for _, kid := range kids {
				walk(kid, resources, deep+1)
			}
			return
		}
		count++
		each(count, node, resources)
	}
	walk(root["Pages"], nil, 0)
}

type matrix [6]float64

func (m matrix) times(n matrix) matrix {
	return matrix{m[0]*n[0] + m[1]*n[2], m[0]*n[1] + m[1]*n[3], m[2]*n[0] + m[3]*n[2], m[2]*n[1] + m[3]*n[3], m[4]*n[0] + m[5]*n[2] + n[4], m[4]*n[1] + m[5]*n[3] + n[5]}
}

type pdfPen struct {
	file       *pdfFile
	out        strings.Builder
	endX, endY float64
	begun      bool
	last       rune
	spans      []*string
}

type pdfState struct {
	place                          matrix
	font                           *pdfFont
	size, letter, word, wide, lead float64
}

func (f *pdfFile) pageText(page, resources pdfDict) string {
	code := []byte{}
	for _, part := range f.list(page["Contents"]) {
		id := 0
		if ref, ok := part.(pdfRef); ok {
			id = int(ref)
		} else if ref, ok := page["Contents"].(pdfRef); ok {
			id = int(ref)
		}
		if stream, ok := f.object(part).(pdfCode); ok {
			code = append(append(code, f.unpack(stream, id)...), '\n')
		}
	}
	pen := &pdfPen{file: f}
	pen.run(code, resources, pdfState{place: matrix{1, 0, 0, 1, 0, 0}, wide: 1}, 0)
	return pen.out.String()
}

func (p *pdfPen) run(code []byte, resources pdfDict, state pdfState, deep int) {
	f, lexer, values, saved := p.file, pdfLexer{data: code}, []any{}, []pdfState{}
	text, line := matrix{1, 0, 0, 1, 0, 0}, matrix{1, 0, 0, 1, 0, 0}
	at := func(n int) float64 {
		if n < len(values) {
			value, _ := values[n].(float64)
			return value
		}
		return 0
	}
	move := func(x, y float64) { line = matrix{1, 0, 0, 1, x, y}.times(line); text = line }
	show := func(value any) {
		if raw, ok := value.([]byte); ok {
			p.show(raw, &state, &text)
		}
	}
	for steps := 0; ; steps++ {
		if steps%4096 == 4095 && time.Now().After(f.until) {
			return
		}
		value, ok := lexer.next(0)
		if !ok {
			return
		}
		word, ok := value.(pdfWord)
		if !ok {
			if len(values) < 64 {
				values = append(values, value)
			}
			continue
		}
		switch word {
		case "q":
			saved = append(saved, state)
		case "Q":
			if len(saved) > 0 {
				state, saved = saved[len(saved)-1], saved[:len(saved)-1]
			}
		case "cm":
			state.place = matrix{at(0), at(1), at(2), at(3), at(4), at(5)}.times(state.place)
		case "BT":
			text, line = matrix{1, 0, 0, 1, 0, 0}, matrix{1, 0, 0, 1, 0, 0}
		case "Tf":
			if len(values) > 1 {
				name, _ := values[0].(pdfName)
				state.font, state.size = f.font(f.dict(resources["Font"])[name]), at(1)
			}
		case "Tc":
			state.letter = at(0)
		case "Tw":
			state.word = at(0)
		case "Tz":
			state.wide = at(0) / 100
		case "TL":
			state.lead = at(0)
		case "Td":
			move(at(0), at(1))
		case "TD":
			state.lead = -at(1)
			move(at(0), at(1))
		case "Tm":
			line = matrix{at(0), at(1), at(2), at(3), at(4), at(5)}
			text = line
		case "T*":
			move(0, -state.lead)
		case "Tj":
			if len(values) > 0 {
				show(values[len(values)-1])
			}
		case "'":
			move(0, -state.lead)
			if len(values) > 0 {
				show(values[len(values)-1])
			}
		case "\"":
			state.word, state.letter = at(0), at(1)
			move(0, -state.lead)
			if len(values) > 2 {
				show(values[2])
			}
		case "TJ":
			if len(values) > 0 {
				parts, _ := values[len(values)-1].([]any)
				for _, part := range parts {
					if shift, ok := part.(float64); ok {
						text = matrix{1, 0, 0, 1, -shift / 1000 * state.size * state.wide, 0}.times(text)
					} else {
						show(part)
					}
				}
			}
		case "gs":
			if len(values) > 0 {
				name, _ := values[0].(pdfName)
				if font := f.list(f.dict(f.dict(resources["ExtGState"])[name])["Font"]); len(font) == 2 {
					state.font, state.size = f.font(font[0]), f.float(font[1])
				}
			}
		case "Do":
			if len(values) > 0 && deep < 8 {
				name, _ := values[0].(pdfName)
				ref := f.dict(resources["XObject"])[name]
				form, ok := f.object(ref).(pdfCode)
				if !ok || f.object(form.dict["Subtype"]) != pdfName("Form") {
					break
				}
				inner, own := state, f.dict(form.dict["Resources"])
				if own == nil {
					own = resources
				}
				if m := f.list(form.dict["Matrix"]); len(m) == 6 {
					inner.place = matrix{f.float(m[0]), f.float(m[1]), f.float(m[2]), f.float(m[3]), f.float(m[4]), f.float(m[5])}.times(inner.place)
				}
				id, _ := ref.(pdfRef)
				p.run(f.unpack(form, int(id)), own, inner, deep+1)
			}
		case "BMC":
			p.spans = append(p.spans, nil)
		case "BDC":
			if len(values) > 1 {
				p.span(values[1], resources)
			} else {
				p.spans = append(p.spans, nil)
			}
		case "EMC":
			if len(p.spans) > 0 {
				p.spans = p.spans[:len(p.spans)-1]
			}
		case "BI":
			lexer.picture()
		}
		values = values[:0]
	}
}

func (l *pdfLexer) picture() {
	for {
		value, ok := l.next(0)
		if !ok {
			return
		}
		if value == pdfWord("ID") {
			break
		}
	}
	for at := l.at + 1; at+2 <= len(l.data); at++ {
		if l.data[at] == 'E' && l.data[at+1] == 'I' && blank(l.data[at-1]) && (at+2 == len(l.data) || blank(l.data[at+2])) {
			after := pdfLexer{data: l.data[at+2 : min(len(l.data), at+42)]}
			if !bytes.ContainsFunc(after.data, func(r rune) bool { return r < ' ' && r != '\n' && r != '\r' && r != '\t' || r > '~' }) {
				l.at = at + 2
				return
			}
		}
	}
	l.at = len(l.data)
}

func (p *pdfPen) show(raw []byte, state *pdfState, text *matrix) {
	font := state.font
	if font == nil {
		return
	}
	for len(raw) > 0 {
		code, size := font.code(raw)
		raw = raw[size:]
		place := text.times(state.place)
		scale := math.Hypot(place[0], place[1])
		if scale == 0 {
			scale = 1
		}
		tall := math.Abs(state.size) * math.Hypot(place[2], place[3])
		if tall == 0 {
			tall = 1
		}
		words := font.words(code, size)
		advance := font.width(code)*state.size + state.letter
		if size == 1 && code == ' ' {
			advance += state.word
		}
		p.gap(place, scale, tall)
		if instead := p.instead(); instead != nil {
			words, *instead = *instead, ""
		}
		p.write(words)
		*text = matrix{1, 0, 0, 1, advance * state.wide, 0}.times(*text)
		place = text.times(state.place)
		p.endX, p.endY, p.begun = place[4], place[5], true
	}
}

func (p *pdfPen) instead() *string {
	for _, span := range p.spans {
		if span != nil {
			return span
		}
	}
	return nil
}

func (p *pdfPen) span(value any, resources pdfDict) {
	if name, ok := value.(pdfName); ok {
		value = p.file.dict(resources["Properties"])[name]
	}
	if text, ok := p.file.object(p.file.dict(value)["ActualText"]).([]byte); ok {
		words := pdfWords(text)
		p.spans = append(p.spans, &words)
		return
	}
	p.spans = append(p.spans, nil)
}

func pdfWords(raw []byte) string {
	switch {
	case bytes.HasPrefix(raw, []byte{0xfe, 0xff}):
		return fromUTF16(raw[2:])
	case bytes.HasPrefix(raw, []byte{0xef, 0xbb, 0xbf}):
		return string(raw[3:])
	}
	return words(raw)
}

func (p *pdfPen) gap(place matrix, scale, tall float64) {
	if !p.begun || p.last == '\n' || p.last == 0 {
		return
	}
	dx, dy := place[4]-p.endX, place[5]-p.endY
	along, across := (dx*place[0]+dy*place[1])/scale, (dy*place[0]-dx*place[1])/scale
	switch {
	case math.Abs(across) > .45*tall || along < -1.2*tall:
		p.write("\n")
	case along > .16*tall && p.last != ' ':
		p.write(" ")
	}
}

func (p *pdfPen) write(words string) {
	for _, r := range words {
		if r == '\r' || r == '\t' || r == '\u00a0' {
			r = ' '
		}
		if r < ' ' && r != '\n' || r == '\u00ad' || r == '\ufeff' || r == '\ufffd' || r == '\u200b' {
			continue
		}
		p.last = r
		p.out.WriteRune(r)
	}
}

func fromUTF16(raw []byte) string {
	units := make([]uint16, len(raw)/2)
	for i := range units {
		units[i] = uint16(raw[2*i])<<8 | uint16(raw[2*i+1])
	}
	return string(utf16.Decode(units))
}
