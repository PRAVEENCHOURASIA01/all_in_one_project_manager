import test from 'node:test';
import assert from 'node:assert/strict';
import { field } from '../frontend/forces.js';

const nodes = (count, size = 10) => Array.from({ length: count }, (_, n) => ({ id: `n${n}`, size }));
const far = (map, a, b) => Math.hypot(map.x[a] - map.x[b], map.y[a] - map.y[b]);

test('linked notes end up close, others stay apart', () => {
  const map = field(nodes(9), [[0, 1], [0, 2], [3, 4], [4, 5]]);
  map.rest();
  assert.ok(far(map, 0, 1) < 190 && far(map, 3, 4) < 190, `${far(map, 0, 1)} ${far(map, 3, 4)}`);
  assert.ok(far(map, 0, 1) < far(map, 1, 4) && far(map, 0, 2) < far(map, 2, 5));
  for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) assert.ok(far(map, a, b) > 34, `${a} ${b} ${far(map, a, b)}`);
});

test('it looks the same every time and stays where it was', () => {
  const links = [[0, 1], [1, 2], [2, 0], [3, 0]], one = field(nodes(6), links), two = field(nodes(6), links);
  one.rest();
  two.rest();
  assert.deepEqual([...one.x], [...two.x]);
  const again = field(nodes(6), links, one.places());
  assert.ok(again.heat < .1);
  again.rest();
  for (let n = 0; n < 6; n++) assert.ok(Math.hypot(again.x[n] - one.x[n], again.y[n] - one.y[n]) < 40);
});

test('notes in the same place, held notes and big maps', () => {
  const same = field(nodes(4), [], new Map([['n0', [0, 0]], ['n1', [0, 0]], ['n2', [0, 0]], ['n3', [0, 0]]]));
  same.warm(1);
  same.rest();
  assert.ok([...same.x, ...same.y].every(Number.isFinite) && far(same, 0, 1) > 20);
  const map = field(nodes(3), [[0, 1]]);
  map.hold(0, 500, -200);
  for (let n = 0; n < 50; n++) map.step();
  assert.deepEqual([map.x[0], map.y[0]], [500, -200]);
  const big = field(nodes(1500, 8), Array.from({ length: 2200 }, (_, n) => [n % 1500, (n * 37 + 11) % 1500]).filter(([a, b]) => a !== b)), start = performance.now();
  for (let n = 0; n < 20; n++) big.step();
  assert.ok((performance.now() - start) / 20 < 60, `${(performance.now() - start) / 20} ms a step`);
  assert.ok([...big.x, ...big.y].every(Number.isFinite));
});
