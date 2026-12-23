import * as planner from './planner.js';
import * as backend from './backend.js';
import { turnIn } from './bring.js';
import { fromHtml } from './html.js';
import { panel } from './panel.js';
import { make, icon } from './page.js';
import { move, smooth, wait } from './motion.js';
import { tank } from './live.js';
import { nameOf, count } from './names.js';
import { COLOURS, nextColour } from './shelf.js';

const WAYS = [
  { kind: 'notion', icon: 'page', name: 'From Notion', about: 'In Notion, open Settings, then General, then “Export all workspace content”. Pick “Markdown & CSV”. Then choose that zip file here.', button: 'Choose the zip file' },
  { kind: 'folder', icon: 'folder', name: 'From Obsidian or any folder', about: 'Choose the folder with your notes. Upfront makes its own copy and changes nothing in your folder.', button: 'Choose the folder' },
  { kind: 'files', icon: 'copy', name: 'Single files', about: 'Notes saved as Markdown, text or web pages, and tables saved as CSV.', button: 'Choose files' },
];

export function arrival({ toast, openBook, openNote }) {
  const room = panel('arrive', 'Bring your notes in');
  function home() {
    room.inside.replaceChildren(...WAYS.map(way => make('section', { class: 'way-in' }, icon(way.icon), make('div', {}, make('h2', {}, way.name), make('p', {}, way.about), make('button', { class: 'soft', type: 'button', onclick: () => start(way.kind) }, way.button)))), make('p', { class: 'hint' }, 'Nothing is sent anywhere. Pictures, links between notes, tables and tick boxes come along.'));
  }
  function add(got) {
    const have = new Map(planner.allBooks().map(book => [book.name.trim().toLowerCase(), book.id])), fresh = [];
    for (const name of got.books) if (!have.has(name.trim().toLowerCase())) { const book = planner.addBook(name.trim().slice(0, 60), fresh.length ? COLOURS[(COLOURS.indexOf(fresh.at(-1).colour) + 1) % COLOURS.length] : nextColour()); fresh.push(book); have.set(name.trim().toLowerCase(), book.id); }
    const notes = got.notes.map(note => ({ ...note, id: crypto.randomUUID(), gone: 0, book: note.book ? have.get(note.book.trim().toLowerCase()) : '' }));
    for (let n = 0; n < notes.length; n += 200) planner.bringBack('notes', ...notes.slice(n, n + 200));
    return { notes, fresh };
  }
  async function start(kind) {
    const water = tank(120, { low: .06 }), told = make('p', { class: 'telling' }, 'Waiting for you to choose…');
    room.inside.replaceChildren(make('div', { class: 'coming-in' }, water.element, told));
    let got;
    try {
      const working = backend.bringIn(kind);
      wait(900).then(() => { if (told.isConnected && !got) told.textContent = 'Reading your notes…'; });
      got = await working;
      if (!got?.pages?.length) { if (got?.name) toast('There are no notes in there that Upfront can read.'); water.end(); return home(); }
      water.fill(.55);
      await wait(420);
      const { notes, fresh } = add(turnIn(got, { have: planner.allNotes().map(nameOf), days: planner.allNotes().filter(note => note.day && note.updated).map(note => note.day), kind, html: fromHtml }));
      water.fill(1);
      await wait(620);
      finish(water, notes, fresh, got.skipped);
    } catch (error) { water.end(); home(); toast(error.message); }
  }
  function finish(water, notes, fresh, skipped) {
    const undo = () => { planner.eraseNotes(notes.map(note => note.id)); for (const book of fresh) planner.removeBook(book.id); water.end(); home(); toast('Taken out again. Everything is as it was.'); };
    const first = notes.find(note => !note.pattern), look = () => { room.close(); water.end(); fresh.length ? openBook(fresh[0].id) : first && openNote(first.id); };
    const page = make('div', { class: 'coming-in' }, water.element, make('h2', {}, `${count(notes.length, 'note')} came in`), make('p', { class: 'telling' }, [fresh.length ? `Sorted into ${count(fresh.length, 'new notebook')}: ${fresh.slice(0, 4).map(book => book.name).join(', ')}${fresh.length > 4 ? ' and more' : ''}.` : '', skipped ? `${count(skipped, 'file')} could not be read and ${skipped === 1 ? 'was' : 'were'} left out.` : ''].filter(Boolean).join(' ')),
      make('div', { class: 'two' }, make('button', { class: 'soft', type: 'button', onclick: undo }, 'Undo'), make('button', { class: 'soft main', type: 'button', onclick: look }, fresh.length ? 'Show my notes' : 'Open it')));
    room.inside.replaceChildren(page);
    move(page, [{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'none' }], smooth);
  }
  return { open() { home(); room.open(); } };
}
