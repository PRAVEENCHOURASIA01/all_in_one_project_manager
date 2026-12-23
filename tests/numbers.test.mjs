import test from 'node:test';
import assert from 'node:assert/strict';
import { readNumber, showAmount, charts, summary, shift } from '../frontend/numbers.js';

const now = '2026-12-23';
for (const [typed, ...want] of [
  ['spent 450 food', 'Spent', 'money', 450, 'Food', now],
  ['Spent ₹1,250.50 on groceries', 'Spent', '₹', 1250.5, 'Groceries', now],
  ['spent rs 80 for tea yesterday', 'Spent', '₹', 80, 'Tea', '2026-12-22'],
  ['spent 2k rent', 'Spent', 'money', 2000, 'Rent', now],
  ['spent $12', 'Spent', '$', 12, '', now],
  ['spent food 450', 'Spent', 'money', 450, 'Food', now],
  ['paid 500 to Amit', 'Spent', 'money', 500, 'Amit', now],
  ['earned 2000 tuition', 'Earned', 'money', 2000, 'Tuition', now],
  ['studied 3h', 'Studied', 'min', 180, '', now],
  ['studied 3', 'Studied', 'min', 180, '', now],
  ['studied 3 maths', 'Studied', 'min', 180, 'Maths', now],
  ['studied 1h 30m physics', 'Studied', 'min', 90, 'Physics', now],
  ['studied 45 min', 'Studied', 'min', 45, '', now],
  ['slept 7.5 hours last night', 'Slept', 'min', 450, '', '2026-12-22'],
  ['worked out 40 minutes', 'Worked out', 'min', 40, '', now],
  ['spent 2 hours on homework', 'Time spent', 'min', 120, 'Homework', now],
  ['walked 5 km', 'Walked', 'km', 5, '', now],
  ['ran 800 m', 'Ran', 'km', .8, '', now],
  ['walked 8k steps', 'Walked', 'steps', 8000, '', now],
  ['drank 6 glasses of water', 'Drank', 'glasses', 6, 'Water', now],
  ['drank 500ml', 'Drank', 'litres', .5, '', now],
  ['did 20 pushups', 'Pushups', '', 20, '', now],
  ['weight 62.5 kg', 'Weight', 'kg', 62.5, '', now],
  ['spent 90 bus monday', 'Spent', 'money', 90, 'Bus', '2026-12-21'],
  ['spent 90 bus wednesday', 'Spent', 'money', 90, 'Bus', '2026-12-16'],
]) {
  test(typed, () => {
    const got = readNumber(typed, { now });
    assert.deepEqual([got?.name, got?.unit, got?.amount, got?.about, got?.day], want);
  });
}
for (const typed of ['Submit report Friday 5pm', 'Buy 2 eggs', 'Pay 500 to Amit', 'Read 10 pages', 'Run 5 km', 'Call the bank', 'spent', 'spent too much', 'did 2 loads of washing for my mother', 'walked the dog', 'Weight loss plan', 'marks for chapter 5', 'spent 450 tomorrow', 'Score 2 goals']) {
  test(`${typed} is not a number to count`, () => assert.equal(readNumber(typed, { now }), undefined));
}

test('on the charts tab any name works, and after that it works everywhere', () => {
  const water = readNumber('water 6 glasses', { now, eager: true });
  assert.deepEqual([water.name, water.unit, water.amount], ['Water', 'glasses', 6]);
  assert.deepEqual([readNumber('6 glasses water', { now, eager: true })].map(w => [w.name, w.unit, w.amount]), [['Water', 'glasses', 6]]);
  assert.equal(readNumber('water 4', { now }), undefined);
  assert.deepEqual([readNumber('water 4', { now, known: [water] })].map(w => [w.name, w.unit, w.amount]), [['Water', 'glasses', 4]]);
  for (const typed of ['Submit report Friday 5pm', 'Call mum', 'Meet Asha 25 dec', 'Water the 4 plants']) assert.equal(readNumber(typed, { now, eager: typed !== 'Water the 4 plants', known: [water] }), undefined, typed);
});

test('amounts read well', () => {
  for (const [amount, unit, words] of [[450, 'money', '450'], [1250.5, '₹', '₹1,250.5'], [200, 'min', '3 h 20 min'], [180, 'min', '3 h'], [45, 'min', '45 min'], [1, 'glasses', '1 glass'], [62.5, 'kg', '62.5 kg'], [5, 'km', '5 km']]) assert.equal(showAmount(amount, unit).replaceAll('\u00a0', ' '), words);
});

const entry = (typed, day, at) => ({ ...readNumber(typed, { now: day }), id: String(at), at });
test('a chart adds up its days and compares the same days of last week', () => {
  const [spent] = charts([entry('spent 100 food', '2026-12-21', 1), entry('spent ₹50 tea', '2026-12-21', 2), entry('spent 30 Food', now, 3), entry('spent 70 bus', '2026-12-15', 4), entry('spent 999 shoes', '2026-12-19', 5)]);
  const got = summary(spent, 'week', now, now);
  assert.equal(spent.unit, '₹');
  assert.equal(got.amount, 180);
  assert.equal(got.before, 70);
  assert.equal(got.values.length, 7);
  assert.equal(got.values.find(v => v.step === '2026-12-21').value, 150);
  assert.deepEqual(got.parts, [{ name: 'Food', amount: 130 }, { name: 'Tea', amount: 50 }]);
  assert.equal(summary(spent, 'year', now, now).values[11].value, 1249);
  assert.equal(summary(spent, 'month', now, now).values.length, 31);
});
test('a level shows the latest value, not a sum', () => {
  const [weight] = charts([entry('weight 63 kg', '2026-12-21', 1), entry('weight 62', now, 2)].map(e => ({ ...e, unit: 'kg' })));
  const got = summary(weight, 'week', now, now);
  assert.deepEqual([weight.level, got.amount, got.first.amount], [true, 62, 63]);
});
test('going back a month from the 31st', () => {
  assert.equal(shift('month', '2027-03-31', -1), '2027-02-28');
  assert.equal(shift('year', '2028-02-29', -1), '2027-02-28');
});
