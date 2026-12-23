import test from 'node:test';
import assert from 'node:assert/strict';
import { cardsIn, setOf, answered, choices, GAPS } from '../frontend/cards.js';

const note = (text, more = {}) => ({ id: 'n', text, kind: '', pattern: false, ...more });
const pairs = text => cardsIn(note(text)).map(card => [card.name, card.says]);

test('a word, a dash and its meaning make a card', () => {
  assert.deepEqual(pairs('Osmosis - water moving through a thin skin\n- **Cell** – the smallest living part\n1. Force — a push or a pull\nATP :: energy'), [['Osmosis', 'water moving through a thin skin'], ['Cell', 'the smallest living part'], ['Force', 'a push or a pull'], ['ATP', 'energy']]);
});

test('other lines are left alone', () => {
  assert.deepEqual(pairs('# Unit 1 - Light\n- [ ] Learn - all\nwell-known word\n---\n- \n -5 - \n> a - b\n```\na - b\n```\n| a - b | c |\n|---|---|\n| d - e | f |'), []);
  assert.deepEqual(cardsIn(note('a - b', { kind: 'board' })), []);
});

test('the same word counts once, and maths stays maths', () => {
  const cards = cardsIn(note('Speed - $v = d/t$\nspeed - again'));
  assert.equal(cards.length, 1);
  assert.equal(cards[0].meaning[0].kind, 'maths');
});

test('cards wait until the note is practised once', () => {
  const one = note('A1 - first\nB1 - second\nC1 - third'), have = new Map();
  assert.deepEqual([setOf(one, id => have.get(id), '2026-12-23').due.length, setOf(one, id => have.get(id), '2026-12-23').started], [0, false]);
  const [first, second] = cardsIn(one);
  have.set(first.id, answered(first, undefined, true, false, '2026-12-23'));
  have.set(second.id, { ...answered(second, undefined, false, false, '2026-12-23'), off: true });
  const set = setOf(one, id => have.get(id), '2026-12-23');
  assert.deepEqual([set.due.map(card => card.name), set.off, set.all.length], [['C1'], 1, 2]);
  assert.deepEqual(setOf(one, id => have.get(id), '2026-12-24').due.map(card => card.name), ['A1', 'C1']);
});

test('right answers wait longer each time, a wrong one starts again', () => {
  const [card] = cardsIn(note('A1 - first'));
  let have, day = '2026-01-01';
  for (const gap of GAPS) { have = answered(card, have, true, false, '2026-01-01'); assert.equal((Date.parse(have.due) - Date.parse(day)) / 864e5, gap); }
  assert.deepEqual(answered(card, have, false, false, '2026-01-01'), { id: card.id, level: 0, due: '2026-01-02', right: 6, wrong: 1, off: false });
  assert.equal(answered(card, have, true, true, '2026-01-01').level, 0);
});

test('a quiz offers different answers and always the right one', () => {
  const cards = cardsIn(note('A1 - one\nB1 - two\nC1 - One\nD1 - three\nE1 - four\nF1 - five')), got = choices(cards[0], cards.slice(1, 4), cards.slice(4));
  assert.equal(got.length, 4);
  assert.ok(got.includes(cards[0]) && !got.includes(cards[2]));
});
