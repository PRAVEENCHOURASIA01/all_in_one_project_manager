import test from 'node:test';
import assert from 'node:assert/strict';
import { read, writeOut, words, change, isText } from '../frontend/marks.js';
import { erase, insert, insertBlocks, split, back, forward, turn, indent, shift, place, startsAs, pairAt, sizeOf } from '../frontend/edits.js';

const spot = text => { let found; const lines = text.split('\n'); lines.forEach((line, b) => { const at = line.indexOf('|'); if (at >= 0) found ??= { b, line: at }; }); return found; };
const run = (work, text, ...more) => {
  const raw = text.replaceAll('^', ''), blocks = read(raw), marks = [];
  text.split('\n').forEach((line, b) => { for (let i = 0, gone = 0; i < line.length; i++) if (line[i] === '^') { marks.push({ b, line: i - gone }); gone++; } });
  const lead = b => raw.split('\n')[b].length - (isText(blocks[b]) ? sizeOf(blocks[b]) : raw.split('\n')[b].length ? raw.split('\n')[b].length : 0);
  const [from, to = from] = marks.map(({ b, line }) => ({ b, at: isText(blocks[b]) ? Math.max(0, line - lead(b)) : line ? 1 : 0 }));
  const got = work(blocks, from, to, ...more);
  if (!got) return;
  if (Array.isArray(got)) return writeOut(got);
  return [writeOut(got.blocks), got.caret.b, got.caret.at];
};
const cutOut = (blocks, from, to) => erase(blocks, from, to);

test('deleting', () => {
  assert.deepEqual(run(cutOut, 'he^ll^o'), ['heo', 0, 2]);
  assert.deepEqual(run(cutOut, 'he^llo\nmid\nwo^rld'), ['herld', 0, 2]);
  assert.deepEqual(run(cutOut, '# He^ad\ntext^ here'), ['# He here', 0, 2]);
  assert.deepEqual(run(cutOut, '^one\n- tw^o'), ['- o', 0, 0]);
  assert.deepEqual(run(cutOut, 'a^b\n---^\nc'), ['a\nc', 0, 1]);
});
test('a new line', () => {
  assert.deepEqual(run(split, 'he^llo'), ['he\nllo', 1, 0]);
  assert.deepEqual(run(split, '- one^'), ['- one\n- ', 1, 0]);
  assert.deepEqual(run(split, '- [x] one^ two'), ['- [x] one\n- [ ] two', 1, 0]);
  assert.deepEqual(run(split, '- one\n- ^'), ['- one\n', 1, 0]);
  assert.deepEqual(run(split, '- one\n    - ^'), ['- one\n- ', 1, 0]);
  assert.deepEqual(run(split, '# Head^'), ['# Head\n', 1, 0]);
  assert.deepEqual(run(split, '# ^Head'), ['\n# Head', 1, 0]);
  assert.deepEqual(run(split, '1. a^\n2. b'), ['1. a\n2. \n3. b', 1, 0]);
  assert.deepEqual(run(split, '> q^'), ['> q\n> ', 1, 0]);
});
test('backspace at the start of a line', () => {
  assert.deepEqual(run(back, '- ^one'), ['one', 0, 0]);
  assert.deepEqual(run(back, '- a\n    - ^one'), ['- a\n- one', 1, 0]);
  assert.deepEqual(run(back, 'one\n^two'), ['onetwo', 0, 3]);
  assert.deepEqual(run(back, '- one\n^two'), ['- onetwo', 0, 3]);
  assert.deepEqual(run(back, '\n^two'), ['two', 0, 0]);
  assert.deepEqual(run(back, '---\n^two'), ['---\ntwo', 0, 1]);
  assert.deepEqual(run(back, '---\n^'), ['---', 0, 1]);
  assert.deepEqual(run(back, '^two'), ['two', 0, 0]);
  assert.equal(run(back, 'a^b'), undefined);
});
test('delete at the end of a line', () => {
  assert.deepEqual(run(forward, 'one^\n- two'), ['onetwo', 0, 3]);
  assert.deepEqual(run(forward, 'one^\n---'), ['one\n---', 1, 0]);
  assert.equal(run(forward, 'one^'), undefined);
});
test('pasting', () => {
  const paste = more => (blocks, at) => insertBlocks(blocks, at, read(more));
  assert.deepEqual(run(paste('**b**'), 'a^c'), ['a**b**c', 0, 2]);
  assert.deepEqual(run(paste('x\ny'), 'a^c'), ['ax\nyc', 1, 1]);
  assert.deepEqual(run(paste('- x\n- y'), '^'), ['- x\n- y', 1, 1]);
  assert.deepEqual(run(paste('- x\n- y'), 'a^'), ['a\n- x\n- y', 2, 1]);
  assert.deepEqual(run(paste('---'), 'a^'), ['a\n***\n', 2, 0]);
});
test('changing the kind of line', () => {
  const as = (type, more) => (blocks, from, to) => turn(blocks, { from, to }, type, more);
  assert.equal(run(as('bullet'), 'a^\nb\nc^\nd'), '- a\n- b\n- c\nd');
  assert.equal(run(as('bullet'), '- a^\n- b^'), 'a\nb');
  assert.equal(run(as('head', { level: 2 }), '# a^'), '## a');
  assert.equal(run(as('check'), '- a^\n    - b^'), '- [ ] a\n    - [ ] b');
});
test('moving in and out, up and down', () => {
  const dent = way => (blocks, from, to) => indent(blocks, { from, to }, way), slide = way => (blocks, from, to) => shift(blocks, { from, to }, way).blocks;
  assert.equal(run(dent(1), '- a\n- b^\n    - c'), '- a\n    - b\n        - c');
  assert.equal(run(dent(1), '- a^'), '- a');
  assert.equal(run(dent(-1), '- a\n    - b^\n        - c'), '- a\n- b\n    - c');
  assert.equal(run(slide(-1), '- a\n    - x\n- b^\n    - y'), '- b\n    - y\n- a\n    - x');
  assert.equal(run(slide(1), 'a^\nb\nc'), 'b\na\nc');
  assert.equal(writeOut(place(read('a\nb\nc'), 0, 3)), 'b\nc\na');
  assert.equal(writeOut(place(read('a\n- b\n    - c\nd'), 1, 0)), '- b\n    - c\na\nd');
});
test('signs typed at the start of a line', () => {
  const kind = (text, type = 'p') => startsAs(change(read('')[0], { type, inline: [words(text)] }), text.length)?.type;
  assert.deepEqual(['#', '##', '-', '*', '1.', '1)', '[]', '[ ]', '>', '- [ ]'].map(t => kind(t)), ['head', 'head', 'bullet', 'bullet', 'number', 'number', 'check', 'check', 'quote', 'check']);
  assert.deepEqual(['a', '-a', '1', '#a', '--'].map(t => kind(t)), [undefined, undefined, undefined, undefined, undefined]);
  assert.equal(kind('[ ]', 'bullet'), 'check');
  assert.equal(kind('-', 'bullet'), undefined);
});
test('signs typed around words', () => {
  const pair = text => { const got = pairAt([words(text)], text.length); return got && [got.start, got.bit ?? got.maths]; };
  assert.deepEqual(pair('a **b c**'), [2, 1]);
  assert.deepEqual(pair('a *b*'), [2, 2]);
  assert.deepEqual(pair('`x_y`'), [0, 32]);
  assert.deepEqual(pair('so $x^2$'), [3, 'x^2']);
  for (const text of ['a **b *', '**b*', '5 * 3 *', 'snake_case_', '$5$', 'cost $5 and $', '****', '**', 'a ** b **', '``']) assert.equal(pair(text), undefined, text);
});
test('typing into code keeps it plain', () => {
  const [code] = read('```\nab\n```');
  assert.equal(writeOut(insert([code], { b: 0, at: 1 }, [words('**', 1)]).blocks), '```\na**b\n```');
  assert.equal(writeOut(split([code], { b: 0, at: 2 }).blocks), '```\nab\n\n```');
  assert.equal(writeOut(split(split([code], { b: 0, at: 2 }).blocks, { b: 0, at: 3 }).blocks), '```\nab\n```\n');
});
