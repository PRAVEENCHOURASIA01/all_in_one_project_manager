import * as backend from './backend.js';
import { today, addDays, daysBetween } from './dates.js';

const items = new Map(), notes = new Map();
export const settings = {};
export const about = { system: '', message: '', autostart: false };

let changed = () => {}, failed = () => {};
export const onChange = heard => { changed = heard; };
export const onProblem = heard => { failed = heard; };

export async function start() {
  await fill();
  backend.on('restored', async () => { await fill(); changed({ kind: 'all', outside: true }); });
}

async function fill() {
  const data = await backend.load();
  items.clear();
  notes.clear();
  for (const item of data.items ?? []) items.set(item.id, { time: '', done: '', ...item });
  for (const note of data.notes ?? []) notes.set(note.id, { title: '', text: '', ...note, files: note.files ?? [] });
  Object.assign(settings, data.settings);
  Object.assign(about, { system: data.system, message: data.message, autostart: data.autostart });
}

const kinds = { items, notes };

function put(kind, value) {
  const before = kinds[kind].get(value.id);
  kinds[kind].set(value.id, value);
  backend.put(kind, value).catch(error => {
    if (kinds[kind].get(value.id) === value) before ? kinds[kind].set(value.id, before) : kinds[kind].delete(value.id);
    changed({ kind, id: value.id });
    failed(error.message);
  });
  changed({ kind, id: value.id });
  return value;
}

function remove(kind, id) {
  const before = kinds[kind].get(id);
  kinds[kind].delete(id);
  backend.remove(kind, id).catch(error => { kinds[kind].set(id, before); changed({ kind, id }); failed(error.message); });
  changed({ kind, id });
  return before;
}

export const item = id => items.get(id);
export const allItems = () => [...items.values()];

const lastOrder = () => Math.max(0, ...allItems().map(i => i.order)) + 1;
export const addItem = ({ id = crypto.randomUUID(), text, day, time }) => put('items', { id, text, day, time, done: '', order: lastOrder() });
export const editItem = (id, change) => items.has(id) && put('items', { ...items.get(id), ...change });
export const removeItem = id => remove('items', id);
export const bringBack = (kind, value) => put(kind, value);

export const late = (i, now = today()) => !i.done && i.day < now;
export const daysLate = (i, now = today()) => daysBetween(i.day, now);

const byTime = (a, b) => a.time.localeCompare(b.time) || a.order - b.order;
const byOrder = (a, b) => a.order - b.order;

export const settling = new Set();

export function toDo(day, now = today()) {
  const open = allItems().filter(i => (!i.done || settling.has(i.id)) && (i.day === day || day === now && i.day < now));
  const timed = open.filter(i => i.time && i.day === day).sort(byTime);
  return [...timed, ...open.filter(i => !i.time || i.day !== day).sort(byOrder)];
}

export function finished(day, now = today()) {
  return allItems().filter(i => i.done && !settling.has(i.id) && (day === now ? i.done === now : i.day === day)).sort((a, b) => byTime(a, b));
}

export function onDay(day, now = today()) {
  return allItems().filter(i => i.day === day && !(late(i, now))).sort((a, b) => !!a.done - !!b.done || (!a.time - !b.time) || byTime(a, b));
}

export function finish(id, day = today()) {
  settling.add(id);
  return editItem(id, { done: day });
}
export const settle = id => { settling.delete(id); changed({ kind: 'items', id }); };
export const unfinish = id => { settling.delete(id); return editItem(id, { done: '' }); };

export function place(id, before, after) {
  const low = before?.order ?? (after ? after.order - 2 : 0), high = after?.order ?? low + 2;
  return editItem(id, { order: (low + high) / 2 });
}

export function current(clock = new Date()) {
  const now = today(), list = toDo(now).filter(i => !i.done), minutes = clock.getHours() * 60 + clock.getMinutes();
  const due = list.filter(i => i.time && i.day === now && Math.abs(minutesOf(i) - minutes + 15) <= 45);
  return due.at(-1) && minutesOf(due.at(-1)) > minutes ? due.find(i => minutesOf(i) > minutes) : due.at(-1) ?? list.find(i => !i.time || i.day !== now) ?? list[0];
}
export const minutesOf = i => { const [h, m] = i.time.split(':').map(Number); return h * 60 + m; };

export function comingUp(days = 7, now = today()) {
  return Array.from({ length: days }, (_, n) => addDays(now, n + 1)).map(day => ({ day, list: onDay(day, now).filter(i => !i.done) })).filter(group => group.list.length);
}

export const note = id => notes.get(id);
export const allNotes = () => [...notes.values()].sort((a, b) => b.updated - a.updated);
export const addNote = (files = []) => put('notes', { id: crypto.randomUUID(), title: '', text: '', files, updated: Date.now() });
export const editNote = (id, change) => notes.has(id) && put('notes', { ...notes.get(id), ...change, updated: Date.now() });
export const removeNote = id => remove('notes', id);
