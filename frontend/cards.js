import { read, flat, cut, plain, lengthOf } from './marks.js';
import { plainText } from './plain.js';
import { addDays } from './dates.js';

export const GAPS = [1, 3, 7, 16, 35, 90];
const SPLIT = /\s+(?:-{1,2}|–|—|->|→|=>)\s+|\s*::\s*/;
const seen = new WeakMap();
const trim = inline => {
  const text = flat(inline), from = text.length - text.trimStart().length;
  return cut(inline, from, text.trimEnd().length);
};

export function cardsIn(note) {
  if (seen.has(note)) return seen.get(note);
  const cards = [], names = new Set();
  let part = '';
  if (!note.kind && !note.pattern) for (const block of read(note.text)) {
    if (block.type === 'head') { part = plain(block.inline).trim(); continue; }
    if (!['p', 'bullet', 'number'].includes(block.type)) continue;
    const text = flat(block.inline), found = SPLIT.exec(text);
    if (!found || !found.index) continue;
    const term = trim(cut(block.inline, 0, found.index)), meaning = trim(cut(block.inline, found.index + found[0].length)), name = plain(term).trim(), id = `${note.id}|${plainText(name)}`;
    if (!/[\p{L}\p{N}]/u.test(name) || !lengthOf(meaning) || name.length > 90 || !/[\p{L}\p{N}]/u.test(plain(meaning)) || names.has(id)) continue;
    names.add(id);
    cards.push({ id, note: note.id, part, term, meaning, name, says: plain(meaning).trim() });
  }
  seen.set(note, cards);
  return cards;
}

export function setOf(note, have, today) {
  const all = cardsIn(note), kept = all.filter(card => !have(card.id)?.off), started = all.some(card => have(card.id) && !have(card.id).off);
  return { note, all: kept, off: all.length - kept.length, started, due: started ? kept.filter(card => !have(card.id) || have(card.id).due <= today) : [], known: kept.filter(card => have(card.id)?.level >= 3).length };
}

export function answered(card, before, right, missed, today) {
  const level = !right || missed ? 0 : Math.min(GAPS.length, (before?.level ?? 0) + 1);
  return { id: card.id, level, due: addDays(today, level ? GAPS[level - 1] : 1), right: (before?.right ?? 0) + (right && !missed ? 1 : 0), wrong: (before?.wrong ?? 0) + (right || missed ? 0 : 1), off: false };
}

export function mix(list, random = Math.random) {
  const out = [...list];
  for (let n = out.length - 1; n > 0; n--) { const at = Math.floor(random() * (n + 1)); [out[n], out[at]] = [out[at], out[n]]; }
  return out;
}

export function choices(card, near, far, side = 'says', random = Math.random) {
  const want = plainText(card[side]), out = [card], used = new Set([want]);
  for (const other of [...mix(near, random), ...mix(far, random)]) {
    const text = plainText(other[side]);
    if (out.length === 4) break;
    if (used.has(text)) continue;
    used.add(text);
    out.push(other);
  }
  return mix(out, random);
}

export function lost(cards, notes) {
  const here = new Set(notes.map(note => note.id)), now = new Set(notes.flatMap(cardsIn).map(card => card.id));
  return cards.filter(card => { const note = card.id.slice(0, card.id.indexOf('|')); return !here.has(note) || !now.has(card.id) && !card.right && !card.wrong && !card.off; }).map(card => card.id);
}
