import test from 'node:test';
import assert from 'node:assert/strict';
import { read, plain } from '../frontend/marks.js';
import { amountIn, total, sorted, hasNumbers } from '../frontend/sums.js';

const [marks] = read('| Subject | Marks | Date |\n|---|---|---|\n| Physics | 91 | 2026-01-02 |\n| Maths | 78.5 | 2026-01-01 |\n| art |  | |\n| Bio | ₹1,200 | |');
test('numbers in a table are found', () => {
  assert.deepEqual(['91', '78.5', '₹1,200', 'Rs 40', '$5.50', '-3', '45/50', '88%', '2k', 'abc', '', '2026-01-02', '12/05/2026', '.5', 'Unit 1', '2nd', '12:30', '3 hours', '1.2.3'].map(amountIn), [91, 78.5, 1200, 40, 5.5, -3, 45, 88, 2000, undefined, undefined, undefined, undefined, .5, undefined, undefined, undefined, 3, undefined]);
  assert.equal(hasNumbers(marks, 1), true);
  assert.equal(hasNumbers(marks, 0), false);
});
test('totals', () => {
  assert.deepEqual(['sum', 'average', 'count', 'most', 'least'].map(way => total(marks, 1, way)), [1369.5, 456.5, 3, 1200, 78.5]);
  assert.equal(total(marks, 0, 'sum'), undefined);
});
test('sorting keeps empty cells last', () => {
  assert.deepEqual(sorted(marks.rows, 1, 1).map(row => plain(row[0])), ['Maths', 'Physics', 'Bio', 'art']);
  assert.deepEqual(sorted(marks.rows, 1, -1).map(row => plain(row[0])), ['Bio', 'Physics', 'Maths', 'art']);
  assert.deepEqual(sorted(marks.rows, 0, 1).map(row => plain(row[0])), ['art', 'Bio', 'Maths', 'Physics']);
});
