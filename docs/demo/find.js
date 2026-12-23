import * as planner from './planner.js';
import * as backend from './backend.js';
import { search, plainText } from './search.js';
import { move, smooth, quick } from './motion.js';
import { $, make, icon } from './page.js';

function marked(title, typed) {
  const words = plainText(typed).split(/\s+/).filter(Boolean), simple = plainText(title);
  if (simple.length !== title.length) return [title];
  const on = new Array(title.length).fill(false);
  for (const word of words) { const at = simple.indexOf(word); if (at >= 0) on.fill(true, at, at + word.length); }
  const parts = [];
  for (let i = 0, from = 0; i <= title.length; i++) if (i === title.length || on[i] !== on[from]) { if (i > from) parts.push(on[from] ? make('mark', {}, title.slice(from, i)) : title.slice(from, i)); from = i; }
  return parts;
}

const PICTURES = { task: 'list', chart: 'chart', file: 'link', book: 'book' };

export function finder(open, nameOf) {
  const dialog = $('#find'), input = $('#find-box'), results = $('#find-results');
  const inside = make('section', { role: 'group', 'aria-label': 'Inside your files', hidden: true });
  let at = 0, rows = [], asked = 0, timer;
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
  const marks = (line, typed) => { const words = plainText(typed).split(/\s+/).filter(Boolean), simple = plainText(line); return simple.length === line.length && words.some(word => simple.includes(word)) ? marked(line, typed) : [line]; };
  function add(found, row) {
    const n = rows.push({ row, found }) - 1;
    row.id = `found-${n}`;
    row.addEventListener('pointermove', () => at !== n && mark(n));
    return row;
  }
  async function look(typed, turn, again = 0) {
    const got = await backend.lookInside(typed).catch(() => undefined);
    if (turn !== asked || !got || !dialog.open) return;
    rows = rows.filter(({ found }) => found.kind !== 'inside');
    const told = got.reading ? `Still reading ${got.reading === 1 ? 'a file' : `${got.reading} files`}…` : got.closed.length && !got.found.length ? `${got.closed.length === 1 ? `${got.closed[0]} has` : `${got.closed.length} files have`} no words to search, like a scanned page or a locked file.` : '';
    inside.replaceChildren(make('h3', {}, 'Inside your files'), ...got.found.map(one => add({ kind: 'inside', ...one }, make('button', { type: 'button', role: 'option', tabIndex: -1, onclick: () => choose({ kind: 'inside', ...one }) }, icon('page'), make('span', {}, make('b', {}, ...marks(one.line, typed)), make('small', {}, [one.name, one.place, one.more && `${one.more} more ${one.more === 1 ? 'place' : 'places'}`].filter(Boolean).join(' · ')))))), told && make('p', { class: 'hint' }, told));
    inside.hidden = !got.found.length && !told;
    results.append(inside);
    $('.hint.none', results)?.toggleAttribute('hidden', !inside.hidden);
    mark(Math.min(at, Math.max(0, rows.length - 1)));
    if (got.reading && again < 80) setTimeout(() => turn === asked && look(typed, turn, again + 1), 350);
  }
  function draw() {
    const typed = input.value.trim(), turn = ++asked;
    clearTimeout(timer);
    inside.hidden = true;
    if (typed.length > 1) timer = setTimeout(() => look(typed, turn), 120);
    const groups = search(input.value, { items: planner.allItems(), notes: planner.allNotes(), charts: planner.allCharts(), books: planner.allBooks(), nameOf });
    rows = [];
    results.replaceChildren(...groups.map(([name, list]) => make('section', { role: 'group', 'aria-label': name }, make('h3', {}, name), list.map(found => {
      const row = make('button', { type: 'button', role: 'option', tabIndex: -1, id: `found-${rows.length}`, class: found.done ? 'done' : '', onclick: () => choose(found) }, found.kind === 'note' ? make('i', { class: 'sheet' }) : icon(found.done ? 'tick' : PICTURES[found.kind]), make('b', {}, marked(found.title, input.value)), make('small', {}, found.about));
      const n = rows.push({ row, found }) - 1;
      row.addEventListener('pointermove', () => at !== n && mark(n));
      return row;
    }))));
    if (!rows.length) results.append(make('p', { class: 'hint none' }, input.value.trim() ? 'Nothing found. Try fewer or shorter words.' : 'Finds tasks from any day, notes, charts, and the words inside your linked files.'));
    mark(0);
  }
  input.addEventListener('input', draw);
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); mark(at + (event.key === 'ArrowDown' ? 1 : -1)); }
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); choose(rows[at]?.found); }
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  return (words = '') => {
    const typed = typeof words === 'string' ? words : '';
    if (dialog.open) return input.select();
    input.value = typed;
    draw();
    dialog.showModal();
    input.focus();
    backend.lookInside('').catch(() => {});
    move(dialog, [{ opacity: 0, transform: 'translateY(-22px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
  };
}
