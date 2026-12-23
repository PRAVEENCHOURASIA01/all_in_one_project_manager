package planner

import (
	"archive/zip"
	"bytes"
	"compress/zlib"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func zipped(t *testing.T, path string, files map[string]string) {
	t.Helper()
	out, err := os.Create(path)
	check(t, err)
	defer out.Close()
	pack := zip.NewWriter(out)
	for name, text := range files {
		file, err := pack.Create(name)
		check(t, err)
		file.Write([]byte(text))
	}
	check(t, pack.Close())
}

func pdfOf(pages ...string) []byte {
	var out bytes.Buffer
	out.WriteString("%PDF-1.5\n")
	kids := ""
	for n, page := range pages {
		var packed bytes.Buffer
		writer := zlib.NewWriter(&packed)
		writer.Write([]byte(page))
		writer.Close()
		fmt.Fprintf(&out, "%d 0 obj\n<</Type/Page/Parent 2 0 R/Contents %d 0 R>>\nendobj\n", 10+2*n, 11+2*n)
		fmt.Fprintf(&out, "%d 0 obj\n<</Filter/FlateDecode/Length %d>>\nstream\n%s\nendstream\nendobj\n", 11+2*n, packed.Len(), packed.String())
		kids += fmt.Sprintf("%d 0 R ", 10+2*n)
	}
	out.WriteString("1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n")
	fmt.Fprintf(&out, "2 0 obj\n<</Type/Pages/Count %d/Kids[%s]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>>>\nendobj\n", len(pages), kids)
	out.WriteString("3 0 obj\n<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding<</Differences[1/fi/ffl/eacute]>>>>\nendobj\n")
	out.WriteString("4 0 obj\n<</Type/Font/Subtype/Type0/BaseFont/Any/Encoding/Identity-H/DescendantFonts[<</DW 500>>]/ToUnicode 5 0 R>>\nendobj\n")
	cmap := "1 begincodespacerange <0000> <ffff> endcodespacerange 1 beginbfrange <0001> <001a> <0061> endbfrange 1 beginbfchar <0020> <0020> endbfchar"
	fmt.Fprintf(&out, "5 0 obj\n<</Length %d>>\nstream\n%s\nendstream\nendobj\ntrailer\n<</Root 1 0 R>>\n%%%%EOF", len(cmap), cmap)
	return out.Bytes()
}

func text(t *testing.T, path string) string {
	t.Helper()
	leaves, err := readInside(path)
	check(t, err)
	all := []string{}
	for _, one := range leaves {
		all = append(all, one.name+"|"+strings.TrimSpace(allGaps.ReplaceAllString(one.text, " ")))
	}
	return strings.Join(all, "\n")
}

func TestReadsInsideFiles(t *testing.T) {
	folder := t.TempDir()
	at := func(name string) string { return filepath.Join(folder, name) }
	zipped(t, at("a.docx"), map[string]string{"word/document.xml": `<w:document xmlns:w="w"><w:p><w:r><w:t>The pendulum </w:t></w:r><w:r><w:t>swings</w:t></w:r></w:p><w:del><w:r><w:t>gone</w:t></w:r></w:del><w:p><w:r><w:t>Period &amp; length</w:t></w:r></w:p></w:document>`})
	zipped(t, at("b.pptx"), map[string]string{
		"ppt/presentation.xml":            `<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>`,
		"ppt/_rels/presentation.xml.rels": `<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>`,
		"ppt/slides/slide1.xml":           `<p:sld xmlns:a="a" xmlns:p="p"><a:p><a:r><a:t>Second shown</a:t></a:r></a:p></p:sld>`,
		"ppt/slides/slide2.xml":           `<p:sld xmlns:a="a" xmlns:p="p"><a:p><a:r><a:t>First shown</a:t></a:r></a:p></p:sld>`,
	})
	zipped(t, at("c.xlsx"), map[string]string{
		"xl/workbook.xml":            `<workbook xmlns:r="r"><sheets><sheet name="Marks" sheetId="1" r:id="rId1"/></sheets></workbook>`,
		"xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
		"xl/sharedStrings.xml":       `<sst><si><t>Physics</t></si><si><r><t>Total </t></r><r><t>marks</t></r></si></sst>`,
		"xl/worksheets/sheet1.xml":   `<worksheet><sheetData><row><c t="s"><v>0</v></c><c><v>81</v></c></row><row><c t="s"><v>1</v></c><c t="inlineStr"><is><t>good</t></is></c></row></sheetData></worksheet>`,
	})
	check(t, os.WriteFile(at("d.rtf"), []byte(`{\rtf1\ansi{\fonttbl{\f0 Arial;}}\f0 Rent is 9\'80000 \u8211 ? due\par Second line}`), 0o600))
	check(t, os.WriteFile(at("e.html"), []byte(`<title>Lens</title><style>p{}</style><p>Light &amp; glass</p><p>bends</p>`), 0o600))
	check(t, os.WriteFile(at("f.pdf"), pdfOf(
		"BT /F1 12 Tf 72 700 Td (Re) Tj [(fr) -20 (action of) -400 (light)] TJ 0 -14 Td (in the \\001eld, wa\\002e, caf\\003) Tj ET",
		"BT /F2 12 Tf 72 700 Td <0008000900040004000500 0e> Tj /Span<</ActualText(word)>> BDC <0001 0001> Tj EMC ET"), 0o600))
	for name, want := range map[string]string{
		"a.docx": "|The pendulum swings Period & length",
		"b.pptx": "Slide 1|First shown\nSlide 2|Second shown",
		"c.xlsx": "Marks|Physics 81 Total marks good",
		"d.rtf":  "|Rent is 9€000 – due Second line",
		"e.html": "|Lens Light & glass bends",
		"f.pdf":  "Page 1|Refraction of light in the field, waffle, café\nPage 2|hiddenword",
	} {
		if got := text(t, at(name)); got != want {
			t.Errorf("%s: got %q, want %q", name, got, want)
		}
	}
	check(t, os.WriteFile(at("g.pdf"), []byte("%PDF-1.4 nothing here"), 0o600))
	if _, err := readInside(at("g.pdf")); err == nil {
		t.Error("a broken PDF was read")
	}
}

func TestLooksInsideLinkedFiles(t *testing.T) {
	s, _ := open(t)
	folder := t.TempDir()
	at := func(name string) string { return filepath.Join(folder, name) }
	check(t, os.WriteFile(at("Optics.pdf"), pdfOf("BT /F1 12 Tf 72 700 Td (Angles) Tj ET", "BT /F1 12 Tf 72 700 Td (The caf\\003 rule of refraction) Tj ET"), 0o600))
	check(t, os.WriteFile(at("Scan.pdf"), pdfOf("q Q"), 0o600))
	check(t, os.WriteFile(at("Old.txt"), []byte("refraction in the trash"), 0o600))
	check(t, s.PutNote(Note{ID: "a", Title: "Light", Updated: 1, Files: Describe([]string{at("Optics.pdf"), at("Scan.pdf")})},
		Note{ID: "b", Title: "Gone", Updated: 1, Gone: 5, Files: Describe([]string{at("Old.txt")})}))
	look := func(typed string) InsideFound {
		for range 200 {
			if found := s.LookInside(typed); found.Reading == 0 {
				return found
			}
			time.Sleep(10 * time.Millisecond)
		}
		t.Fatal("still reading")
		return InsideFound{}
	}
	found := look("CAFE refraction")
	if len(found.Found) != 1 || found.Found[0].Place != "Page 2" || found.Found[0].Line != "The café rule of refraction" || found.Found[0].Note != "a" {
		t.Errorf("found %+v", found.Found)
	}
	if len(found.Closed) != 1 || found.Closed[0] != "Scan.pdf" {
		t.Errorf("closed %v", found.Closed)
	}
	if len(look("trash").Found) != 0 || len(look("a").Found) != 0 {
		t.Error("found too much")
	}
	check(t, os.WriteFile(at("Optics.pdf"), pdfOf("BT /F1 12 Tf 72 700 Td (Now about mirrors and more) Tj ET"), 0o600))
	if len(look("mirrors").Found) != 1 || len(look("refraction").Found) != 0 {
		t.Error("the changed file was not read again")
	}
}
