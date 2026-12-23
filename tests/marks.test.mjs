import test from 'node:test';
import assert from 'node:assert/strict';
import { read, writeOut, readInline, writeInline, words, change, plain, dress, cut, lengthOf, sew, gist, readable, count, noteLink, maths, BOLD, ITALIC, UNDER, STRIKE, MARK, CODE } from '../frontend/marks.js';

const bare = text => read(text).map(({ id, raw, depth, ...part }) => ({ ...part, ...depth && { depth } }));
const redo = text => writeOut(read(text).map(part => change(part, {})));
const look = source => readInline(source).map(p => p.kind ? `${p.kind}:${p.to ?? p.tex ?? p.src}` : `${p.text}${p.style ? `/${p.style}` : ''}${p.href ? `>${p.href}` : ''}`);

test('words with a look are understood', () => {
  assert.deepEqual(look('a **b** c'), ['a ', `b/${BOLD}`, ' c']);
  assert.deepEqual(look('*i* _i_ ~~s~~ ==m== `c` <u>u</u>'), [`i/${ITALIC}`, ' ', `i/${ITALIC}`, ' ', `s/${STRIKE}`, ' ', `m/${MARK}`, ' ', `c/${CODE}`, ' ', `u/${UNDER}`]);
  assert.deepEqual(look('***both*** **b *bi* b** *i **bi** i*'), [`both/3`, ' ', 'b /1', 'bi/3', ' b/1', ' ', 'i /2', 'bi/3', ' i/2']);
  assert.deepEqual(look('***a** b*'), ['a/3', ' b/2']);
  assert.deepEqual(look('***a* b**'), ['a/3', ' b/1']);
  assert.deepEqual(look('**a***b*'), ['a/1', 'b/2']);
});
test('ordinary signs stay ordinary', () => {
  for (const text of ['5 * 3 * 2', 'snake_case_name and other_name_here', 'a == b == c', '2 ** 3 ** 4', 'costs $5 and $6', '$5-$6', 'US$5', '$HOME and $PATH', 'a ~~ b', '[ ] not a link', 'array[0](x', '**unclosed', 'x_y', '3 < 4 > 2', '[[]]']) assert.deepEqual(look(text), [text], text);
  assert.deepEqual(look('\\*not\\* \\[x\\]'), ['*not* [x]']);
});
test('links, notes and maths', () => {
  assert.deepEqual(look('see [the **site**](https://a.b/c_(d)) now'), ['see ', 'the >https://a.b/c_(d)', 'site/1>https://a.b/c_(d)', ' now']);
  assert.deepEqual(look('go https://a.example/x?y=1_2, ok'), ['go ', 'https://a.example/x?y=1_2>https://a.example/x?y=1_2', ', ok']);
  assert.deepEqual(readInline('[[Waves#Speed|how fast]] and [[Light]]'), [noteLink('Waves', 'how fast', 'Speed'), words(' and '), noteLink('Light')]);
  assert.deepEqual(look('so $E=mc^2$ and $\\frac{a}{b}$.'), ['so ', 'maths:E=mc^2', ' and ', 'maths:\\frac{a}{b}', '.']);
  assert.deepEqual(look('**bold [[Waves]] bold**'), ['bold /1', 'note:Waves', ' bold/1']);
  assert.deepEqual(look('look ![a cat](Pictures/my%20cat.png) here'), ['look ', 'picture:Pictures/my cat.png', ' here']);
});
test('what is written is read back the same', () => {
  const pieces = [words('plain '), words('bold', BOLD), words(' both ', BOLD | ITALIC), words('mark', MARK | UNDER), words(' * _ ` $ [x](y) == '), words('co`de', CODE), noteLink('A', 'b'), words(' '), maths('x_1'), words('link', BOLD, 'https://a.b'), words(' end'), words('gone', STRIKE | BOLD), words('\\'), words('snake_case_x')];
  let seed = 7;
  const random = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 4000; i++) {
    const inline = sew(Array.from({ length: 1 + random(6) }, () => pieces[random(pieces.length)])), out = writeInline(inline);
    assert.equal(plain(readInline(out)), plain(inline), out);
    assert.equal(writeInline(readInline(out)), out, out);
  }
});
test('styles survive being written', () => {
  for (const inline of [[words('a', BOLD), words('b', ITALIC)], [words('a', ITALIC), words('b', BOLD)], [words('a', BOLD | ITALIC), words('b', ITALIC)], [words('a', BOLD | ITALIC), words('b', BOLD)], [words('a', BOLD), words('b', BOLD | ITALIC), words('c', ITALIC)], [words('in'), words('side', BOLD), words('word')], [words('*'), words('a', BOLD)], [words('a', MARK), words('b', MARK | BOLD), words('c', STRIKE)]]) {
    assert.deepEqual(readInline(writeInline(inline)), inline, writeInline(inline));
  }
  assert.equal(writeInline([words('hello ', BOLD), words('you')]), '**hello** you');
});

const note = `# Waves

A wave **moves** energy.
Second line, same paragraph?
  - Charger
  - Water
    - bottle
      more about it
1. one
2. two

5) five
- [ ] open
- [x] done
> said *someone*
---
\`\`\`js
const a = 1;

  b()
\`\`\`
$$
x = \\frac{1}{2}
$$
$$ y $$
| Name | Marks |
|:-----|------:|
| Asha \\| K | 91 |
| \`a|b\` |
<!-- table total=,average chart=1 -->

![A cat|320](Pictures/my%20cat.png)
![[old photo.png]]
Text with a | pipe
<!-- hidden -->
#tag not a heading`;

test('every kind of line is understood', () => {
  const parts = bare(note);
  assert.deepEqual(parts.map(p => p.type), ['head', 'p', 'p', 'p', 'bullet', 'bullet', 'bullet', 'p', 'number', 'number', 'p', 'number', 'check', 'check', 'quote', 'line', 'code', 'maths', 'maths', 'table', 'picture', 'picture', 'p', 'p', 'p']);
  assert.deepEqual(parts.map(p => p.depth ?? 0).slice(4, 8), [0, 0, 1, 2]);
  assert.equal(plain(parts[16].inline), 'const a = 1;\n\n  b()');
  const table = parts[19];
  assert.deepEqual(table.aligns, ['left', 'right']);
  assert.deepEqual(table.totals, ['', 'average']);
  assert.equal(table.chart, 1);
  assert.deepEqual(table.rows.map(r => r.map(plain)), [['Asha | K', '91'], ['a|b', '']]);
  assert.deepEqual([parts[20].src, parts[20].alt, parts[20].width], ['Pictures/my cat.png', 'A cat', 320]);
});
test('a note nobody edited is not changed at all', () => {
  for (const text of [note, '', '\n', 'a\n\n\nb\n', '* star\n+ plus\n• dot', '1. a\n1. b\n1. c'.replaceAll('1. b', '2. b').replace('1. c', '3. c'), 'x\r\ny'.replace('\r', ''), 'words\n---\nmore']) assert.equal(writeOut(read(text)), text);
});
test('a note where every line was edited means the same', () => {
  const again = redo(note);
  assert.deepEqual(bare(again).map(({ from, ...p }) => p), bare(note).map(({ from, ...p }) => p));
  assert.equal(redo(again), again);
});
test('text that looks like something else is kept as text', () => {
  for (const text of ['# not a heading', '- not a list', '1. not a number', '> no quote', '---', '```', '$$', '| a | b |', '* x', '[ ] x', '  spaced', '![a](b.png)', '12) x', '+ x', '***']) {
    const out = writeOut([change(read('x')[0], { inline: [words(text)] })]), [first, ...more] = read(out);
    assert.equal(first.type, 'p', out);
    assert.equal(more.length, 0);
    assert.equal(plain(first.inline), text, out);
  }
});
test('numbers count themselves', () => {
  const parts = read('1. a\n2. b\n3. c');
  parts.splice(1, 1);
  assert.equal(writeOut(parts), '1. a\n2. c');
  assert.deepEqual([...count(read('1. a\n    - x\n    1. y\n    2. z\n2. b\n\n7. c')).values()], [1, 1, 2, 2, 7]);
});
test('a line never turns the words above it into a heading', () => {
  const [a, b] = read('a\n\n---');
  assert.equal(writeOut([a, change(read('---')[0], {})]), 'a\n***');
  assert.equal(writeOut([a, b, change(read('---')[0], {})]), 'a\n\n---');
});
test('cutting and joining', () => {
  const line = readInline('ab**cd**[[N]]ef');
  assert.equal(lengthOf(line), 7);
  assert.deepEqual(sew(cut(line, 0, 3), cut(line, 3)), line);
  assert.equal(writeInline(dress(line, 1, 7, p => ({ style: p.style | ITALIC }))), 'a*b**cd**[[N]]ef*');
});
test('the first words of a note', () => {
  assert.equal(gist('\n# **Big** news\nmore'), 'Big news');
  assert.equal(gist('- [ ] buy [[Milk|milk]]'), 'buy milk');
  assert.equal(readable('| a | b |\n|---|---|\n| 1 | 2 |\n\n# T'), 'a, b\n1, 2\nT');
});
