import * as planner from './planner.js';
import { make, icon, round, fill, write } from './page.js';
import { move, lively, quick } from './motion.js';
import { today, toDate, longDate, weekday, showTime } from './dates.js';
import { nameOf, short } from './names.js';
import { gist } from './marks.js';

export const BUILT = [
  { id: 'class', title: 'Class notes', icon: 'page', about: 'Main ideas, new words, questions', text: '**Date:** {{date}}\n**Topic:** \n\n## Main ideas\n- \n\n## New words\n- \n\n## Questions I still have\n- [ ] \n\n## In my own words\n' },
  { id: 'exam', title: 'Exam plan', icon: 'day', about: 'What to study and what is left', text: '**Exam day:** \n**Marks I want:** \n\n## What to study\n| Topic | Read | Practised | How sure (out of 10) |\n| --- | --- | --- | --- |\n|  |  |  |  |\n|  |  |  |  |\n|  |  |  |  |\n\n## Plan\n- [ ] Read every topic once\n- [ ] Do two old papers with a clock\n- [ ] Go back to the weak topics\n- [ ] Pack pens and the hall ticket the night before\n\n## Things I keep forgetting\n- ' },
  { id: 'essay', title: 'Essay plan', icon: 'pen', about: 'The question, points and proof', text: '**Question:** \n**Hand in by:** \n\n## My answer in one line\n\n## Points\n| Point | Proof or example | From |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n|  |  |  |\n\n## Beginning\n\n## Ending\n\n## Where I read it\n- ' },
  { id: 'lab', title: 'Lab report', icon: 'chart', about: 'Aim, steps, results', text: '**Date:** {{date}}\n**With:** \n\n## Aim\n\n## What I used\n- \n\n## What I did\n1. \n\n## Results\n| Try | Measured | Unit |\n| --- | --- | --- |\n| 1 |  |  |\n| 2 |  |  |\n| 3 |  |  |\n\n## What it shows\n\n## What could be wrong\n' },
  { id: 'book', title: 'Reading notes', icon: 'book', about: 'What a book or chapter says', text: '**Book or article:** \n**Written by:** \n\n## What it says\n- \n\n## Lines worth keeping\n> \n\n## What I think\n' },
  { id: 'project', title: 'Project', icon: 'list', about: 'The goal, steps and people', text: '**Goal:** \n**Finish by:** \n\n## Steps\n- [ ] \n\n## People\n- \n\n## Notes\n' },
];

export const fillIn = (text, { title = '', day = today(), time = new Date().toTimeString().slice(0, 5) } = {}) => text.replace(/\{\{\s*(date|time|title|day)\s*(?::[^{}\n]*)?\}\}/gi, (all, what) => ({ date: /:/.test(all) ? day : `${longDate(day)} ${toDate(day).getFullYear()}`, day: weekday(day), time: showTime(time), title })[what.toLowerCase()]);

const WALL = { id: 'wall', title: 'Whiteboard', icon: 'wall', about: 'Cards, pictures and lines on a big page' };

export function patterns({ toast, openNote }) {
  function use(note, from) {
    const files = note.files, text = fillIn(from.text, { title: note.title, day: note.day || today() });
    planner.editNote(note.id, { text, files: [...files, ...(from.files ?? []).filter(file => !files.some(old => old.path === file.path))] });
    toast(`Started from “${short(from.title || nameOf(from), 30)}”`, 'Undo', () => planner.note(note.id) && planner.editNote(note.id, { text: '', files }));
  }
  function starts(area, note) {
    if (!area.children.length) area.append(make('h2', {}, 'Or start from a template'), make('div', { class: 'start-cards' }));
    fill(area.lastElementChild, [...planner.patterns(), ...BUILT, ...note.day ? [] : [WALL]], from => `s:${from.id}`, from => {
      const card = make('div', { class: 'start' }, make('button', { type: 'button', onclick: async () => {
        await move(card, [{ transform: 'none' }, { transform: 'scale(.94)' }, { transform: 'none' }], quick).finished;
        const now = shown.get(area), page = area.closest('.note-page');
        if (from.id === WALL.id) return planner.editNote(now.id, { kind: 'board' });
        use(now, planner.note(from.id) ?? from);
        page.querySelectorAll('.sheet-of-words > *').forEach((line, n) => n < 24 && move(line, [{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], lively, { delay: n * 22, fill: 'backwards' }));
        if (!now.day) page.querySelector('.title').focus({ preventScroll: true });
      } }, icon(from.icon ?? 'template'), make('span', {}, make('b'), make('small'))), !from.icon && round('pen', 'Change this template', () => openNote(from.id)));
      return card;
    }, (card, from) => { write(card.querySelector('b'), from.title || nameOf(from)); write(card.querySelector('small'), from.about ?? (short(gist(from.text), 44) || 'Your template')); });
    shown.set(area, note);
  }
  const shown = new WeakMap();
  function make_(note) {
    const made = planner.addNote([...note.files], { title: nameOf(note), text: note.text, pattern: true });
    toast(`“${short(nameOf(note), 28)}” is a template now. Every new note offers it.`, 'Change it', () => openNote(made.id));
  }
  const begin = from => openNote(planner.addNote([...from.files], { text: fillIn(from.text) }).id);
  return { starts, make: make_, begin };
}
