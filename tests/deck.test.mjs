import test from 'node:test';
import assert from 'node:assert/strict';
import { read, plain } from '../frontend/marks.js';
import { slidesOf, worth } from '../frontend/deck.js';

const drawn = (title, text) => slidesOf(title, read(text)).map(({ cover, head, blocks, again, start }) => [cover ? '*' : head ? plain(head.inline) : '-', blocks.length, ...again ? ['again'] : [], ...start ? [start] : []].join(' '));

test('headings make slides', () => {
  assert.deepEqual(drawn('Light', 'A short start.\n\n# Lenses\n## Convex\n- one\n- two\n### Uses\ntext\n## Concave\nwords'), ['* 1', 'Lenses 0', 'Convex 4', 'Concave 1']);
  assert.deepEqual(drawn('Light', '# Light\n## Convex\n- one'), ['* 0', 'Convex 1']);
  assert.deepEqual(drawn('Light', '### One\na\n### Two\nb'), ['* 0', 'One 1', 'Two 1']);
  assert.deepEqual(drawn('Light', ''), ['* 0']);
});

test('lines make slides when there are any', () => {
  assert.deepEqual(drawn('Talk', 'Hello\n\n---\n## Why\n- one\n## Not a new slide\n- two\n\n---\n\n---\nLast words'), ['* 1', 'Why 3', '- 1']);
});

test('long parts are shared over more slides', () => {
  const list = drawn('Long', `## Steps\n${Array.from({ length: 25 }, (_, n) => `${n + 1}. step ${n + 1}`).join('\n')}`);
  assert.deepEqual(list, ['* 0', 'Steps 11 1', 'Steps 11 again 12', 'Steps 3 again 23']);
  assert.equal(drawn('Long', `## Text\n${'word '.repeat(400)}`).length, 2);
});

test('only offered when it makes sense', () => {
  assert.ok(worth(read('# A\n# B')) && worth(read('a\n\n---\nb')) && !worth(read('# A\ntext')) && !worth(read('')));
});
