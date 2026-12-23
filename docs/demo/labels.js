import { plainText } from './plain.js';

const TAG = /(^|\s)#((?=[\p{N}_-]*\p{L})[\p{L}\p{N}\p{M}_-]{1,40})/gu;
const LEVEL = [
  [/(^|\s)!{1,3}(?=\s|$)/, 3], [/(\s)\(?(?:not urgent|low priority)\)?\s*$/i, 1], [/(\s)\(?medium priority\)?\s*$/i, 2],
  [/(\s)\(?(?:very )?(?:urgent|important|high priority|top priority)\)?\s*!*\s*$/i, 3], [/^(\s*)(?:very )?(?:urgent|important)\s*[:!,–—-]+(?=\s)/i, 3],
];
export const LEVELS = [[0, 'None'], [1, 'Low'], [2, 'Medium'], [3, 'High']];
export const levelName = level => `${LEVELS[level][1]} priority`;
const squash = name => plainText(name).replace(/[^\p{L}\p{N}]+/gu, '');

export function readLabels(typed, { books = [], tags: known = [] } = {}) {
  let left = typed, level = 0, book = '';
  const marks = [], tags = [];
  const blank = (from, to) => { marks.push([from, to]); left = left.slice(0, from) + ' '.repeat(to - from) + left.slice(to); };
  for (const found of typed.matchAll(TAG)) {
    const from = found.index + found[1].length, name = found[2], match = !book && books.find(one => squash(one.name) === squash(name));
    if (match) book = match.id;
    else { const tag = known.find(one => plainText(one) === plainText(name)) ?? name; if (!tags.includes(tag)) tags.push(tag); }
    blank(from, from + name.length + 1);
  }
  for (const [pattern, value] of LEVEL) {
    const found = pattern.exec(left);
    if (!found || !/[\p{L}\p{N}]/u.test(left.slice(0, found.index) + left.slice(found.index + found[0].length))) continue;
    level = value;
    blank(found.index + found[1].length, found.index + found[0].trimEnd().length);
    break;
  }
  return left.trim() ? { left, tags, level, book, marks } : { left: typed, tags: [], level: 0, book: '', marks: [] };
}

export const tagsIn = text => [...new Set([...text.matchAll(TAG)].map(found => found[2]))];
