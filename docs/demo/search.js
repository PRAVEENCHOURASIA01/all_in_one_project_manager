import * as dates from './dates.js';
import { say } from './repeat.js';
import { showAmount } from './numbers.js';

export const plainText = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function search(typed, { items, notes, charts, nameOf }, now = dates.today()) {
  const words = plainText(typed).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const score = (title, more = '') => {
    const a = plainText(title), b = plainText(more);
    let sum = 0;
    for (const word of words) {
      const at = a.indexOf(word);
      if (at === 0) sum += 4;
      else if (at > 0) sum += /[\p{L}\d]/u.test(a[at - 1]) ? 2 : 3;
      else if (b.includes(word)) sum += 1;
      else return 0;
    }
    return sum;
  };
  const best = list => list.filter(found => found.score).sort((a, b) => b.score - a.score || a.far - b.far).slice(0, 8);
  const tasks = items.filter(i => !(i.done && i.next)).map(i => ({ kind: 'task', id: i.id, title: i.text, done: !!i.done, score: score(i.text, i.steps?.map(s => s.text).join(' ')) && score(i.text, i.steps?.map(s => s.text).join(' ')) + (i.done ? 0 : 2), far: Math.abs(dates.daysBetween(now, i.day)),
    about: [dates.nameDay(i.day, now), i.time && dates.showSpan(i.time, i.length), i.repeat && say(i.repeat)].filter(Boolean).join(', ') }));
  const pages = notes.map((n, far) => ({ kind: 'note', id: n.id, title: nameOf(n), about: line(n.text, words), score: score(n.title || nameOf(n), n.text), far }));
  const files = notes.flatMap((n, far) => n.files.map(f => ({ kind: 'file', id: n.id, path: f.path, title: f.name, about: `In ${nameOf(n)}`, score: score(f.name), far })));
  const numbers = charts.map((c, far) => ({ kind: 'chart', id: c.key, title: c.name, about: `Last: ${showAmount(c.entries.at(-1).amount, c.unit)}`, score: score(c.name, c.entries.map(e => e.about).join(' ')), far }));
  return [['Tasks', best(tasks)], ['Notes', best(pages)], ['Files', best(files)], ['Charts', best(numbers)]].filter(([, list]) => list.length);
}

function line(text, words) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean), found = lines.find(l => words.some(w => plainText(l).includes(w))) ?? lines[0] ?? '';
  const at = Math.max(0, ...words.map(w => plainText(found).indexOf(w)));
  return at > 50 ? `…${found.slice(at - 30, at + 60)}` : found.slice(0, 90);
}
