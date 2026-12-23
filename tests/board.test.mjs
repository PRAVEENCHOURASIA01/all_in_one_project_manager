import test from 'node:test';
import assert from 'node:assert/strict';
import { readWall, writeWall, kindOf, shadeOf, sidesOf, route, around, inside, touches, freeSpot, offSpot, besides, snap } from '../frontend/board.js';

const box = (x, y, width = 100, height = 50, more = {}) => ({ id: `${x},${y}`, type: 'text', text: '', x, y, width, height, ...more });

test('a whiteboard comes back as it was written', () => {
  const wall = { nodes: [box(0, 0, 100, 50, { odd: 1 }), box(300, 0)], edges: [{ id: 'e', fromNode: '0,0', toNode: '300,0', label: 'then' }], more: { version: 2 } };
  const { broken, ...back } = readWall(writeWall(wall));
  assert.deepEqual(back, wall);
  assert.equal(broken, false);
  assert.equal(writeWall({ nodes: [], edges: [] }), '');
});

test('odd files do not break it', () => {
  for (const text of ['', '{}', '{"nodes":5}', '{"nodes":[null,{"id":"a"},{"id":"b","x":0,"y":0,"width":"9","height":1}],"edges":[{"id":"e","fromNode":"a","toNode":"b"}]}']) assert.deepEqual([readWall(text).nodes, readWall(text).edges, readWall(text).broken], [[], [], false], text);
  for (const text of ['no', '[1]', '"x"', '{"nodes":']) assert.equal(readWall(text).broken, true, text);
});

test('kinds and colours', () => {
  const kinds = [{ type: 'text' }, { type: 'file', file: 'Physics/Light.md' }, { type: 'file', file: 'x', note: '1' }, { type: 'file', file: 'Pictures/a.PNG' }, { type: 'file', file: '/Users/me/a.png' }, { type: 'file', file: 'C:\\a.pdf' }, { type: 'link', url: 'x' }, { type: 'group' }, { type: 'new' }];
  assert.deepEqual(kinds.map(kindOf), ['text', 'note', 'note', 'picture', 'file', 'file', 'link', 'group', 'text']);
  assert.deepEqual([shadeOf('4'), shadeOf('#ABCDEF'), shadeOf('red'), shadeOf()], ['#2f9d72', '#ABCDEF', '', '']);
});

test('lines leave and arrive at the nearest sides', () => {
  const at = box(0, 0);
  assert.deepEqual([[300, 0], [-300, 0], [0, 300], [0, -300], [300, 60], [120, 400]].map(([x, y]) => sidesOf(at, box(x, y))), [['right', 'left'], ['left', 'right'], ['bottom', 'top'], ['top', 'bottom'], ['right', 'left'], ['bottom', 'top']]);
  const made = route(at, box(300, 0));
  assert.match(made.line, /^M100,25C/);
  assert.match(made.tips, /^M300 25L/);
  assert.deepEqual(made.middle, [194.5, 25]);
  assert.equal(route(at, box(300, 0), { toEnd: 'none' }).tips, '');
  assert.match(route(at, box(300, 0), { fromSide: 'top', toSide: 'bottom' }).line, /^M50,0C/);
  assert.doesNotMatch(route(at, at).line, /NaN/);
});

test('boxes', () => {
  assert.deepEqual(around([box(0, 0), box(200, -40)]), { x: 0, y: -40, width: 300, height: 90 });
  assert.equal(around([]), undefined);
  assert.deepEqual([inside(box(10, 10, 20, 20), box(0, 0)), inside(box(90, 10), box(0, 0)), touches(box(0, 0), box(100, 0)), touches(box(0, 0), box(99, 0))], [true, false, false, true]);
  assert.deepEqual((({ x, y }) => [x, y])(offSpot(box(0, 0), [box(0, 0), box(30, 30)])), [60, 60]);
  const crowd = [box(0, 0), box(0, 80), box(140, 0)], found = freeSpot(box(0, 0), crowd);
  assert.ok(crowd.every(other => !touches(found, other)) && Math.hypot(found.x, found.y) < 200, JSON.stringify(found));
  assert.deepEqual(freeSpot(box(500, 0), crowd), box(500, 0));
  assert.equal(snap(14), 10);
});

test('a joined card finds room next to its card', () => {
  const at = box(0, 0), first = besides(at, [at]), second = besides(at, [at, first]), third = besides(at, [at, first, second]);
  assert.deepEqual([first.x, second.x, third.x], [170, 170, 170]);
  assert.ok(!touches(first, second) && !touches(second, third) && !touches(first, third));
  const up = besides(at, [at], 'top');
  assert.ok(up.y + up.height <= 0);
});
