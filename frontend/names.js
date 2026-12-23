import { gist } from './marks.js';
import { longDate, shortWeekday, today } from './dates.js';

export const short = (text, most = 40) => text.length > most ? `${text.slice(0, most - 1).trim()}…` : text;
export const dayTitle = (day, now = today()) => `${shortWeekday(day)}, ${longDate(day)}${day.slice(0, 4) === now.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;
export const linkName = name => name.replace(/[[\]|#\s]+/g, ' ').trim();

const names = new WeakMap();
export function nameOf(note) {
  if (note.title.trim()) return note.title.trim();
  if (note.day) return dayTitle(note.day);
  if (!names.has(note)) names.set(note, (note.kind === 'board' ? 'Whiteboard' : gist(note.text)) || note.files[0]?.name || 'New note');
  return names.get(note);
}
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
