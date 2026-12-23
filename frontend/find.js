import * as planner from './planner.js';
import * as dates from './dates.js';
import { say } from './repeat.js';
import { showAmount } from './numbers.js';
import { move, smooth, quick } from './motion.js';
import { $, make, icon } from './page.js';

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
  const tasks = items.filter(i => !(i.done && i.next)).map(i => ({ kind: 'task', id: i.id, title: i.text, done: !!i.done, score: score(i.text) && score(i.text) + (i.done ? 0 : 2), far: Math.abs(dates.daysBetween(now, i.day)),
    about: [dates.nameDay(i.day, now), i.time && dates.showTime(i.time), i.repeat && say(i.repeat)].filter(Boolean).join(', ') }));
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

function marked(title, typed) {
  const words = plainText(typed).split(/\s+/).filter(Boolean), simple = plainText(title);
  if (simple.length !== title.length) return [title];
  const on = new Array(title.length).fill(false);
  for (const word of words) { const at = simple.indexOf(word); if (at >= 0) on.fill(true, at, at + word.length); }
  const parts = [];
  for (let i = 0, from = 0; i <= title.length; i++) if (i === title.length || on[i] !== on[from]) { if (i > from) parts.push(on[from] ? make('mark', {}, title.slice(from, i)) : title.slice(from, i)); from = i; }
  return parts;
}

const PICTURES = { task: 'list', chart: 'chart', file: 'link' };

export function finder(open, nameOf) {
  const dialog = $('#find'), input = $('#find-box'), results = $('#find-results');
  let at = 0, rows = [];
  const mark = to => {
    at = Math.max(0, Math.min(rows.length - 1, to));
    rows.forEach(({ row }, i) => row.setAttribute('aria-selected', String(i === at)));
    rows[at]?.row.scrollIntoView({ block: 'nearest' });
    rows[at] ? input.setAttribute('aria-activedescendant', rows[at].row.id) : input.removeAttribute('aria-activedescendant');
  };
  const choose = found => { if (!found) return; close(); open(found); };
  function close() {
    if (!dialog.open) return;
    move(dialog, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], quick).finished.finally(() => dialog.close());
  }
  function draw() {
    const groups = search(input.value, { items: planner.allItems(), notes: planner.allNotes(), charts: planner.allCharts(), nameOf });
    rows = [];
    results.replaceChildren(...groups.map(([name, list]) => make('section', { role: 'group', 'aria-label': name }, make('h3', {}, name), list.map(found => {
      const row = make('button', { type: 'button', role: 'option', tabIndex: -1, id: `found-${rows.length}`, class: found.done ? 'done' : '', onclick: () => choose(found) }, found.kind === 'note' ? make('i', { class: 'sheet' }) : icon(found.done ? 'tick' : PICTURES[found.kind]), make('b', {}, marked(found.title, input.value)), make('small', {}, found.about));
      const n = rows.push({ row, found }) - 1;
      row.addEventListener('pointermove', () => at !== n && mark(n));
      return row;
    }))));
    if (!rows.length) results.append(make('p', { class: 'hint' }, input.value.trim() ? 'Nothing found. Try fewer or shorter words.' : 'Finds tasks from any day, notes, linked files and charts.'));
    mark(0);
  }
  input.addEventListener('input', draw);
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); mark(at + (event.key === 'ArrowDown' ? 1 : -1)); }
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); choose(rows[at]?.found); }
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  return () => {
    if (dialog.open) return input.select();
    input.value = '';
    draw();
    dialog.showModal();
    input.focus();
    move(dialog, [{ opacity: 0, transform: 'translateY(-22px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
  };
}
