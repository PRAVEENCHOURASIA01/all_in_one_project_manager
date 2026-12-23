import { words, tidy, BOLD, ITALIC, UNDER, STRIKE, MARK, CODE } from './marks.js';
import { styleOf } from './html.js';
import { drawMaths } from './maths.js';
import { make } from './page.js';

const ORDER = [[CODE, 'code'], [MARK, 'mark'], [STRIKE, 's'], [UNDER, 'u'], [ITALIC, 'em'], [BOLD, 'strong']];
const atoms = new WeakMap(), HOLD = '\u200b';
export const atomAt = element => { const found = element?.closest?.('.atom'); return found && atoms.get(found); };
export const isAtom = element => atoms.has(element);

function drawAtom(piece, { has = () => true, source = path => path } = {}) {
  let element;
  if (piece.kind === 'note') element = make('span', { class: `atom to${piece.to && !has(piece.to) ? ' fresh' : ''}`, title: piece.to && !has(piece.to) ? `${piece.to} is not written yet. Click to start it.` : `Open ${piece.to || piece.part}` }, make('i', { class: 'sheet' }), piece.shown || [piece.to, piece.part].filter(Boolean).join(' › '));
  else if (piece.kind === 'maths') element = make('span', { class: 'atom sum', title: 'Click to change' }, drawMaths(piece.tex));
  else element = make('span', { class: 'atom small-picture' }, make('img', { src: source(piece.src), alt: piece.alt, draggable: false }));
  element.contentEditable = 'false';
  atoms.set(element, piece);
  return element;
}

const TAGGED = /(^|\s)(#[\p{L}\p{N}_-]*\p{L}[\p{L}\p{N}_-]*)/gu;
function withTags(text) {
  const parts = [];
  let end = 0;
  for (const found of text.matchAll(TAGGED)) {
    const start = found.index + found[1].length;
    if (start > end) parts.push(text.slice(end, start));
    parts.push(make('span', { class: 'tagged' }, found[2]));
    end = start + found[2].length;
  }
  if (end < text.length) parts.push(text.slice(end));
  return parts;
}

export function draw(inline, env) {
  const parts = [];
  inline.forEach((piece, n) => {
    const next = inline[n + 1];
    if (piece.kind) {
      if (!n || inline[n - 1].kind) parts.push(HOLD);
      parts.push(drawAtom(piece, env));
      if (!next || next.style || next.href) parts.push(HOLD);
      return;
    }
    let inside = piece.style & CODE || piece.href ? [piece.text] : withTags(piece.text);
    for (const [bit, tag] of ORDER) if (piece.style & bit) inside = [make(tag, {}, inside)];
    if (piece.href) inside = [make('a', { 'data-href': piece.href, title: piece.href }, inside)];
    parts.push(...inside);
    if ((piece.href || piece.style & CODE) && (!next || next.href || next.style & CODE)) parts.push(HOLD);
  });
  return parts;
}
export const paint = (host, inline, env) => host.replaceChildren(...inline.length ? draw(inline, env) : [make('br')]);

const seen = text => text.replaceAll(HOLD, '');
export function readDom(host) {
  const out = [];
  const walk = (node, style, href) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) out.push(words(seen(child.data).replaceAll('\u00a0', ' '), style, href));
      else if (atoms.has(child)) out.push(atoms.get(child));
      else if (child.tagName === 'BR') { if (child.nextSibling && child.nextSibling.data !== HOLD) out.push(words('\n', style, href)); }
      else if (child.nodeType === 1) walk(child, styleOf(child, style), child.dataset.href ?? href);
    }
  };
  walk(host, 0, '');
  return tidy(out);
}

export function measure(host, node, offset) {
  let sum = 0;
  const size = part => part.nodeType === 3 ? seen(part.data).length : atoms.has(part) ? 1 : part.tagName === 'BR' ? part.nextSibling && part.nextSibling.data !== HOLD ? 1 : 0 : [...part.childNodes].reduce((all, child) => all + size(child), 0);
  const walk = part => {
    if (part === node) { sum += part.nodeType === 3 ? seen(part.data.slice(0, offset)).length : atoms.has(part) ? Math.min(1, offset) : [...part.childNodes].slice(0, offset).reduce((all, child) => all + size(child), 0); return true; }
    if (part.nodeType === 3 || atoms.has(part)) { sum += size(part); return part.contains(node); }
    for (const child of part.childNodes) if (walk(child)) return true;
    if (part.tagName === 'BR') sum += size(part);
    return false;
  };
  walk(host);
  return sum;
}

export function seek(host, at) {
  let left = at, last;
  const walk = node => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        const text = child.data, size = seen(text).length, tight = child.parentElement.closest('a, code');
        if (left < size || left === size && !(tight && host.contains(tight) && size)) {
          let at_ = 0;
          for (let n = 0; at_ < text.length && (n < left || text[at_] === HOLD); at_++) if (text[at_] !== HOLD) n++;
          return [child, at_];
        }
        left -= size;
        last = [child, text.length];
      } else if (atoms.has(child)) {
        if (!left) return [node, [...node.childNodes].indexOf(child)];
        left--;
        last = [node, [...node.childNodes].indexOf(child) + 1];
      } else if (child.tagName !== 'BR') {
        const found = walk(child);
        if (found) return found;
      } else if (child.nextSibling && child.nextSibling.data !== HOLD) {
        if (!left) return [node, [...node.childNodes].indexOf(child)];
        left--;
        last = [node, [...node.childNodes].indexOf(child) + 1];
      }
    }
  };
  return walk(host) ?? last ?? [host, 0];
}
