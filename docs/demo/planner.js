import * as backend from './backend.js';
import { today, addDays, daysBetween, minutesOf as minutesIn } from './dates.js';
import { falls, afterDone, next, often } from './repeat.js';
import { charts } from './numbers.js';
import { NOTHING } from './time.js';

const items = new Map(), notes = new Map(), numbers = new Map();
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
  numbers.clear();
  for (const item of data.items ?? []) items.set(item.id, { time: '', done: '', repeat: '', next: '', length: 0, ...item, steps: item.steps ?? [] });
  for (const note of data.notes ?? []) notes.set(note.id, { title: '', text: '', ...note, files: note.files ?? [] });
  for (const number of data.numbers ?? []) numbers.set(number.id, number);
  Object.assign(settings, { remind: 10, stay: false, hinted: false, rail: 'month', quick: true, wrapped: '', countAs: 'Studied', goal: 25, focus: { ...NOTHING } }, data.settings);
  Object.assign(about, { system: data.system, message: data.message, autostart: data.autostart, shortcut: data.shortcut ?? '', full: !!data.full });
}

const kinds = { items, notes, numbers };

function put(kind, ...values) {
  const all = kinds[kind], before = new Map(values.map(value => [value.id, all.get(value.id)]));
  for (const value of values) all.set(value.id, value);
  backend.put(kind, values).catch(error => {
    for (const value of values) if (all.get(value.id) === value) before.get(value.id) ? all.set(value.id, before.get(value.id)) : all.delete(value.id);
    changed({ kind });
    failed(error.message);
  });
  changed({ kind });
  return values[0];
}

function remove(kind, ...ids) {
  const all = kinds[kind], before = ids.map(id => all.get(id)).filter(Boolean);
  for (const id of ids) all.delete(id);
  backend.remove(kind, ids).catch(error => { for (const value of before) all.set(value.id, value); changed({ kind }); failed(error.message); });
  changed({ kind });
  return before[0];
}

export const item = id => items.get(id);
export const allItems = () => [...items.values()];

const lastOrder = () => Math.max(0, ...allItems().map(i => i.order)) + 1;
export const addItem = ({ id = crypto.randomUUID(), text, day, time, repeat = '', length = 0 }) => put('items', { id, text, day, time, done: '', order: lastOrder(), repeat, next: '', length, steps: [] });
export const editItem = (id, change) => items.has(id) && put('items', { ...items.get(id), ...change });
export const removeItem = id => remove('items', id);
export const bringBack = (kind, ...values) => put(kind, ...values);

export const late = (i, now = today()) => !i.done && i.day < now;
export const daysLate = (i, now = today()) => daysBetween(i.day, now);

const byTime = (a, b) => a.time.localeCompare(b.time) || a.order - b.order;
const byOrder = (a, b) => a.order - b.order;

export const settling = new Set();

export function roll(now = today()) {
  const moved = allItems().filter(i => i.repeat && !i.done && i.day < now).flatMap(i => {
    let day = i.day;
    if (i.repeat.startsWith('day') && i.repeat !== 'day 1') return [];
    for (let ahead = next(i.repeat, i.day); ahead <= now; ahead = next(i.repeat, i.day, ahead)) day = ahead;
    return day === i.day ? [] : [{ ...i, day }];
  });
  if (moved.length) put('items', ...moved);
}

export function echoes(day, now = today(), quiet = false) {
  if (day <= now) return [];
  return allItems().filter(i => i.repeat && !i.done && !(quiet && often(i.repeat)) && falls(i.repeat, i.day < now && i.repeat.startsWith('day') ? now : i.day, day)).map(i => ({ ...i, id: `${i.id}@${day}`, of: i.id, day }));
}

export function toDo(day, now = today()) {
  const open = [...allItems().filter(i => (!i.done || settling.has(i.id)) && (i.day === day || day === now && i.day < now)), ...echoes(day, now)];
  const timed = open.filter(i => i.time && i.day === day).sort(byTime);
  return [...timed, ...open.filter(i => !i.time || i.day !== day).sort(byOrder)];
}

export function finished(day, now = today()) {
  return allItems().filter(i => i.done && !settling.has(i.id) && (i.day === day || day === now && i.done === now)).sort((a, b) => byTime(a, b));
}

export function onDay(day, now = today(), quiet = false) {
  return [...allItems().filter(i => i.day === day && !(late(i, now))), ...echoes(day, now, quiet)].sort((a, b) => !!a.done - !!b.done || !!a.of - !!b.of || (!a.time - !b.time) || byTime(a, b));
}

export const pageOf = (i, now = today()) => i.done ? i.day : late(i, now) ? now : i.day;

export function finish(id, day = today()) {
  settling.add(id);
  const done = { ...items.get(id), done: day };
  if (!done.repeat) return put('items', done);
  const child = { ...done, id: crypto.randomUUID(), done: '', next: '', steps: done.steps.map(step => ({ ...step, done: false })), day: afterDone(done.repeat, done.day, day) };
  put('items', { ...done, next: child.id }, child);
  return child;
}
export const settle = id => { settling.delete(id); changed({ kind: 'items', id }); };
export function unfinish(id) {
  settling.delete(id);
  const back = items.get(id), child = items.get(back.next);
  if (!back.repeat || child && !child.done) {
    if (child) remove('items', child.id);
    return editItem(id, { done: '', next: '' });
  }
  return editItem(id, { done: '', next: '', repeat: '' });
}
export const skip = (id, now = today()) => { const i = items.get(id); return editItem(id, { day: next(i.repeat, i.day, i.day > now ? i.day : now) }); };

export function place(id, before, after) {
  const low = before?.order ?? (after ? after.order - 2 : 0), high = after?.order ?? low + 2;
  return editItem(id, { order: (low + high) / 2 });
}

const keepSteps = (id, change) => items.has(id) && editItem(id, { steps: change(items.get(id).steps) });
export const addSteps = (id, texts) => keepSteps(id, steps => [...steps, ...texts.map(text => ({ id: crypto.randomUUID(), text, done: false }))]);
export const editStep = (id, step, change) => keepSteps(id, steps => steps.map(s => s.id === step ? { ...s, ...change } : s));
export const removeStep = (id, step) => keepSteps(id, steps => steps.filter(s => s.id !== step));

export const goingOn = (i, minutes, now = today()) => !!(i.time && i.length && i.day === now && minutesOf(i) <= minutes && minutes < minutesOf(i) + i.length);
export function current(clock = new Date()) {
  const now = today(), list = toDo(now).filter(i => !i.done), minutes = clock.getHours() * 60 + clock.getMinutes();
  const during = list.filter(i => goingOn(i, minutes, now)).at(-1), soon = list.some(i => i.time && i.day === now && minutesOf(i) > minutes && minutesOf(i) <= minutes + 10);
  if (during && !soon) return during;
  const due = list.filter(i => i.time && i.day === now && Math.abs(minutesOf(i) - minutes + 15) <= 45);
  return due.at(-1) && minutesOf(due.at(-1)) > minutes ? due.find(i => minutesOf(i) > minutes) : due.at(-1) ?? list.find(i => !i.time || i.day !== now) ?? list[0];
}
export const minutesOf = i => minutesIn(i.time);

export function comingUp(days = 7, now = today()) {
  return Array.from({ length: days }, (_, n) => addDays(now, n + 1)).map(day => ({ day, list: onDay(day, now, true).filter(i => !i.done) })).filter(group => group.list.length);
}

export const note = id => notes.get(id);
export const allNotes = () => [...notes.values()].sort((a, b) => b.updated - a.updated);
export const addNote = (files = []) => put('notes', { id: crypto.randomUUID(), title: '', text: '', files, updated: Date.now() });
export const editNote = (id, change) => notes.has(id) && put('notes', { ...notes.get(id), ...change, updated: Date.now() });
export const removeNote = id => remove('notes', id);

export const allNumbers = () => [...numbers.values()];
export const allCharts = () => charts(allNumbers());
export const addNumber = ({ id = crypto.randomUUID(), name, unit, amount, about, day }) => put('numbers', { id, name, unit, amount, about, day, at: Date.now() });
export const removeNumbers = ids => { const gone = ids.map(id => numbers.get(id)).filter(Boolean); remove('numbers', ...ids); return gone; };
export const doneChart = () => ({ key: 'done', name: 'Tasks done', unit: '', level: false, entries: allItems().filter(i => i.done).map(i => ({ id: i.id, name: 'Tasks done', unit: '', amount: 1, about: '', text: i.text, day: i.done, at: i.order })) });
