import { block, change, plain, words } from './marks.js';
import { paint, readDom } from './inline.js';
import { amountIn, hasNumbers, total, sorted, bars as barsOf, WAYS } from './sums.js';
import { fromHtml } from './html.js';
import { menu } from './menu.js';
import { make, icon, round, write } from './page.js';
import { move, lively, smooth } from './motion.js';

const cellOf = text => text ? [words(text)] : [];
export const newTable = (heads, rows = 3, more = {}) => block('table', { heads: heads.map(cellOf), rows: Array.from({ length: rows }, () => heads.map(() => [])), aligns: heads.map(() => ''), totals: heads.map(() => ''), chart: -1, ...more });
export const TABLES = [
  { name: 'Table', about: 'Rows and columns', icon: 'table', words: 'table grid', make: () => newTable(['', '']) },
  { name: 'Marks', about: 'Works out the average for you', icon: 'table', words: 'table marks exam results grades', make: () => newTable(['Subject', 'Test', 'Marks', 'Out of'], 3, { totals: ['', '', 'average', ''], chart: 2 }) },
  { name: 'Spending', about: 'Adds everything up for you', icon: 'table', words: 'table spending expenses money budget', make: () => newTable(['Date', 'What', 'How much'], 3, { totals: ['', '', 'sum'], chart: 2 }) },
  { name: 'Books', about: 'What to read and what is done', icon: 'table', words: 'table books reading list', make: () => newTable(['Book', 'Writer', 'Pages', 'Finished'], 3, { totals: ['count', '', 'sum', ''] }) },
];

export function tableView({ changed, leave, env, remember }) {
  const heads = make('tr'), body = make('tbody'), foot = make('tr');
  const more = make('button', { class: 'add-column', type: 'button', title: 'Add a column', 'aria-label': 'Add a column', onclick: () => column(part.heads.length) }, icon('plus'));
  const extra = make('button', { class: 'add-row', type: 'button', onclick: () => row(part.rows.length) }, icon('plus'), 'Row');
  const bars = make('ul', { class: 'bars' });
  const area = make('div', { class: 'table-area' }, make('table', {}, make('thead', {}, heads), body, make('tfoot', {}, foot)), more);
  const element = make('div', { class: 'part solid', contentEditable: 'false', 'data-type': 'table' }, area, extra, bars);
  let part;

  const newCell = () => make('div', { class: 'cell', contentEditable: 'true', spellcheck: false });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keep = next => { part = next; changed(next); };
  const set = (what, kind = '') => { remember(kind); keep(change(part, what)); draw(); };
  const cellAt = (r, c) => (r < 0 ? heads : body.children[r])?.children[c]?.querySelector('.cell');
  const whereIs = cell => { const box = cell.closest('td, th'), line = box.parentElement; return { r: line === heads ? -1 : [...body.children].indexOf(line), c: [...line.children].indexOf(box) }; };

  function go(r, c, end) {
    const cell = cellAt(r, c);
    if (!cell) return false;
    cell.focus();
    getSelection().selectAllChildren(cell);
    if (end) getSelection().collapseToEnd();
    return true;
  }

  function row(at, from) {
    set({ rows: [...part.rows.slice(0, at), from ?? part.heads.map(() => []), ...part.rows.slice(at)] });
    const line = body.children[at];
    move(line, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], smooth);
    go(at, 0);
  }
  function column(at) {
    const add = (list, value) => [...list.slice(0, at), value, ...list.slice(at)];
    set({ heads: add(part.heads, []), rows: part.rows.map(line => add(line, [])), aligns: add(part.aligns, ''), totals: add(part.totals, ''), chart: part.chart >= at ? part.chart + 1 : part.chart });
    go(-1, at);
  }
  const without = (list, at) => list.filter((_, n) => n !== at);
  const dropColumn = at => part.heads.length > 1 && set({ heads: without(part.heads, at), rows: part.rows.map(line => without(line, at)), aligns: without(part.aligns, at), totals: without(part.totals, at), chart: part.chart === at ? -1 : part.chart > at ? part.chart - 1 : part.chart });
  const slide = (at, by) => { const swap = list => { const out = [...list]; [out[at], out[at + by]] = [out[at + by], out[at]]; return out; }; set({ heads: swap(part.heads), rows: part.rows.map(swap), aligns: swap(part.aligns), totals: swap(part.totals), chart: part.chart === at ? at + by : part.chart === at + by ? at : part.chart }); };

  function columnMenu(at, anchor) {
    const numbers = hasNumbers(part, at);
    menu({ at: anchor, items: [
      { name: numbers ? 'Smallest first' : 'A to Z', icon: 'up', act: () => set({ rows: sorted(part.rows, at, 1) }) },
      { name: numbers ? 'Biggest first' : 'Z to A', icon: 'down', act: () => set({ rows: sorted(part.rows, at, -1) }) },
      ...Object.entries(WAYS).filter(([way]) => numbers || way === 'count').map(([way, name]) => ({ group: 'Under the column', name, sign: { sum: 'Σ', average: 'x̄', count: '#', most: '↑', least: '↓' }[way], on: part.totals[at] === way, act: () => set({ totals: part.totals.map((old, n) => n === at ? old === way ? '' : way : old) }) })),
      ...numbers ? [{ group: 'Show', name: part.chart === at ? 'Hide the chart' : 'Show as a chart', icon: 'chart', act: () => set({ chart: part.chart === at ? -1 : at }) }] : [],
      ...at > 0 ? [{ group: 'Column', name: 'Move left', icon: 'left', act: () => slide(at, -1) }] : [],
      ...at < part.heads.length - 1 ? [{ group: 'Column', name: 'Move right', icon: 'right', act: () => slide(at, 1) }] : [],
      { group: 'Column', name: 'Add a column after', icon: 'plus', act: () => column(at + 1) },
      ...part.heads.length > 1 ? [{ group: 'Column', name: 'Delete this column', icon: 'bin', act: () => dropColumn(at) }] : [],
    ], choose: item => item.act() });
  }

  function sums() {
    const shown = part.totals.some(Boolean);
    foot.hidden = !shown;
    if (shown) {
      while (foot.children.length < part.heads.length) foot.append(make('td', {}, make('small'), make('b')));
      while (foot.children.length > part.heads.length) foot.lastChild.remove();
      part.totals.forEach((way, c) => { const got = way && total(part, c, way), box = foot.children[c]; write(box.firstChild, way && got !== undefined ? WAYS[way] : ''); write(box.lastChild, way && got !== undefined ? got.toLocaleString() : ''); });
    }
    const chart = barsOf(part);
    bars.hidden = !chart.length;
    const most = Math.max(...chart.map(entry => Math.abs(entry.amount)), 0) || 1;
    while (bars.children.length > chart.length) bars.lastChild.remove();
    chart.forEach(({ name, amount }, n) => {
      const line = bars.children[n] ?? bars.appendChild(make('li', {}, make('span'), make('i', {}, make('i', { style: '--w:0' })), make('b')));
      write(line.children[0], name || `Row ${n + 1}`);
      write(line.children[2], amount.toLocaleString());
      requestAnimationFrame(() => line.children[1].firstChild.style.setProperty('--w', String(Math.abs(amount) / most)));
    });
  }

  function fillRow(line, cells, tag, r) {
    while (line.children.length > cells.length + (tag === 'td' ? 1 : 0)) line.children[cells.length].remove();
    if (tag === 'td' && !line.querySelector('.gone')) line.append(make('td', { class: 'gone' }, round('close', 'Delete this row', () => { const at = [...body.children].indexOf(line); if (part.rows.length > 1) set({ rows: without(part.rows, at) }); else set({ rows: [part.heads.map(() => [])] }); })));
    cells.forEach((inline, c) => {
      let box = line.children[c];
      if (!box || box.className === 'gone') {
        box = make(tag, {}, newCell());
        if (tag === 'th') box.append(round('down', 'Sort, add up and more', event => columnMenu([...heads.children].indexOf(event.currentTarget.closest('th')), event.currentTarget)));
        line.insertBefore(box, line.children[c] ?? null);
      }
      const cell = box.firstChild;
      if (!same(readDom(cell), inline)) paint(cell, inline, env);
      cell.setAttribute('aria-label', tag === 'th' ? `Column ${c + 1}` : `${plain(part.heads[c]) || `Column ${c + 1}`}, row ${r + 1}`);
      if (tag === 'th') cell.dataset.hint = `Column ${c + 1}`;
      box.style.textAlign = part.aligns[c] || (tag === 'td' && amountIn(inline) !== undefined && hasNumbers(part, c) ? 'right' : '');
    });
  }

  function draw() {
    fillRow(heads, part.heads, 'th', -1);
    while (body.children.length > part.rows.length) body.lastChild.remove();
    part.rows.forEach((cells, r) => fillRow(body.children[r] ?? body.appendChild(make('tr')), cells, 'td', r));
    sums();
  }

  element.addEventListener('beforeinput', event => {
    const cell = event.target.closest?.('.cell');
    if (!cell) return;
    event.stopPropagation();
    if (event.inputType.startsWith('history')) return;
    remember(event.inputType.startsWith('insertText') ? 'cell' : '');
    if (event.inputType === 'insertParagraph') event.preventDefault();
  });
  element.addEventListener('input', event => {
    const cell = event.target.closest?.('.cell');
    if (!cell) return;
    event.stopPropagation();
    const { r, c } = whereIs(cell), inline = readDom(cell);
    keep(change(part, r < 0 ? { heads: part.heads.map((old, n) => n === c ? inline : old) } : { rows: part.rows.map((line, n) => n === r ? line.map((old, m) => m === c ? inline : old) : line) }));
    if (!inline.length && !cell.querySelector('br')) paint(cell, inline, env);
    sums();
  });
  element.addEventListener('focusout', () => setTimeout(() => part && !element.contains(document.activeElement) && draw()));
  element.addEventListener('keydown', event => {
    const cell = event.target.closest?.('.cell');
    if (!cell || event.isComposing) return;
    const { r, c } = whereIs(cell), last = part.heads.length - 1, picked = getSelection(), text = cell.textContent, blank = !text.replaceAll('\u200b', '');
    const atStart = picked.isCollapsed && (blank || picked.anchorOffset === 0 && !picked.anchorNode.previousSibling), atEnd = picked.isCollapsed && (blank || picked.anchorOffset === (picked.anchorNode.data ?? '').length && !picked.anchorNode.nextSibling);
    const stop = done => { if (done === false) return; event.preventDefault(); event.stopPropagation(); };
    if (event.key === 'Tab') {
      if (event.shiftKey) return stop(c ? go(r, c - 1) : r >= 0 ? go(r - 1, last) : leave(-1));
      return stop(c < last ? go(r, c + 1) : r < part.rows.length - 1 ? go(r + 1, 0) : row(part.rows.length));
    }
    if (event.key === 'Enter' && !event.shiftKey) return stop(event.metaKey || event.ctrlKey ? leave(1) : r < part.rows.length - 1 ? go(r + 1, c) : part.rows[r]?.every(one => !plain(one).trim()) && r > 0 ? (set({ rows: part.rows.slice(0, -1) }), leave(1)) : row(part.rows.length));
    if (event.key === 'ArrowDown') return stop(r < part.rows.length - 1 ? go(r + 1, c, true) : leave(1));
    if (event.key === 'ArrowUp') return stop(r >= 0 ? go(r - 1, c, true) : leave(-1));
    if (event.key === 'ArrowLeft' && atStart && c) return stop(go(r, c - 1, true));
    if (event.key === 'ArrowRight' && atEnd && c < last) return stop(go(r, c + 1));
    if (event.key === 'Backspace' && blank && r >= 0 && part.rows.length > 1 && part.rows[r].every(one => !plain(one).trim())) { set({ rows: without(part.rows, r) }); return stop(go(Math.max(0, r - 1), c, true)); }
    if (event.key === 'Escape') return stop(leave(1));
  });
  element.addEventListener('paste', event => {
    const cell = event.target.closest?.('.cell');
    if (!cell) return;
    event.preventDefault();
    event.stopPropagation();
    const text = event.clipboardData.getData('text/plain'), html = event.clipboardData.getData('text/html'), table = html && fromHtml(html).find(one => one.type === 'table');
    const grid = table ? [table.heads, ...table.rows] : /\t|\n./.test(text) ? text.replace(/\r?\n$/, '').split(/\r?\n/).map(line => line.split('\t').map(one => cellOf(one.trim()))) : undefined;
    if (!grid) return document.execCommand('insertText', false, text.replace(/\s+/g, ' ').trim());
    const { r, c } = whereIs(cell), wide = Math.max(part.heads.length, c + Math.max(...grid.map(line => line.length))), all = [part.heads, ...part.rows].map(line => Array.from({ length: wide }, (_, n) => line[n] ?? []));
    grid.forEach((line, y) => { const at = r + 1 + y; all[at] ??= Array.from({ length: wide }, () => []); line.forEach((value, x) => { all[at][c + x] = value; }); });
    const longer = (list, value) => Array.from({ length: wide }, (_, n) => list[n] ?? value);
    set({ heads: all[0], rows: all.slice(1), aligns: longer(part.aligns, ''), totals: longer(part.totals, '') });
  });

  return {
    element,
    update(next) { part = next; draw(); },
    enter: () => go(part.heads.every(head => !plain(head)) ? -1 : 0, 0),
    pop: () => move(area, [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], lively),
  };
}
