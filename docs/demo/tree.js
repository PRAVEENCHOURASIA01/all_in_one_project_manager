import { plain, flat, cut } from './marks.js';

const SPLIT = /\s+(?:-{1,2}|–|—|->|→|=>)\s+|\s*::\s*/, MOST = 60;

export function branches(title, blocks, { points = true } = {}) {
  const root = { id: 'root', text: title, level: 0, kids: [] }, heads = [root], count = { heads: 0, points: 0 };
  let list = [];
  for (const part of blocks) {
    if (part.type === 'head') {
      const text = plain(part.inline).trim();
      list = [];
      if (!text) continue;
      if (!root.kids.length && heads.length === 1 && text.toLowerCase() === title.trim().toLowerCase()) continue;
      while (heads.at(-1).level >= part.level) heads.pop();
      const node = { id: part.id, text, level: part.level, kids: [], goto: text };
      heads.at(-1).kids.push(node);
      heads.push(node);
      count.heads++;
      continue;
    }
    if (!points) continue;
    const { goto } = heads.at(-1);
    if (['bullet', 'number', 'check'].includes(part.type)) {
      const text = short(part.inline);
      if (!text) continue;
      const depth = Math.min(part.depth, list.length), node = { id: part.id, text, point: true, done: part.type === 'check' && part.done, kids: [], goto };
      (list[depth - 1] ?? heads.at(-1)).kids.push(node);
      list = [...list.slice(0, depth), node];
      count.points++;
      continue;
    }
    if (part.type !== 'p') { if (part.type !== 'line') list = []; continue; }
    list = [];
    const found = SPLIT.exec(flat(part.inline));
    if (!found?.index || found.index > MOST) continue;
    const text = plain(cut(part.inline, 0, found.index)).trim();
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    heads.at(-1).kids.push({ id: part.id, text, point: true, kids: [], goto });
    count.points++;
  }
  return { root, ...count };
}
function short(inline) {
  const text = plain(inline).trim(), found = SPLIT.exec(text), first = found?.index && found.index <= MOST ? text.slice(0, found.index).trim() : text;
  return first.length > 110 ? `${first.slice(0, 109).trimEnd()}…` : first;
}

export function lay(root, sizeOf, { shut = new Set(), across = 54, between = 12, wide = true } = {}) {
  const places = new Map(), sizes = new Map(), tall = new Map(), open = node => shut.has(node.id) ? [] : node.kids;
  const gap = node => node.level ? between : between * 1.6;
  const measure = node => {
    const size = sizeOf(node), kids = open(node);
    sizes.set(node, size);
    const sum = kids.reduce((all, kid, n) => all + measure(kid) + (n ? gap(node) : 0), 0);
    tall.set(node, Math.max(size[1], sum));
    return tall.get(node);
  };
  measure(root);
  const kids = open(root), whole = kids.reduce((sum, kid) => sum + tall.get(kid), 0);
  let right = kids, left = [];
  if (wide && kids.length > 2) {
    let sum = 0, at = 0, best = Infinity;
    kids.forEach((kid, n) => { sum += tall.get(kid); const off = Math.abs(whole / 2 - sum); if (n < kids.length - 1 && off < best) { best = off; at = n + 1; } });
    right = kids.slice(0, at);
    left = kids.slice(at);
  }
  const put = (node, x, y, side, branch, depth) => {
    const [w, h] = sizes.get(node);
    places.set(node.id, { x: side < 0 ? x - w : x, y: y - h / 2, w, h, side, branch, depth, node });
    column(node, open(node), side < 0 ? x - w - across : x + w + across, y, side, branch, depth + 1);
  };
  const column = (node, list, x, y, side, branch, depth) => {
    const total = list.reduce((sum, kid, n) => sum + tall.get(kid) + (n ? gap(node) : 0), 0);
    let top = y - total / 2;
    for (const kid of list) { put(kid, x, top + tall.get(kid) / 2, side, branch ?? kids.indexOf(kid), depth); top += tall.get(kid) + gap(node); }
  };
  const [w, h] = sizes.get(root);
  places.set(root.id, { x: -w / 2, y: -h / 2, w, h, side: 0, branch: -1, depth: 0, node: root });
  column(root, right, w / 2 + across * 1.25, 0, 1, undefined, 1);
  column(root, left, -w / 2 - across * 1.25, 0, -1, undefined, 1);
  return places;
}

export const hidden = node => node.kids.reduce((sum, kid) => sum + 1 + hidden(kid), 0);
export const parents = (node, map = new Map()) => { for (const kid of node.kids) { map.set(kid.id, node.id); parents(kid, map); } return map; };
