import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const calls = [];
globalThis.fake = { calls, fail: false };
registerHooks({
  resolve: (name, context, next) => name === './backend.js' ? { url: 'data:text/javascript,' + encodeURIComponent(`
    const say = (...call) => { fake.calls.push(call); return fake.fail ? Promise.reject(new Error('The disk is full.')) : Promise.resolve(); };
    export const load = async () => ({ items: [], notes: [], settings: { theme: 'auto', name: '', tabs: [] }, system: 'darwin', message: '', autostart: false });
    export const put = (...v) => say('put', ...v), remove = (...v) => say('remove', ...v), on = () => {};`), shortCircuit: true } : next(name, context),
});
const p = await import('../frontend/planner.js');
const { today, addDays } = await import('../frontend/dates.js');
await p.start();
const now = today();
const clear = () => p.allItems().forEach(i => p.removeItem(i.id));
const names = list => list.map(i => i.text);
const add = (text, away = 0, time = '') => p.addItem({ text, day: addDays(now, away), time });

test('today has timed things first, then the rest, with old ones carried over', () => {
  clear();
  add('Read'); add('Dinner', 0, '19:00'); add('Old', -2); add('Lab', 0, '09:00'); add('Later', 1);
  assert.deepEqual(names(p.toDo(now)), ['Lab', 'Dinner', 'Read', 'Old']);
  assert.deepEqual(names(p.toDo(addDays(now, 1))), ['Later']);
  assert.equal(p.daysLate(p.allItems().find(i => i.text === 'Old')), 2);
});

test('a finished task waits for its tick, then moves to done', () => {
  clear();
  const i = add('Read', -1);
  p.finish(i.id);
  assert.deepEqual([names(p.toDo(now)), names(p.finished(now))], [['Read'], []]);
  p.settle(i.id);
  assert.deepEqual([names(p.toDo(now)), names(p.finished(now))], [[], ['Read']]);
  p.unfinish(i.id);
  assert.deepEqual(names(p.toDo(now)), ['Read']);
});

test('moving a task keeps the others in order', () => {
  clear();
  const [a, b, c] = ['A', 'B', 'C'].map(t => add(t));
  p.place(c.id, null, p.item(a.id));
  assert.deepEqual(names(p.toDo(now)), ['C', 'A', 'B']);
  p.place(c.id, p.item(a.id), p.item(b.id));
  assert.deepEqual(names(p.toDo(now)), ['A', 'C', 'B']);
  p.place(a.id, p.item(b.id), null);
  assert.deepEqual(names(p.toDo(now)), ['C', 'B', 'A']);
});

test('the top bar shows what matters now', () => {
  clear();
  const at = (h, m) => new Date(2026, 0, 1, h, m);
  assert.equal(p.current(at(9, 0)), undefined);
  add('Dinner', 0, '19:00');
  assert.equal(p.current(at(9, 0)).text, 'Dinner');
  add('Read');
  assert.equal(p.current(at(9, 0)).text, 'Read');
  assert.equal(p.current(at(18, 35)).text, 'Dinner');
  assert.equal(p.current(at(20, 0)).text, 'Dinner');
  assert.equal(p.current(at(18, 25)).text, 'Read');
  assert.equal(p.current(at(20, 5)).text, 'Read');
  add('Call', 0, '19:10');
  assert.equal(p.current(at(18, 45)).text, 'Dinner');
  assert.equal(p.current(at(19, 5)).text, 'Call');
  add('Old class', -1, '08:00');
  assert.equal(p.current(at(9, 0)).text, 'Read');
});

test('coming up skips empty days and today', () => {
  clear();
  add('Now'); add('Fees', 2); add('Far', 9);
  assert.deepEqual(p.comingUp().map(g => [g.day, names(g.list)]), [[addDays(now, 2), ['Fees']]]);
});

test('a failed save puts the old text back and says why', async () => {
  clear();
  const i = add('Keep me');
  let said = '';
  p.onProblem(text => { said = text; });
  fake.fail = true;
  p.editItem(i.id, { text: 'Lost' });
  await new Promise(done => setTimeout(done));
  assert.deepEqual([p.item(i.id).text, said], ['Keep me', 'The disk is full.']);
  p.removeItem(i.id);
  await new Promise(done => setTimeout(done));
  assert.equal(p.item(i.id).text, 'Keep me');
  fake.fail = false;
});
