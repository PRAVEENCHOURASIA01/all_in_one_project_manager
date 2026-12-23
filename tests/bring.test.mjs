import test from 'node:test';
import assert from 'node:assert/strict';
import { turnIn, readCsv } from '../frontend/bring.js';

const id = n => String(n).repeat(32), page = (path, text, changed = 5) => ({ path, text, changed });
const notion = {
  name: 'Export', skipped: 0,
  pages: [
    page(`Export-1/Biology ${id(1)}.md`, `# Biology\n\nSee [Cells](Biology%20${id(1)}/Cells%20${id(2)}.md) and [the marks](Biology%20${id(1)}/Marks%20${id(3)}.csv).\n\n<aside>\n💡 Exam on Friday\n\n</aside>\n\n![Untitled](Biology%20${id(1)}/Untitled.png)\n[paper.pdf](Biology%20${id(1)}/paper.pdf)\n\`[Cells](x.md)\``),
    page(`Export-1/Biology ${id(1)}/Cells ${id(2)}.md`, `# Cells\n\nStatus: Done\n\n- [x] Read\n[Biology](../Biology%20${id(1)}.md)\n[web](https://www.notion.so/me/Biology-${id(1)}?pvs=4)`),
    page(`Export-1/Biology ${id(1)}/Marks ${id(3)}.csv`, 'Name,Marks\nUnit 1,40'),
    page(`Export-1/Biology ${id(1)}/Marks ${id(3)}_all.csv`, 'Name,Marks,Topic\nUnit 1,40,"Cells (Cells%20' + id(2) + '.md)"\n"Unit, 2",38,'),
    page(`Export-1/Biology ${id(1)}/Marks ${id(3)}/Unit 1 ${id(4)}.md`, '# Unit 1\n\nMarks: 40'),
    page(`Export-1/Shopping ${id(5)}.md`, '# Shopping\n\nMilk'),
  ],
  pictures: { [`Export-1/Biology ${id(1)}/Untitled.png`]: 'Pictures/Untitled.png' },
  files: { [`Export-1/Biology ${id(1)}/paper.pdf`]: { path: '/n/Files/paper.pdf', name: 'paper.pdf' } },
};

test('a Notion export keeps its pages, links, pictures and files', () => {
  const { notes, books } = turnIn(notion, { kind: 'notion', have: ['Shopping'] }), by = Object.fromEntries(notes.map(note => [note.title, note]));
  assert.deepEqual(Object.keys(by), ['Biology', 'Cells', 'Marks', 'Unit 1', 'Shopping 2']);
  assert.deepEqual(books, ['Biology', 'From Notion']);
  assert.equal(by.Biology.text, 'See [[Cells]] and [[Marks|the marks]].\n\n> 💡 Exam on Friday\n\n![Untitled](Pictures/Untitled.png)\npaper.pdf\n`[Cells](x.md)`');
  assert.deepEqual(by.Biology.files, [{ path: '/n/Files/paper.pdf', name: 'paper.pdf' }]);
  assert.equal(by.Cells.text, 'Status: Done\n\n- [x] Read\n[[Biology]]\n[[Biology|web]]');
  assert.equal(by.Marks.text, '| Name | Marks | Topic |\n| --- | --- | --- |\n| [[Unit 1]] | 40 | [[Cells]] |\n| Unit, 2 | 38 |   |');
  assert.deepEqual([by.Biology.book, by.Cells.book, by.Marks.book, by['Shopping 2'].book], ['Biology', 'Biology', 'Biology', 'From Notion']);
});

test('an Obsidian folder keeps names, days, templates and pictures', () => {
  const { notes, books } = turnIn({ name: 'Vault', pages: [
    page('School/Light.md', '---\ntags: [a]\ntitle: "Light: waves"\n---\nSee [[School/Lenses#Focus|this]] and [[Missing]] ![[pic.png|300]] ![[Lenses]]'), page('School/Lenses.md', '# Lenses\ntext ^abc'),
    page('Journal/2026-01-02.md', 'Hello'), page('Journal/2026-01-03.md', 'Again'), page('Templates/Class.md', '# {{title}}'), page('Loose.md', 'x'),
  ], pictures: { 'Images/pic.png': 'Pictures/pic.png' }, files: {} }, { kind: 'folder', days: ['2026-01-03'] });
  assert.deepEqual(notes.map(note => [note.title, note.day, note.book, note.pattern, note.head]), [['Light: waves', '', 'School', false, 'tags: [a]\n'], ['Lenses', '', 'School', false, ''], ['', '2026-01-02', '', false, ''], ['2026-01-03', '', 'Journal', false, ''], ['Class', '', '', true, ''], ['Loose', '', '', false, '']]);
  assert.equal(notes[0].text, 'See [[Lenses#Focus|this]] and [[Missing]] ![|300](Pictures/pic.png) [[Lenses]]');
  assert.equal(notes[1].text, 'text ^abc');
  assert.deepEqual(books, ['School', 'Journal']);
});

test('tables with quotes, semicolons and many rows', () => {
  assert.deepEqual(readCsv('a,b\r\n"x ""y""","1\n2"\n\n'), [['a', 'b'], ['x "y"', '1\n2']]);
  assert.deepEqual(readCsv('a;b\n1,5;2'), [['a', 'b'], ['1,5', '2']]);
  const { notes: [note] } = turnIn({ name: '', pages: [page('Big.csv', `n\n${Array.from({ length: 1250 }, (_, n) => n).join('\n')}`)] });
  assert.match(note.text, /^The first 200 of 1,250 rows are here\.\n\| n \|/);
  assert.equal(note.text.split('\n').length, 203);
});

test('plain files stay as they are', () => {
  const { notes, books } = turnIn({ name: 'a', pages: [page('Plan.txt', 'One\nTwo'), page('Wall.canvas', '{"nodes":[]}')] });
  assert.deepEqual(notes.map(note => [note.title, note.text, note.kind, note.book]), [['Plan', 'One\nTwo', '', ''], ['Wall', '{"nodes":[]}', 'board', '']]);
  assert.deepEqual(books, []);
});
