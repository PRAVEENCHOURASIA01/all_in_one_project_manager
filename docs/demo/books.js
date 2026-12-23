import * as planner from './planner.js';
import * as backend from './backend.js';
import { make, icon, round, fill, write } from './page.js';
import { nameOf, count, short } from './names.js';
import { readable } from './marks.js';
import { paperOf, placeOf } from './notes.js';
import { showAmount } from './numbers.js';
import { plainText } from './plain.js';
import { COLOURS, sheetOf } from './shelf.js';
import { menu } from './menu.js';
import { lanes, ways } from './lanes.js';
import { cardsOn } from './board.js';
import { mini } from './mini.js';

export function bookPage({ id, rows, openNote, newNote, showChart, removed, toast, ago, cards, practise, asBoard }) {
  const title = make('input', { class: 'title', 'aria-label': 'Name of the notebook', spellcheck: false, maxLength: 60 });
  const colour = make('button', { class: 'round book-colour', type: 'button', title: 'Change the colour', 'aria-label': 'Change the colour', onclick: () => menu({ at: colour, items: COLOURS.map((value, n) => ({ name: ['Orange', 'Blue', 'Green', 'Purple', 'Gold', 'Pink', 'Teal', 'Olive'][n], spot: value, on: planner.book(shown).colour === value, value })), choose: ({ value }) => planner.editBook(shown, { colour: value }) }) }, make('i', { class: 'spot' }));
  const told = make('p'), learn = make('button', { class: 'soft learn', type: 'button', onclick: () => practise(shown) }, icon('cards'), make('span'));
  const part = (name, area, act) => make('section', { class: 'book-part' }, make('header', {}, make('h2', {}, name), act), area);
  const tasks = make('ul', { class: 'tasks fixed' }), notes = make('div', { class: 'note-cards' }), files = make('div', { class: 'files' }), charts = make('div', { class: 'book-charts' });
  const add = make('div', { class: 'two-fresh' }, make('button', { class: 'note-card fresh', type: 'button', onclick: () => newNote(shown) }, icon('plus'), make('b', {}, 'New note')), make('button', { class: 'note-card fresh', type: 'button', onclick: () => newNote(shown, 'board') }, icon('wall'), make('b', {}, 'New whiteboard')));
  const way = ways(asBoard), board = lanes({ create: rows.make, update: rows.update, fixed: true });
  const parts = { tasks: part('Tasks', make('div', {}, tasks, board.root), way.root), notes: part('Notes', notes), files: part('Files', files), charts: part('Charts', charts) };
  const root = make('div', { class: 'book-page' }, make('header', { class: 'top' }, colour, make('div', {}, title, told), learn, round('bin', 'Delete this notebook. Its notes stay', () => { save(); removed(shown); })), parts.tasks, parts.notes, parts.files, parts.charts);
  let shown = '';
  const drawn = new WeakMap();
  function save() {
    const name = title.value.trim().replace(/\s+/g, ' '), book = planner.book(shown);
    if (book && name && name !== book.name) planner.editBook(shown, { name });
    else if (book) title.value = book.name;
  }
  title.addEventListener('blur', save);
  title.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); title.blur(); } if (event.key === 'Escape') { title.value = planner.book(shown).name; title.blur(); } });

  function update() {
    const book = planner.book(id());
    if (shown !== book.id) { if (shown) save(); shown = book.id; title.value = book.name; }
    if (document.activeElement !== title) title.value = book.name;
    root.style.setProperty('--book', book.colour);
    const open = planner.allItems().filter(item => item.book === shown && !item.done || item.book === shown && planner.settling.has(item.id)).sort((a, b) => a.day.localeCompare(b.day) || (a.time || '99').localeCompare(b.time || '99') || a.order - b.order);
    const list = planner.allNotes().filter(note => note.book === shown), linked = list.flatMap(note => note.files.map(file => ({ ...file, note })));
    const about = plainText(book.name), found = planner.allCharts().map(chart => ({ ...chart, mine: chart.entries.filter(entry => plainText(entry.about ?? '') === about || plainText(chart.name) === about) })).filter(chart => chart.mine.length);
    write(told, [count(open.length, 'task'), count(list.length, 'note'), linked.length && count(linked.length, 'file')].filter(Boolean).join(' · '));
    const { all, due } = cards(shown);
    learn.hidden = !all;
    write(learn.lastElementChild, due ? `Practise ${count(due, 'card')}` : count(all, 'card'));
    const did = planner.allItems().filter(item => item.book === shown && item.done && !planner.settling.has(item.id)).sort((a, b) => b.done.localeCompare(a.done) || b.order - a.order), boarded = planner.settings.board && !!(open.length || did.length);
    parts.tasks.classList.toggle('bare', !open.length);
    way.update(planner.settings.board);
    way.root.hidden = !open.length && !did.length;
    board.root.hidden = !boarded;
    board.update(boarded ? [...open, ...did.slice(0, 15)] : [], Math.max(0, did.length - 15));
    tasks.hidden = boarded;
    fill(tasks, boarded ? [] : open.length ? open : [{ id: '' }], item => item.id ? `i:${item.id}` : 'none', item => item.id ? rows.make(item) : make('li', { class: 'hint' }, 'Type a task in the box above. It goes into this notebook.'), (row, item) => item.id && rows.update(row, item));
    fill(notes, [...list, { id: '' }], note => note.id ? `c:${note.id}` : 'new', note => note.id ? make('button', { class: 'note-card', type: 'button', onclick: () => openNote(note.id) }, make('span', {}, sheetOf(note), make('b')), make('p'), make('small')) : add, (card, note) => {
      if (!note.id) return;
      write(card.querySelector('b'), nameOf(note));
      write(card.querySelector('p'), note.kind === 'board' ? cardsOn(note) ? `Whiteboard · ${count(cardsOn(note), 'card')}` : 'Empty whiteboard' : short(readable(note.text).split('\n').map(line => line.trim()).filter(line => line && line !== nameOf(note)).join(' · '), 130));
      if (note.kind === 'board' && drawn.get(card) !== note.text) { drawn.set(card, note.text); card.querySelector('.mini')?.remove(); const small = mini(note.text); if (small) card.querySelector('p').after(small); }
      card.classList.toggle('pictured', !!card.querySelector('.mini'));
      write(card.querySelector('small'), ago(note.updated));
    });
    parts.files.hidden = !linked.length;
    fill(files, linked, file => `bf:${file.note.id}:${file.path}`, file => make('div', { class: 'file' }, make('button', { type: 'button', title: file.path, onclick: () => backend.openFile(file.path).catch(error => toast(error.message)) }, paperOf(file), make('span', {}, make('b', {}, file.name), make('small', {}, placeOf(file)))),
      make('div', { class: 'tools' }, round('folder', 'Show in its folder', () => backend.revealFile(file.path).catch(error => toast(error.message))))));
    parts.charts.hidden = !found.length;
    fill(charts, found, chart => `bc:${chart.key}`, chart => make('button', { class: 'book-chart', type: 'button', onclick: () => showChart(chart.key) }, icon('chart'), make('b'), make('small')), (row, chart) => {
      write(row.querySelector('b'), chart.name);
      write(row.querySelector('small'), chart.level ? `Last: ${showAmount(chart.mine.at(-1).amount, chart.unit)}` : `${showAmount(chart.mine.reduce((sum, entry) => sum + entry.amount, 0), chart.unit)} in all`);
    });
  }
  return { root, update, save };
}
