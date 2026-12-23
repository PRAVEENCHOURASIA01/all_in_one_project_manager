import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linksIn, web, unwritten, lineWith, rename } from '../frontend/links.js';

const note = (id, title, text, more) => ({ id, title, text, ...more });
const nameOf = n => n.title;
const wall = (...nodes) => note('w', 'Wall', JSON.stringify({ nodes: nodes.map((node, n) => ({ id: `n${n}`, x: 0, y: 0, width: 10, height: 10, ...node })) }), { kind: 'board' });

test('links are found, but not inside code', () => {
  assert.deepEqual(linksIn(note('1', 'A', 'See [[Lab]] and [[ lab ]], [[Plan#Week 1|the plan]].\n```\n[[Not me]]\n```\n`[[Nor me]]` [[Last]]')), ['lab', 'plan', 'last']);
  assert.deepEqual(linksIn(note('1', 'A', '```\n[[open]]')), []);
  assert.deepEqual(linksIn(note('1', 'A', 'No links')), []);
  assert.deepEqual(linksIn(wall({ type: 'file', file: 'Physics/Lab.md' }, { type: 'text', text: '[[x]]' }, { type: 'file', file: 'a.png' }, { type: 'file', file: 'Old name.md', note: '7' })), ['lab', 'id:7']);
});

test('a note on a whiteboard stays linked when its name changes', () => {
  const notes = [note('7', 'New name', ''), wall({ type: 'file', file: 'Old name.md', note: '7' }, { type: 'file', file: 'Gone.md', note: '8' })], { into, out } = web(notes, nameOf);
  assert.deepEqual([into.get('7'), [...out.get('w')]], [['w'], ['7']]);
  assert.equal(lineWith(notes[1], ['New name']), 'On this whiteboard');
});

test('every note knows who links to it', () => {
  const notes = [note('1', 'Lab', 'to [[plan]] [[Lab]]'), note('2', 'Plan', 'to [[Lab]] [[Nothing]]'), note('3', '', '[[2026-12-23]] [[lab]]'), note('4', '', '', { day: '2026-12-23' })];
  const { into, out, byName } = web(notes, nameOf);
  assert.deepEqual(into.get('1'), ['2', '3']);
  assert.deepEqual(into.get('2'), ['1']);
  assert.deepEqual(into.get('4'), ['3']);
  assert.deepEqual([...out.get('3')], ['4', '1']);
  assert.equal(lineWith(notes[1], ['LAB']), 'to [[Lab]] [[Nothing]]');
  assert.deepEqual([...unwritten(notes, byName)], [['nothing', { name: 'Nothing', from: new Set(['2']) }]]);
});

test('a new name is carried into the links', () => {
  const notes = [note('1', 'Lab', ''), note('2', 'Plan', 'a [[lab]] b [[Lab#Results|here]] [[Lab two]]'), note('3', 'X', 'none')];
  assert.deepEqual(rename(notes, 'Lab', 'Physics [lab] | 1'), [{ id: '2', text: 'a [[Physics lab 1]] b [[Physics lab 1#Results|here]] [[Lab two]]' }]);
  assert.deepEqual(rename(notes, 'Lab', 'LAB'), []);
  assert.deepEqual(rename(notes, 'Lab', '  '), []);
});
