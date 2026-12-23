package planner

import (
	"regexp"
	"strconv"
	"strings"
)

const (
	upperWin = "€•‚ƒ„…†‡ˆ‰Š‹Œ•Ž••‘’“”•–—˜™š›œ•žŸ"
	upperMac = "ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uf8ffÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ"
	upperOld = "¡¢£⁄¥ƒ§¤'“«‹›ﬁﬂ\x00–†‡·\x00¶•‚„”»…‰\x00¿\x00`´ˆ˜¯˘˙¨\x00˚¸\x00˝˛ˇ—\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00Æ\x00ª\x00\x00\x00\x00ŁØŒº\x00\x00\x00\x00\x00æ\x00\x00\x00ı\x00\x00łøœß"
	narrow   = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584"
)

var (
	glyphs = func() map[string]string {
		names := map[string]string{"nbspace": " ", "middot": "·", "dotlessj": "j", "visiblespace": " ", "ff": "ff", "ffi": "ffi", "ffl": "ffl", "fi": "fi", "fl": "fl"}
		for pair := range strings.FieldsSeq(glyphNames) {
			name, code, _ := strings.Cut(pair, "=")
			value, _ := strconv.ParseInt(code, 16, 32)
			if _, have := names[name]; !have {
				names[name] = string(rune(value))
			}
		}
		return names
	}()
	joined       = strings.NewReplacer("ﬀ", "ff", "ﬁ", "fi", "ﬂ", "fl", "ﬃ", "ffi", "ﬄ", "ffl", "ﬅ", "st", "ﬆ", "st")
	ownEncoding  = regexp.MustCompile(`dup\s+(\d{1,3})\s*/(\S+)\s+put`)
	usualWidths  = strings.Fields(narrow)
	glyphByCode  = regexp.MustCompile(`^u(?:ni)?([0-9A-Fa-f]{4,6})$`)
	fixedWidths  = regexp.MustCompile(`(?i)courier|mono`)
	unicodeCodes = regexp.MustCompile(`UCS2|UTF16`)
)

type pdfFont struct {
	pair    bool
	unicode bool
	spaces  []pdfSpace
	text    map[int]string
	simple  [256]string
	widths  map[int]float64
	usual   float64
	scale   float64
	guess   bool
}

type pdfSpace struct{ size, low, high int }

func glyph(name string) string {
	if words, ok := glyphs[name]; ok {
		return words
	}
	if len(name) == 1 {
		return name
	}
	if short, _, cut := strings.Cut(name, "."); cut && short != "" {
		return glyph(short)
	}
	if strings.Contains(name, "_") {
		words := ""
		for part := range strings.SplitSeq(name, "_") {
			words += glyph(part)
		}
		return words
	}
	if found := glyphByCode.FindStringSubmatch(name); found != nil {
		value, _ := strconv.ParseInt(found[1], 16, 32)
		return string(rune(value))
	}
	return ""
}

func (f *pdfFile) font(value any) *pdfFont {
	if ref, ok := value.(pdfRef); ok {
		if font, ok := f.fonts[ref]; ok {
			return font
		}
		font := f.readFont(f.dict(value))
		f.fonts[ref] = font
		return font
	}
	return f.readFont(f.dict(value))
}

func (f *pdfFile) readFont(dict pdfDict) *pdfFont {
	if dict == nil {
		return nil
	}
	font := &pdfFont{widths: map[int]float64{}, usual: 500, scale: .001}
	if stream, ok := f.object(dict["ToUnicode"]).(pdfCode); ok {
		id, _ := dict["ToUnicode"].(pdfRef)
		font.text, font.spaces = readCMap(f.unpack(stream, int(id)))
	}
	base, _ := f.object(dict["BaseFont"]).(pdfName)
	if f.object(dict["Subtype"]) == pdfName("Type0") {
		font.pair, font.usual = true, 1000
		encoding, _ := f.object(dict["Encoding"]).(pdfName)
		font.unicode = unicodeCodes.MatchString(string(encoding))
		if stream, ok := f.object(dict["Encoding"]).(pdfCode); ok {
			id, _ := dict["Encoding"].(pdfRef)
			_, font.spaces = readCMap(f.unpack(stream, int(id)))
		} else {
			font.spaces = nil
		}
		if below := f.list(dict["DescendantFonts"]); len(below) > 0 {
			inner := f.dict(below[0])
			if inner["DW"] != nil {
				font.usual = f.float(inner["DW"])
			}
			f.pairWidths(font, f.list(inner["W"]))
		}
		return font
	}
	inner := f.dict(dict["FontDescriptor"])
	f.encode(font, dict, inner)
	if widths := f.list(dict["Widths"]); dict["Widths"] != nil {
		first := int(f.float(dict["FirstChar"]))
		for n, width := range widths[:min(len(widths), 256)] {
			font.widths[first+n] = f.float(width)
		}
		if missing := f.float(inner["MissingWidth"]); missing > 0 {
			font.usual = missing
		}
	} else if fixedWidths.MatchString(string(base)) {
		font.usual = 600
	} else {
		for n, width := range usualWidths {
			font.widths[32+n], _ = strconv.ParseFloat(width, 64)
		}
	}
	if m := f.list(dict["FontMatrix"]); f.object(dict["Subtype"]) == pdfName("Type3") && len(m) == 6 {
		font.scale = f.float(m[0])
	}
	return font
}

func (f *pdfFile) encode(font *pdfFont, dict, inner pdfDict) {
	upper, first := upperOld, 0xa1
	encoding := f.object(dict["Encoding"])
	base, _ := encoding.(pdfName)
	if more, ok := encoding.(pdfDict); ok {
		base, _ = f.object(more["BaseEncoding"]).(pdfName)
	}
	embedded := inner["FontFile"] != nil || inner["FontFile3"] != nil
	switch {
	case base == "WinAnsiEncoding" || base == "" && !embedded:
		upper, first = upperWin, 0x80
	case base == "MacRomanEncoding":
		upper, first = upperMac, 0x80
	}
	for code := 32; code < 127; code++ {
		font.simple[code] = string(rune(code))
	}
	for n, r := range []rune(upper) {
		if r != 0 && first+n < 256 {
			font.simple[first+n] = string(r)
		}
	}
	if first == 0x80 && upper == upperWin {
		for code := 0xa0; code < 256; code++ {
			font.simple[code] = string(rune(code))
		}
	}
	if stream, ok := f.object(inner["FontFile"]).(pdfCode); ok && base == "" {
		id, _ := inner["FontFile"].(pdfRef)
		program := f.unpack(stream, int(id))
		if clear := int(f.float(stream.dict["Length1"])); clear > 0 && clear < len(program) {
			program = program[:clear]
		}
		for _, found := range ownEncoding.FindAllSubmatch(program, 256) {
			if code, _ := strconv.Atoi(string(found[1])); code < 256 {
				font.simple[code] = glyph(string(found[2]))
			}
		}
	}
	if more, ok := encoding.(pdfDict); ok {
		code := 0
		for _, part := range f.list(more["Differences"]) {
			switch part := f.object(part).(type) {
			case float64:
				code = int(part)
			case pdfName:
				if code >= 0 && code < 256 {
					font.simple[code] = glyph(string(part))
				}
				code++
			}
		}
	}
}

func (f *pdfFile) pairWidths(font *pdfFont, list []any) {
	for n := 0; n+1 < len(list); {
		first := int(f.float(list[n]))
		if widths, ok := f.object(list[n+1]).([]any); ok {
			for i, width := range widths {
				font.widths[first+i] = f.float(width)
			}
			n += 2
			continue
		}
		if n+2 >= len(list) {
			return
		}
		last, width := int(f.float(list[n+1])), f.float(list[n+2])
		for code := first; code <= last && code < first+65536; code++ {
			font.widths[code] = width
		}
		n += 3
	}
}

func (font *pdfFont) code(raw []byte) (code, size int) {
	if !font.pair {
		return int(raw[0]), 1
	}
	for size := 1; size <= min(4, len(raw)) && len(font.spaces) > 0; size++ {
		code = code<<8 | int(raw[size-1])
		for _, space := range font.spaces {
			if space.size == size && code >= space.low && code <= space.high {
				return code, size
			}
		}
	}
	if len(raw) == 1 {
		return int(raw[0]), 1
	}
	return int(raw[0])<<8 | int(raw[1]), 2
}

func (font *pdfFont) words(code, size int) string {
	if words, ok := font.text[code]; ok && strings.Trim(words, "\x00\ufffd") != "" {
		return joined.Replace(words)
	}
	if !font.pair {
		return joined.Replace(font.simple[code&255])
	}
	if font.unicode && size == 2 {
		return string(rune(code))
	}
	return ""
}

func (font *pdfFont) width(code int) float64 {
	if width, ok := font.widths[code]; ok {
		return width * font.scale
	}
	return font.usual * font.scale
}

func value(raw []byte) int {
	sum := 0
	for _, c := range raw[:min(len(raw), 4)] {
		sum = sum<<8 | int(c)
	}
	return sum
}

func readCMap(data []byte) (map[int]string, []pdfSpace) {
	text, spaces, lexer := map[int]string{}, []pdfSpace{}, pdfLexer{data: data}
	take := func(count int, end pdfWord) ([]any, bool) {
		values := make([]any, 0, count)
		for len(values) < count {
			value, ok := lexer.next(0)
			if !ok || value == end {
				return values, false
			}
			values = append(values, value)
		}
		return values, true
	}
	for {
		word, ok := lexer.next(0)
		if !ok {
			return text, spaces
		}
		switch word {
		case pdfWord("begincodespacerange"):
			for {
				pair, ok := take(2, "endcodespacerange")
				if !ok {
					break
				}
				low, one := pair[0].([]byte)
				high, two := pair[1].([]byte)
				if one && two && len(low) > 0 {
					spaces = append(spaces, pdfSpace{len(low), value(low), value(high)})
				}
			}
		case pdfWord("beginbfchar"):
			for {
				pair, ok := take(2, "endbfchar")
				if !ok {
					break
				}
				from, one := pair[0].([]byte)
				to, two := pair[1].([]byte)
				if one && two {
					text[value(from)] = fromUTF16(to)
				}
			}
		case pdfWord("beginbfrange"):
			for {
				three, ok := take(3, "endbfrange")
				if !ok {
					break
				}
				low, one := three[0].([]byte)
				high, two := three[1].([]byte)
				if !one || !two {
					continue
				}
				from, last := value(low), min(value(high), value(low)+65535)
				switch to := three[2].(type) {
				case []byte:
					if len(to) < 2 {
						continue
					}
					for code := from; code <= last; code++ {
						moved := append([]byte{}, to...)
						end := value(to[len(to)-2:]) + code - from
						moved[len(moved)-2], moved[len(moved)-1] = byte(end>>8), byte(end)
						text[code] = fromUTF16(moved)
					}
				case []any:
					for n, one := range to {
						if raw, ok := one.([]byte); ok && from+n <= last {
							text[from+n] = fromUTF16(raw)
						}
					}
				}
			}
		}
	}
}
