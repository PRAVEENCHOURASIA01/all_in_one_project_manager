import test from 'node:test';
import assert from 'node:assert/strict';
import { understand, next, falls, say, afterDone, often } from '../frontend/repeat.js';
import { addDays } from '../frontend/dates.js';

const wednesday = new Date(2026, 11, 23, 10, 0);
for (const [typed, text, day, time, repeat] of [
  ['Gym every Monday 7am', 'Gym', '2026-12-28', '07:00', 'week 1 1'],
  ['Take vitamins every day', 'Take vitamins', '2026-12-23', '', 'day 1'],
  ['Take vitamins every day at 9am', 'Take vitamins', '2026-12-24', '09:00', 'day 1'],
  ['Run every morning', 'Run', '2026-12-24', '08:00', 'day 1'],
  ['Brush teeth every night', 'Brush teeth', '2026-12-23', '20:00', 'day 1'],
  ['Water the plants every 3 days', 'Water the plants', '2026-12-23', '', 'day 3'],
  ['Water the plants every other day', 'Water the plants', '2026-12-23', '', 'day 2'],
  ['Standup every weekday 9:30am', 'Standup', '2026-12-24', '09:30', 'week 1 1,2,3,4,5'],
  ['Physics class every mon, wed and fri 11am', 'Physics class', '2026-12-23', '11:00', 'week 1 1,3,5'],
  ['Football on Sundays 7am', 'Football', '2026-12-27', '07:00', 'week 1 0'],
  ['Clean the house every weekend', 'Clean the house', '2026-12-26', '', 'week 1 6'],
  ['Team call every other Friday 4pm', 'Team call', '2026-12-25', '16:00', 'week 2 5'],
  ['Call grandma every week', 'Call grandma', '2026-12-23', '', 'week 1 3'],
  ['Call grandma every week 9am', 'Call grandma', '2026-12-30', '09:00', 'week 1 3'],
  ['Review every 2 weeks on Monday', 'Review', '2026-12-28', '', 'week 2 1'],
  ['Pay rent every month on the 1st', 'Pay rent', '2027-01-01', '', 'month 1 1'],
  ['Pay rent on the 5th of every month', 'Pay rent', '2027-01-05', '', 'month 1 5'],
  ['Pay the bill every 28th', 'Pay the bill', '2026-12-28', '', 'month 1 28'],
  ['Pay fees monthly', 'Pay fees', '2026-12-23', '', 'month 1 23'],
  ['Count the till last day of every month', 'Count the till', '2026-12-31', '', 'month 1 31'],
  ['Mum birthday 5 March every year', 'Mum birthday', '2027-03-05', '', 'year 1 03-05'],
  ['Mum birthday every 5 March', 'Mum birthday', '2027-03-05', '', 'year 1 03-05'],
  ['Gym every day from Monday', 'Gym', '2026-12-28', '', 'day 1'],
  ['Submit report Friday 5pm', 'Submit report', '2026-12-25', '17:00', ''],
  ['Read the daily newspaper', 'Read the daily newspaper', '2026-12-23', '', ''],
  ['Buy everyday shoes', 'Buy everyday shoes', '2026-12-23', '', ''],
  ['every day', 'every day', '2026-12-23', '', ''],
]) {
  test(typed, () => {
    const got = understand(typed, { now: wednesday, dayFirst: true });
    assert.deepEqual([got.text, got.day, got.time, got.repeat], [text, day, time, repeat]);
  });
}

test('the marks cover the repeating words too', () => {
  const typed = 'Gym every Monday 7am';
  assert.deepEqual(understand(typed, { now: wednesday }).marks.map(([a, b]) => typed.slice(a, b)), ['every Monday', '7am']);
});

test('the next day of each kind', () => {
  assert.equal(next('month 1 31', '2026-01-31'), '2026-02-28');
  assert.equal(next('month 1 31', '2026-02-28'), '2026-03-31');
  assert.equal(next('month 3 15', '2026-12-15'), '2027-03-15');
  assert.equal(next('year 1 02-29', '2024-02-29'), '2025-02-28');
  assert.equal(next('year 1 02-29', '2027-02-28'), '2028-02-29');
  assert.equal(next('week 2 5', '2026-12-25'), '2027-01-08');
  assert.equal(next('week 1 1,3,5', '2026-12-25'), '2026-12-28');
  assert.equal(next('week 1 0', '2026-12-27'), '2027-01-03');
  assert.equal(next('day 1', '2026-12-31'), '2027-01-01');
});

test('next and falls always agree', () => {
  for (const rule of ['day 1', 'day 3', 'week 1 1', 'week 2 1,4', 'week 3 0,6', 'month 1 31', 'month 2 5', 'year 1 02-29', 'year 2 07-04']) {
    const from = next(rule, '2024-01-01');
    let day = from;
    const jumps = [], steps = [];
    while (day < addDays(from, 1500)) jumps.push(day = next(rule, from, day));
    for (let n = 1; steps.length < jumps.length; n++) if (falls(rule, from, addDays(from, n))) steps.push(addDays(from, n));
    assert.deepEqual(jumps, steps, rule);
  }
});

test('after it is done late, it counts on from there', () => {
  assert.equal(afterDone('day 3', '2026-12-20', '2026-12-23'), '2026-12-26');
  assert.equal(afterDone('week 1 1', '2026-12-21', '2026-12-23'), '2026-12-28');
  assert.equal(afterDone('day 1', '2026-12-24', '2026-12-23'), '2026-12-25');
});

test('it says it in plain words', () => {
  for (const [rule, words] of [['day 1', 'Every day'], ['day 3', 'Every 3 days'], ['week 1 1,2,3,4,5', 'Every weekday'], ['week 1 1', 'Every Monday'], ['week 2 5', 'Every 2 weeks on Friday'], ['month 1 1', 'Every month on the 1st'], ['month 1 12', 'Every month on the 12th'], ['month 1 31', 'Every month on the last day']]) assert.equal(say(rule), words);
  assert.ok(often('day 1') && !often('week 1 1'));
});
