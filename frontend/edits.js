import { block, change, isText, isList, lengthOf, cut, sew, plain, words, tidy, CODE } from './marks.js';

export const sizeOf = part => isText(part) ? lengthOf(part.inline) : 1;
export const before = (a, b) => a.b < b.b || a.b === b.b && a.at < b.at;
export const inOrder = ({ from, to }) => before(to, from) ? { from: to, to: from } : { from, to };
const bare = inline => tidy([words(plain(inline))]);
const fits = (inline, part) => part.type === 'code' ? bare(inline) : inline;
const trimmed = ([first, ...rest]) => first ? tidy([first.kind ? first : words(first.text.trimStart(), first.style, first.href), ...rest]) : [];
const swap = (blocks, from, count, ...fresh) => [...blocks.slice(0, from), ...fresh, ...blocks.slice(from + count)];

export function erase(blocks, from, to) {
  const first = blocks[from.b], last = blocks[to.b];
  if (from.b === to.b) {
    if (isText(first)) return { blocks: swap(blocks, from.b, 1, change(first, { inline: sew(cut(first.inline, 0, from.at), cut(first.inline, to.at)) })), caret: from };
    if (from.at === to.at) return { blocks, caret: from };
    return { blocks: swap(blocks, from.b, 1, block()), caret: { b: from.b, at: 0 } };
  }
  if (!from.at && to.at === sizeOf(last)) return { blocks: swap(blocks, from.b, to.b - from.b + 1, block()), caret: { b: from.b, at: 0 } };
  const count = to.b - from.b + 1, left = isText(first) ? cut(first.inline, 0, from.at) : undefined, right = isText(last) ? cut(last.inline, to.at) : undefined;
  if (left && right) return { blocks: swap(blocks, from.b, count, change(from.at || !isText(last) ? first : { ...first, ...from.at === 0 && first.type === 'p' && { type: last.type, level: last.level, done: last.done, depth: last.depth, lang: last.lang } }, { inline: sew(left, fits(right, first)) })), caret: from };
  if (left) return { blocks: swap(blocks, from.b, count, change(first, { inline: left }), ...to.at ? [] : [last]), caret: from };
  if (right) return from.at ? { blocks: swap(blocks, from.b, count, first, change(last, { inline: right })), caret: { b: from.b + 1, at: 0 } } : { blocks: swap(blocks, from.b, count, change(last, { inline: right })), caret: { b: from.b, at: 0 } };
  const rest = [...from.at ? [first] : [], block(), ...to.at ? [] : [last]];
  return { blocks: swap(blocks, from.b, count, ...rest), caret: { b: from.b + (from.at ? 1 : 0), at: 0 } };
}

export function insert(blocks, at, inline) {
  const part = blocks[at.b];
  if (!isText(part)) { const line = block('p', { inline }); return { blocks: swap(blocks, at.b + (at.at ? 1 : 0), 0, line), caret: { b: at.b + (at.at ? 1 : 0), at: lengthOf(inline) } }; }
  const fresh = fits(inline, part);
  return { blocks: swap(blocks, at.b, 1, change(part, { inline: sew(cut(part.inline, 0, at.at), fresh, cut(part.inline, at.at)) })), caret: { b: at.b, at: at.at + lengthOf(fresh) } };
}

export function insertBlocks(blocks, at, fresh) {
  if (!fresh.length) return { blocks, caret: at };
  const part = blocks[at.b];
  if (fresh.length === 1 && fresh[0].type === 'p' && isText(part)) return insert(blocks, at, fresh[0].inline);
  if (part.type === 'code' && fresh.every(isText)) return insert(blocks, at, [words(fresh.map(one => plain(one.inline)).join('\n'))]);
  if (!isText(part)) return { blocks: swap(blocks, at.b + (at.at ? 1 : 0), 0, ...fresh), caret: { b: at.b + (at.at ? 1 : 0) + fresh.length - 1, at: sizeOf(fresh.at(-1)) } };
  const left = cut(part.inline, 0, at.at), right = cut(part.inline, at.at), list = [...fresh];
  let head = lengthOf(left) ? [change(part, { inline: left })] : [];
  if (head.length && list[0].type === 'p' && list.length > 1) head = [change(part, { inline: sew(left, list.shift().inline) })];
  if (lengthOf(right) && fresh.length > 1 && list.length && list.at(-1).type === 'p') {
    const last = list.pop(), all = [...head, ...list, change(last, { inline: sew(last.inline, right) })];
    return { blocks: swap(blocks, at.b, 1, ...all), caret: { b: at.b + all.length - 1, at: lengthOf(last.inline) } };
  }
  const tail = lengthOf(right) ? [block(isList(part) || part.type === 'quote' ? part.type : 'p', { depth: part.depth, inline: right })] : isText(list.at(-1) ?? part) ? [] : [block()];
  const all = [...head, ...list, ...tail], end = head.length + list.length - 1, last = all[end];
  return { blocks: swap(blocks, at.b, 1, ...all), caret: tail.length && !isText(last) ? { b: at.b + end + 1, at: 0 } : { b: at.b + end, at: sizeOf(last) } };
}

export function split(blocks, at) {
  const part = blocks[at.b];
  if (!isText(part)) return { blocks: swap(blocks, at.b + (at.at ? 1 : 0), 0, block()), caret: { b: at.b + 1, at: 0 } };
  const size = lengthOf(part.inline), text = plain(part.inline);
  if (part.type === 'code') {
    if (at.at === size && text.endsWith('\n')) return { blocks: swap(blocks, at.b, 1, change(part, { inline: cut(part.inline, 0, size - 1) }), block()), caret: { b: at.b + 1, at: 0 } };
    const line = text.slice(text.lastIndexOf('\n', at.at - 1) + 1, at.at);
    return insert(blocks, at, [words(`\n${/^\s*/.exec(line)[0]}`)]);
  }
  if (!size && isList(part) && part.depth) return { blocks: swap(blocks, at.b, 1, change(part, { depth: part.depth - 1 })), caret: at };
  if (!size && part.type !== 'p') return { blocks: swap(blocks, at.b, 1, change(part, { type: 'p', depth: 0 })), caret: at };
  if (!at.at && size && part.type === 'head') return { blocks: swap(blocks, at.b, 0, block()), caret: { b: at.b + 1, at: 0 } };
  const next = isList(part) ? { type: part.type, depth: part.depth, done: false } : part.type === 'quote' ? { type: 'quote' } : { type: 'p', depth: part.depth };
  const { type, ...more } = next;
  return { blocks: swap(blocks, at.b, 1, change(part, { inline: cut(part.inline, 0, at.at) }), block(type, { ...more, inline: at.at ? trimmed(cut(part.inline, at.at)) : part.inline })), caret: { b: at.b + 1, at: 0 } };
}

export function back(blocks, at) {
  const part = blocks[at.b], over = blocks[at.b - 1];
  if (at.at) return;
  if (isText(part) && isList(part) && part.depth) return { blocks: swap(blocks, at.b, 1, change(part, { depth: part.depth - 1 })), caret: at };
  if (isText(part) && (part.type !== 'p' || part.depth)) return { blocks: swap(blocks, at.b, 1, change(part, { type: 'p', depth: 0 })), caret: at };
  if (!over) return { blocks, caret: at };
  if (!isText(over)) return isText(part) && !lengthOf(part.inline) ? { blocks: swap(blocks, at.b, 1), caret: { b: at.b - 1, at: 1 }, solid: true } : { blocks, caret: { b: at.b - 1, at: 1 }, solid: true };
  if (!isText(part)) return lengthOf(over.inline) ? { blocks, caret: { b: at.b - 1, at: sizeOf(over) } } : { blocks: swap(blocks, at.b - 1, 1), caret: { b: at.b - 1, at: 0 } };
  if (!lengthOf(over.inline) && over.type === 'p') return { blocks: swap(blocks, at.b - 1, 1), caret: { b: at.b - 1, at: 0 } };
  return erase(blocks, { b: at.b - 1, at: sizeOf(over) }, at);
}

export function forward(blocks, at) {
  const under = blocks[at.b + 1];
  if (!under || at.at < sizeOf(blocks[at.b])) return;
  if (isText(blocks[at.b]) && !sizeOf(blocks[at.b]) && blocks[at.b].type === 'p') return { blocks: swap(blocks, at.b, 1), caret: { b: at.b, at: 0 } };
  if (!isText(under)) return { blocks, caret: { b: at.b + 1, at: 0 }, solid: true };
  return erase(blocks, at, { b: at.b + 1, at: 0 });
}

const inside = ({ from, to }, blocks) => { const list = []; for (let b = from.b; b <= to.b; b++) if (!(b > from.b && b === to.b && !to.at) && isText(blocks[b])) list.push(b); return list; };
const branch = (blocks, b) => { let end = b + 1; while (end < blocks.length && isList(blocks[b]) && (blocks[end].depth ?? 0) > (blocks[b].depth ?? 0)) end++; return end; };

export function turn(blocks, range, type, more = {}) {
  const chosen = inside(range, blocks), all = chosen.length && chosen.every(b => blocks[b].type === type && (type !== 'head' || blocks[b].level === more.level));
  return blocks.map((part, b) => !chosen.includes(b) ? part : all ? change(part, { type: 'p', depth: 0 }) : change(part, { type, depth: isList({ type }) ? part.depth ?? 0 : 0, done: false, ...more, ...type === 'code' && { inline: bare(part.inline) } }));
}

export function indent(blocks, range, way) {
  const out = [...blocks];
  let moved = false;
  for (let b = range.from.b; b <= range.to.b; b++) {
    const part = blocks[b], over = blocks[b - 1];
    if (!isList(part)) continue;
    const end = Math.max(branch(blocks, b), b + 1), room = way < 0 ? part.depth > 0 : over && (isList(over) || over.type === 'p' && over.depth) && over.depth >= part.depth;
    if (room) { moved = true; for (let n = b; n < end; n++) out[n] = change(blocks[n], { depth: Math.max(0, (blocks[n].depth ?? 0) + way) }); }
    b = end - 1;
  }
  return moved ? out : blocks;
}

export function shift(blocks, range, way) {
  const start = range.from.b, end = Math.max(range.to.b + 1, branch(blocks, range.to.b)), group = blocks.slice(start, end);
  if (way < 0) {
    if (!start) return { blocks, by: 0 };
    let to = start - 1;
    while (to > 0 && isList(group[0]) && (blocks[to].depth ?? 0) > group[0].depth) to--;
    return { blocks: [...blocks.slice(0, to), ...group, ...blocks.slice(to, start), ...blocks.slice(end)], by: to - start };
  }
  if (end >= blocks.length) return { blocks, by: 0 };
  const to = isList(group[0]) && isList(blocks[end]) && blocks[end].depth === group[0].depth ? branch(blocks, end) : end + 1;
  return { blocks: [...blocks.slice(0, start), ...blocks.slice(end, to), ...group, ...blocks.slice(to)], by: to - end };
}

export function place(blocks, from, to) {
  const end = branch(blocks, from), group = blocks.slice(from, end);
  if (to >= from && to <= end) return blocks;
  const rest = [...blocks.slice(0, from), ...blocks.slice(end)], at = to > from ? to - group.length : to;
  return [...rest.slice(0, at), ...group, ...rest.slice(at)];
}

const STARTS = [[/^(#{1,4})$/, m => ({ type: 'head', level: m[1].length })], [/^[-*+•]$/, () => ({ type: 'bullet' })], [/^(\d{1,3})[.)]$/, m => ({ type: 'number', from: Number(m[1]) })], [/^[-*]?\s?\[([ xX]?)\]$/, m => ({ type: 'check', done: /x/i.test(m[1]) })], [/^>$/, () => ({ type: 'quote' })]];
export function startsAs(part, at) {
  if (!['p', 'bullet', 'number'].includes(part.type)) return;
  const typed = plain(cut(part.inline, 0, at));
  if (typed.length !== at) return;
  for (const [shape, make] of STARTS) { const found = shape.exec(typed), what = found && make(found); if (what && (part.type === 'p' || what.type === 'check')) return what; }
}

const PAIRS = [['**', 1], ['__', 1], ['~~', 8], ['==', 16], ['`', CODE], ['*', 2], ['_', 2]];
export function pairAt(inline, at) {
  const text = cut(inline, 0, at).map(piece => piece.kind ? '\ufffc' : piece.style & CODE || piece.href ? '\ufffb'.repeat(piece.text.length) : piece.text).join('');
  if (text.endsWith('$') && !text.endsWith('$$')) {
    const start = text.lastIndexOf('$', at - 2), inner = text.slice(start + 1, -1);
    if (start >= 0 && inner && !/^\s|\s$|[\ufffb\ufffc]/.test(inner) && !/[\w$\\]/.test(text[start - 1] ?? '') && !/^\d+(?:[.,]\d+)*$/.test(inner)) return { start, maths: inner };
  }
  for (const [mark, bit] of PAIRS) {
    if (!text.endsWith(mark) || mark.length === 1 && text.at(-2) === mark) continue;
    const start = text.lastIndexOf(mark, at - mark.length - 1), inner = text.slice(start + mark.length, at - mark.length), over = text[start - 1] ?? '';
    if (start < 0 || !inner || /^\s|\s$/.test(inner) || inner.includes(mark[0]) || over === mark[0] || mark[0] === '_' && /[\p{L}\p{N}]/u.test(over) || mark !== '`' && inner.includes('\ufffb') && bit === CODE) continue;
    return { start, bit, mark };
  }
}
