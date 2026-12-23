import * as planner from './planner.js';
import { make, icon, round, fill, write } from './page.js';
import { glide, bump } from './motion.js';
import { nameOf, count, short } from './names.js';
import { cardsOn } from './board.js';
import { gist } from './marks.js';
import { carry } from './drag.js';

export const COLOURS = ['#d8663f', '#4a78d6', '#2f9d72', '#9a5fd0', '#c98a17', '#d24f86', '#2b9aa8', '#7a8a2e'];
export const nextColour = () => COLOURS.find(colour => !planner.allBooks().some(book => book.colour === colour)) ?? COLOURS[planner.allBooks().length % COLOURS.length];
const SHUT = ['days', 'patterns'];
export const sheetOf = note => note.kind === 'board' ? icon('wall') : make('i', { class: 'sheet' });

export function shelf({ root, openNote, openBook, newNote, keep, shown, toast, wallAt = () => {} }) {
  const shut = key => SHUT.includes(key) !== planner.settings.folded.includes(key);
  function toggle(key) {
    const { folded } = planner.settings;
    keep({ folded: folded.includes(key) ? folded.filter(other => other !== key) : [...folded, key] });
    glide(root, draw);
  }
  const aim = (x, y, row, still, own) => { const to = document.elementFromPoint(x, y)?.closest('.shelf[data-book]'); return !still && to && to !== row.closest('.shelf') ? to : own ? undefined : wallAt(x, y)?.over; };
  function put(id, to) {
    const book = to.dataset.book, before = planner.note(id).book;
    glide(root, () => planner.editNotes([{ id, book }]));
    bump(to.querySelector('.spot'));
    toast(`“${short(nameOf(planner.note(id)), 28)}” is now in ${planner.book(book)?.name ?? 'Other notes'}`, 'Undo', () => planner.note(id) && planner.editNotes([{ id, book: before }]));
  }
  const row = note => {
    const line = make('li', {}, make('button', { type: 'button', onclick: () => openNote(note.id) }, sheetOf(note), make('b'), make('small')));
    line.addEventListener('pointerdown', event => { const still = !!note.day || !planner.allBooks().length, own = shown() === note.id; if (!note.pattern && (!still || !own && wallAt())) carry(event, line, { aim: (x, y, row) => aim(x, y, row, still, own), drop: (to, at) => to.matches('.wall') ? wallAt().take(planner.note(note.id), at.x, at.y) : put(note.id, to) }); });
    return line;
  };
  const section = ({ key, book }) => make('section', { class: 'shelf', 'data-book': book ? key : key === 'loose' ? '' : undefined },
    make('header', {}, make('button', { class: 'round fold-book', type: 'button', onclick: () => toggle(key) }, icon('right')),
      make('button', { class: 'shelf-name', type: 'button', onclick: () => book ? openBook(key) : toggle(key) }, book && make('i', { class: 'spot' }), make('b'), make('small')),
      book && round('plus', 'New note in this notebook', () => newNote(key))),
    make('ul'));

  function draw() {
    const all = planner.allNotes(), books = planner.allBooks(), patterns = planner.patterns();
    const days = all.filter(note => note.day).sort((a, b) => b.day.localeCompare(a.day)), loose = all.filter(note => !note.day && !planner.book(note.book));
    const groups = [
      ...books.map(book => ({ key: book.id, book, name: book.name, list: all.filter(note => note.book === book.id && !note.day) })),
      (loose.length || !all.length && !books.length) && { key: 'loose', name: books.length ? 'Other notes' : '', list: loose },
      days.length && { key: 'days', name: 'Daily pages', list: days },
      patterns.length && { key: 'patterns', name: 'Templates', list: patterns },
    ].filter(Boolean);
    fill(root, groups, group => `s:${group.key}`, section, (element, { key, name, book, list }) => {
      const [head, rows] = element.children, closed = !!name && shut(key), spot = head.querySelector('.spot');
      head.hidden = !name;
      element.classList.toggle('shut', closed);
      write(head.querySelector('b'), name);
      write(head.querySelector('small'), list.length ? String(list.length) : '');
      head.firstElementChild.setAttribute('aria-expanded', String(!closed));
      head.firstElementChild.setAttribute('aria-label', `${closed ? 'Open' : 'Fold'} ${name}`);
      if (spot) spot.style.setProperty('--book', book.colour);
      current(head.querySelector('.shelf-name'), shown() === key);
      fill(rows, closed ? [] : list.length || book ? list : [{ id: '' }], note => note.id ? `n:${note.id}` : 'none', note => note.id ? row(note) : make('li', { class: 'hint' }, 'Write things down, and link the files that go with them.'), (line, note) => {
        if (!note.id) return;
        write(line.querySelector('b'), nameOf(note));
        const about = [note.files.length && note.kind !== 'board' ? count(note.files.length, 'file') : '', note.kind === 'board' ? cardsOn(note) ? `Whiteboard · ${count(cardsOn(note), 'card')}` : 'Empty whiteboard' : note.title || note.day ? gist(note.text) : ''].filter(Boolean).join(' · ');
        write(line.querySelector('small'), about);
        line.querySelector('small').hidden = !about;
        current(line.firstElementChild, shown() === note.id);
      });
    });
  }
  return { draw };
}
const current = (element, yes) => yes ? element.setAttribute('aria-current', 'page') : element.removeAttribute('aria-current');
