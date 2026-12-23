import { linkName } from './names.js';
import { readWall, kindOf, lastPart } from './board.js';

const LINK = /\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]/g;
const bare = text => text.replace(/^(?: {4})*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^(?: {4})*\1[^\n]*$|$(?![\s\S]))/gm, '').replace(/`[^`\n]+`/g, '');
const simple = name => linkName(name).toLowerCase();
const seen = new WeakMap();

const names = note => note.kind !== 'board' && note.text.includes('[[') ? [...bare(note.text).matchAll(LINK)].map(([, name]) => linkName(name)) : [];
export function linksIn(note) {
  let links = seen.get(note);
  if (!links) {
    links = note.kind === 'board' ? wallLinks(note.text) : names(note).map(simple);
    seen.set(note, links = [...new Set(links)]);
  }
  return links;
}

const wallLinks = text => readWall(text).nodes.filter(node => kindOf(node) === 'note').map(node => node.note ? `id:${node.note}` : simple(lastPart(node.file).replace(/\.\w+$/, '')));

export function web(notes, nameOf) {
  const byName = new Map(), into = new Map(), out = new Map(), have = new Set(notes.map(note => note.id));
  for (const note of [...notes].reverse()) { byName.set(simple(nameOf(note)), note.id); if (note.day) byName.set(note.day, note.id); }
  for (const note of notes) {
    const to = new Set(linksIn(note).map(name => name.startsWith('id:') && have.has(name.slice(3)) ? name.slice(3) : byName.get(name)).filter(id => id && id !== note.id));
    out.set(note.id, to);
    for (const id of to) into.has(id) ? into.get(id).push(note.id) : into.set(id, [note.id]);
  }
  return { byName, into, out };
}

export function unwritten(notes, byName) {
  const found = new Map();
  for (const note of notes) for (const name of names(note)) {
    const key = simple(name);
    if (!key || byName.has(key)) continue;
    if (!found.has(key)) found.set(key, { name, from: new Set() });
    found.get(key).from.add(note.id);
  }
  return found;
}

export function lineWith(note, names) {
  if (note.kind === 'board') return 'On this whiteboard';
  const wanted = names.map(simple);
  return note.text.split('\n').find(line => [...line.matchAll(LINK)].some(([, name]) => wanted.includes(simple(name)))) ?? '';
}

export function rename(notes, from, to) {
  const old = simple(from), fresh = linkName(to);
  if (!fresh || old === simple(fresh)) return [];
  return notes.filter(note => note.kind !== 'board' && linksIn(note).includes(old)).map(note => ({ id: note.id, text: note.text.replace(LINK, (all, name, part = '', shown = '') => simple(name) === old ? `[[${fresh}${part}${shown}]]` : all) }));
}
