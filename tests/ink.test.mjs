import test from 'node:test';
import assert from 'node:assert/strict';
import { thin, look, boxOf, around, hit, find, shift, stretch, svgOf, readInk, clean, rules } from '../frontend/ink.js';

const pen = (points, more) => ({ kind: 'pen', colour: '#1d1f27', width: 5, points, ...more });
const wave = Array.from({ length: 200 }, (_, n) => [100 + n * 2, 300 + Math.sin(n / 20) * 80]);
const text = { kind: 'text', colour: '#d93a3a', width: 32, points: [[500, 200]], text: 'a < b & "c"\n½ नमस्ते 🙂', wide: 210 };
const all = [pen(thin(wave)), pen(wave.slice(0, 60).map(([x, y], n) => [x, y, .2 + n / 90])), pen([[40, 50]]), { kind: 'marker', colour: '#f3bd13', width: 5, points: [[100, 100], [220, 104], [300, 100]] }, { kind: 'line', colour: '#2a6fdb', width: 2.5, points: [[10, 10], [90, 90]] },
  { kind: 'arrow', colour: '#2a6fdb', width: 2.5, points: [[10, 10], [90, 90]] }, { kind: 'box', colour: '#2b9a4c', width: 10, points: [[400, 400], [300, 340]] }, { kind: 'oval', colour: '#7b49d8', width: 2.5, points: [[600, 400], [800, 500]] }, text];

test('a stroke gets fewer points and stays the same shape', () => {
  const few = thin(wave);
  assert.ok(few.length < 60 && few.length > 6, few.length);
  assert.deepEqual([few[0], few.at(-1)], [wave[0], wave.at(-1)]);
  assert.ok(wave.every(([x, y]) => hit(pen(few, { width: 1 }), x, y, .8)));
  assert.deepEqual(thin([[1, 1], [2, 2]]), [[1, 1], [2, 2]]);
});

test('a saved drawing opens again exactly as it was', () => {
  for (const paper of ['plain', 'lines', 'squares']) {
    const saved = svgOf(all, paper), back = readInk(saved);
    assert.equal(back.paper, paper);
    assert.equal(back.items.length, all.length);
    assert.equal(back.items.at(-1).text, text.text);
    assert.equal(svgOf(back.items, paper), saved);
    assert.ok(readInk(saved.replaceAll('\n', '\r\n')));
    assert.ok(!/NaN|undefined|Infinity/.test(saved));
  }
});

test('files that are not ours or were changed are left alone', () => {
  const saved = svgOf(all);
  assert.equal(readInk('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'), undefined);
  assert.equal(readInk(saved.replace('</svg>', '<circle r="4"/></svg>')), undefined);
  assert.equal(readInk(saved.replace('stroke="#2a6fdb"', 'stroke="#ff0000"')), undefined);
  assert.equal(readInk(saved.replace('&quot;kind&quot;:&quot;pen&quot;', '&quot;kind&quot;:&quot;script&quot;')), undefined);
  assert.equal(readInk(saved.slice(0, 900)), undefined);
  assert.equal(readInk(''), undefined);
});

test('finding, moving and resizing what was drawn', () => {
  const box = all[6], oval = all[7], line = all[4];
  assert.ok(hit(box, 300, 370, 4) && !hit(box, 350, 370, 4));
  assert.ok(hit(oval, 600, 450, 4) && !hit(oval, 604, 404, 4));
  assert.ok(hit(line, 50, 52, 4) && !hit(line, 60, 40, 4));
  assert.equal(find([box, oval], 350, 370, 4), box);
  assert.equal(find([box, oval], 900, 370, 4), undefined);
  assert.equal(find([all[3], line], 200, 104, 4), all[3]);
  assert.deepEqual(boxOf(shift(line, 5, -5)), { ...boxOf(line), x: boxOf(line).x + 5, y: boxOf(line).y - 5 });
  assert.deepEqual(stretch(box, [300, 340], 2).points, [[500, 460], [300, 340]]);
  assert.equal(stretch(text, [500, 200], .5).width, 16);
  assert.equal(around([]), undefined);
});

test('the picture is cut to what was drawn', () => {
  const size = svg => /viewBox="([^"]*)"/.exec(svg)[1].split(' ').map(Number);
  const [x, y, width, height] = size(svgOf([pen([[500, 300], [700, 500]])]));
  assert.ok(x > 400 && y > 230 && width < 320 && height < 320, [x, y, width, height].join());
  assert.deepEqual(size(svgOf([pen([[0, 0], [1200, 750]])])), [0, 0, 1200, 750]);
  assert.equal(rules('plain', { x: 0, y: 0, width: 90, height: 90 }), '');
  assert.equal(rules('squares', { x: 0, y: 0, width: 90, height: 90 }).match(/M/g).length, 4);
  assert.equal(clean('a\u0000b\ud83dc🙂\nd'), 'abc🙂\nd');
  assert.equal(look(pen([[1, 2]])).attrs.d, 'M1 2h.1');
});
