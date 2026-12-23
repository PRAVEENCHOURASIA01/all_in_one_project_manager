import test from 'node:test';
import assert from 'node:assert/strict';
import { usable, read, monthDays, addMonths, nameDay, addDays, daysBetween, showLong, showSpan, showTime } from '../frontend/dates.js';

const wednesday = new Date(2026, 11, 23, 10, 0);
const cases = [
  ['Submit report Friday 5pm', 'Submit report', '2026-12-25', '17:00'],
  ['Call the bank', 'Call the bank', '2026-12-23', ''],
  ['call mum tomorrow', 'call mum', '2026-12-24', ''],
  ['Dentist tomorrow at 9:30am', 'Dentist', '2026-12-24', '09:30'],
  ['Physics lab on Monday at 2', 'Physics lab', '2026-12-28', '14:00'],
  ['Gym at 7', 'Gym', '2026-12-24', '07:00'],
  ['Lunch noon', 'Lunch', '2026-12-23', '12:00'],
  ['Team call 17:30', 'Team call', '2026-12-23', '17:30'],
  ['Train 08:15 fri', 'Train', '2026-12-25', '08:15'],
  ['Essay due next Friday', 'Essay', '2027-01-01', ''],
  ['Essay due next mon', 'Essay', '2026-12-28', ''],
  ['Pay rent in 3 days', 'Pay rent', '2026-12-26', ''],
  ['Renew pass in two weeks', 'Renew pass', '2027-01-06', ''],
  ['Exam 12 jan 9am', 'Exam', '2027-01-12', '09:00'],
  ['Exam January 12th at 9am', 'Exam', '2027-01-12', '09:00'],
  ['Trip 5 March 2027', 'Trip', '2027-03-05', ''],
  ['Trip 2027-03-05', 'Trip', '2027-03-05', ''],
  ['Fees by 5/1', 'Fees', '2027-01-05', ''],
  ['Fees 31/12/2026', 'Fees', '2026-12-31', ''],
  ['Rent on the 1st', 'Rent', '2027-01-01', ''],
  ['Plan trip next week', 'Plan trip', '2026-12-28', ''],
  ['Movie tonight', 'Movie', '2026-12-23', '20:00'],
  ['Tomorrow: buy milk', 'buy milk', '2026-12-24', ''],
  ['Meeting wed 4pm with Asha', 'Meeting with Asha', '2026-12-30', '16:00'],
  ['Study 5-6pm', 'Study', '2026-12-23', '17:00'],
  ['Class 10am to 11am friday', 'Class', '2026-12-25', '10:00'],
  ['Standup 9am', 'Standup', '2026-12-24', '09:00'],
  ['Buy sun cream', 'Buy sun cream', '2026-12-23', ''],
  ['Buy 1/2 kg rice', 'Buy 1/2 kg rice', '2026-12-23', ''],
  ['Read chapter 5', 'Read chapter 5', '2026-12-23', ''],
  ['March with the band', 'March with the band', '2026-12-23', ''],
  ['We sat with Ravi', 'We sat with Ravi', '2026-12-23', ''],
  ['Pay 500 to Amit', 'Pay 500 to Amit', '2026-12-23', ''],
  ['Meet at 5 Main Street', 'Meet at 5 Main Street', '2026-12-23', ''],
  ['Fix bug in version 2.10', 'Fix bug in version 2.10', '2026-12-23', ''],
  ['Pay on 31 Feb', 'Pay on 31 Feb', '2026-12-23', ''],
  ['Friday', 'Friday', '2026-12-23', ''],
  ['5pm', '5pm', '2026-12-23', ''],
  ['  lots   of   space  ', 'lots of space', '2026-12-23', ''],
];
for (const [typed, text, day, time] of cases) {
  test(typed, () => {
    const got = read(typed, { now: wednesday, dayFirst: true });
    assert.deepEqual([got.text, got.day, got.time], [text, day, time]);
  });
}

test('the marks cover the words that were understood', () => {
  const typed = 'Submit report Friday 5pm';
  assert.deepEqual(read(typed, { now: wednesday }).marks.map(([a, b]) => typed.slice(a, b)), ['Friday', '5pm']);
});
test('adding while looking at another day uses that day', () => {
  assert.equal(read('Dentist 9am', { now: wednesday, day: '2026-12-30' }).day, '2026-12-30');
  assert.equal(read('Dentist tomorrow', { now: wednesday, day: '2026-12-30' }).day, '2026-12-24');
});
test('month first where people write it that way', () => {
  assert.equal(read('Fees by 1/5', { now: wednesday, dayFirst: false }).day, '2027-01-05');
});
test('in 1 month from the 31st lands on a real day', () => {
  assert.equal(read('Pay in 1 month', { now: new Date(2027, 0, 31, 9) }).day, '2027-02-28');
});
test('calendar pages', () => {
  const days = monthDays('2026-12', 1);
  assert.equal(days.length, 42);
  assert.equal(days[0], '2026-11-30');
  assert.equal(new Set(days).size, 42);
  assert.equal(monthDays('2026-11', 0)[0], '2026-11-01');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
});
test('day names and counting', () => {
  assert.equal(nameDay('2026-12-24', '2026-12-23'), 'Tomorrow');
  assert.equal(nameDay('2026-12-22', '2026-12-23'), 'Yesterday');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-03-01', '2026-04-01'), 31);
});

test('a computer without a real language still gets dates', () => {
  for (const name of ['C', 'c', 'C.UTF-8', 'POSIX', '', undefined]) assert.doesNotThrow(() => new Intl.DateTimeFormat(usable(name)), String(name));
  assert.equal(usable('C'), 'en-GB');
  assert.equal(usable('hi-IN'), 'hi-IN');
});

const lengths = [
  ['Study physics 4pm for 2h', 'Study physics', '16:00', 120],
  ['Study physics for 1 h 30 min at 4pm', 'Study physics', '16:00', 90],
  ['Class 4-6pm', 'Class', '16:00', 120],
  ['Shift 9-5pm', 'Shift', '09:00', 480],
  ['Lunch 11:30am to 1pm', 'Lunch', '11:30', 90],
  ['Lab from 14:00 to 15:30', 'Lab', '14:00', 90],
  ['Party 10pm - 1am', 'Party', '22:00', 180],
  ['Gym 6pm 45 min', 'Gym', '18:00', 45],
  ['Read for half an hour', 'Read', '', 30],
  ['Walk for an hour tomorrow', 'Walk', '', 60],
  ['Essay for 1.5 hours', 'Essay', '', 90],
  ['Call Ravi in 2 hours', 'Call Ravi in 2 hours', '', 0],
  ['Drink water every 2 hours', 'Drink water every 2 hours', '', 0],
  ['Watch the 2 hour film', 'Watch the 2 hour film', '', 0],
  ['Buy 5-6 apples', 'Buy 5-6 apples', '', 0],
  ['Gift for 3 minute walk club', 'Gift walk club', '', 3],
  ['Read pages 10 to 20', 'Read pages 10 to 20', '', 0],
];
for (const [typed, text, time, length] of lengths) {
  test(`length: ${typed}`, () => {
    const got = read(typed, { now: wednesday, dayFirst: true });
    assert.deepEqual([got.text, got.time, got.length], [text, time, length]);
  });
}
test('a short day name before a range is a day', () => {
  const got = read('Class fri 4-6pm', { now: wednesday });
  assert.deepEqual([got.text, got.day, got.time, got.length], ['Class', '2026-12-25', '16:00', 120]);
});
test('lengths and spans in words', () => {
  assert.deepEqual([showLong(45), showLong(60), showLong(90), showLong(0)], ['45 min', '1 h', '1 h 30 min', '0 min']);
  assert.match(showSpan('16:00', 120), /4.*6/);
  assert.match(showSpan('23:30', 60), /11:30.*1 h/);
  assert.equal(showSpan('16:00', 0), showTime('16:00'));
});
