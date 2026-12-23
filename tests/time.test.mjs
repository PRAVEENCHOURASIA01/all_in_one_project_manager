import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, plan, spent, left, pause, resume, endOf, digits, clampStart, toTime, running, NOTHING } from '../frontend/time.js';

const block = (text, time, length = 0, done = '') => ({ text, time, length, done });
const seen = items => layout(items).map(b => [b.item.text, b.from, b.to, b.column, b.columns]);

test('things at the same time stand side by side, the rest use the whole width', () => {
  assert.deepEqual(seen([block('Gym', '18:00', 60), block('Class', '09:00', 120), block('Call', '10:00', 30), block('Tea', '10:15'), block('Untimed', '')]), [
    ['Class', 540, 660, 0, 3], ['Call', 600, 630, 1, 3], ['Tea', 615, 645, 2, 3], ['Gym', 1080, 1140, 0, 1],
  ]);
  assert.deepEqual(seen([block('A', '09:00', 60), block('B', '09:30', 60), block('C', '10:00', 60)]).map(b => [b[0], b[3], b[4]]), [['A', 0, 2], ['B', 1, 2], ['C', 0, 2]]);
  assert.deepEqual(seen([block('Late', '23:30', 120)]), [['Late', 1410, 1440, 0, 1]]);
  assert.deepEqual(layout([]), []);
});

test('the plan adds up what is left and counts clashes', () => {
  assert.deepEqual(plan([block('A', '09:00', 120), block('B', '10:00', 60), block('C', '11:00', 30), block('D', '', 45), block('E', '09:00', 60, '2026-12-23'), block('F', '09:30')]), { minutes: 255, clashes: 1 });
});

test('times snap to a quarter of an hour and stay inside the day', () => {
  assert.deepEqual([clampStart(-20), clampStart(607), clampStart(609), clampStart(5000)].map(toTime), ['00:00', '10:00', '10:15', '23:45']);
});

test('the timer keeps its time over a pause and never counts more than its goal', () => {
  const minute = 60000, start = { ...NOTHING, item: 'a', goal: 25, since: 1000 };
  assert.equal(running(NOTHING), false);
  assert.equal(spent(start, 1000 + 10 * minute), 10 * minute);
  const paused = pause(start, 1000 + 10 * minute);
  assert.equal(spent(paused, 1000 + 500 * minute), 10 * minute);
  const again = resume(paused, 1000 + 500 * minute);
  assert.equal(left(again, 1000 + 505 * minute), 10 * minute);
  assert.equal(endOf(again), 1000 + 515 * minute);
  assert.equal(spent(again, 1000 + 900 * minute), 25 * minute);
  assert.deepEqual([digits(25 * minute), digits(61000), digits(0), digits(90 * minute), digits(500)], ['25:00', '1:01', '0:00', '1:30:00', '0:01']);
});
