import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../frontend/marks.js';
import { branches, lay, hidden, parents } from '../frontend/tree.js';

const drawn = ({ text, kids }) => kids.length ? { [text]: kids.map(drawn) } : text;
const tree = (title, text, more) => branches(title, read(text), more);

test('headings and points become branches', () => {
  const made = tree('Light', '# Light\nWords.\n## Lenses\n- Convex\n  - Used in glasses\n- Concave\nFocal length - from the lens to the focus\n## Mirrors\n### Flat\n1. One\n## \n# Eyes\n- [x] Read it');
  assert.deepEqual(drawn(made.root), { Light: [{ Lenses: [{ Convex: ['Used in glasses'] }, 'Concave', 'Focal length'] }, { Mirrors: [{ Flat: ['One'] }] }, { Eyes: ['Read it'] }] });
  assert.deepEqual([made.heads, made.points], [4, 6]);
  assert.equal(made.root.kids[0].kids[0].kids[0].goto, 'Lenses');
  assert.deepEqual(drawn(tree('Light', '## Lenses\n- Convex\n## Mirrors', { points: false }).root), { Light: ['Lenses', 'Mirrors'] });
  assert.deepEqual(drawn(tree('Pack', '- Camera\n- Charger - the long one').root), { Pack: ['Camera', 'Charger'] });
  assert.deepEqual(tree('Empty', '').root.kids, []);
});

test('boxes do not touch and children sit further out', () => {
  const { root } = tree('Big', Array.from({ length: 7 }, (_, n) => `## Part ${n}\n${'- point\n'.repeat(n + 1)}### Deep ${n}\n- more\n`).join('')), size = node => [40 + node.text.length * 8, node.level === 0 ? 44 : 30], places = lay(root, size), up = parents(root), all = [...places];
  assert.equal(places.size, 1 + hidden(root));
  for (const [id, a] of all) {
    for (const [other, b] of all) if (id !== other) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.node.text} touches ${b.node.text}`);
    const above = places.get(up.get(id));
    if (above) assert.ok(a.side > 0 ? a.x >= above.x + above.w + 50 : a.x + a.w <= above.x - 50);
  }
  assert.ok(all.some(([, place]) => place.side === -1) && all.some(([, place]) => place.side === 1));
  assert.deepEqual([...new Set(root.kids.map(kid => places.get(kid.id).branch))], [0, 1, 2, 3, 4, 5, 6]);
});

test('folded branches and small trees', () => {
  const { root } = tree('A', '## One\n- x\n- y\n## Two'), shut = new Set([root.kids[0].id]), places = lay(root, () => [50, 20], { shut });
  assert.equal(places.size, 3);
  assert.ok([...places.values()].every(place => place.side >= 0));
  assert.equal(hidden(root.kids[0]), 2);
  assert.equal(lay({ id: 'root', text: '', level: 0, kids: [] }, () => [10, 10]).size, 1);
});
