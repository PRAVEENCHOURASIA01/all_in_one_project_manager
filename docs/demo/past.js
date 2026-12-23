import * as planner from './planner.js';
import * as backend from './backend.js';
import { panel, sure } from './panel.js';
import { make, icon, round, fill, write } from './page.js';
import { glide, move, smooth, wait } from './motion.js';
import { read, writeOut } from './marks.js';
import { glance } from './glance.js';
import { mini } from './mini.js';
import { readWall } from './board.js';
import { nameOf, short, count } from './names.js';
import { language, toDay, today, daysBetween, nameDay } from './dates.js';

const KEPT_DAYS = 30;
const clock = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' });
export const whenWas = time => { const date = new Date(time), day = toDay(date); return `${day === today() ? 'Today' : nameDay(day)}, ${clock.format(date)}`; };
export const daysLeft = (gone, now = Date.now()) => Math.max(1, KEPT_DAYS - Math.floor((now - gone) / 864e5));

export function trash({ toast, openNote }) {
  const room = panel('trash', 'Trash'), list = make('ul', { class: 'history' }), none = make('p', { class: 'hint' }, icon('bin'), make('span', {}, 'Nothing here. Notes you delete wait here for 30 days, so you can change your mind.'));
  const all = sure(make('button', { class: 'soft', type: 'button' }, 'Empty the trash'), () => `Delete ${count(planner.goneNotes().length, 'note')} for good?`, () => erase(planner.goneNotes().map(note => note.id)));
  room.tools.append(all);
  room.inside.append(none, list);
  function erase(ids) {
    glide(list, () => { planner.eraseNotes(ids); draw(); });
    toast(ids.length > 1 ? 'The trash is empty' : 'Deleted for good');
  }
  function draw() {
    const gone = planner.goneNotes();
    none.hidden = !!gone.length;
    all.hidden = !gone.length;
    fill(list, gone, note => `t:${note.id}`, note => make('li', {}, make('div', {}, make('b'), make('small')),
      make('button', { class: 'soft', type: 'button', onclick: () => {
        glide(list, () => { planner.returnNote(note.id); draw(); });
        toast(`“${short(nameOf(planner.note(note.id)), 32)}” is back`, 'Open it', () => { room.close(); openNote(note.id); });
      } }, 'Bring back'),
      sure(make('button', { class: 'soft', type: 'button' }, 'Delete'), () => 'For good?', () => erase([note.id]))), (row, note) => {
      write(row.querySelector('b'), nameOf(note));
      write(row.querySelector('small'), `Deleted ${daysBetween(toDay(new Date(note.gone)), today()) ? nameDay(toDay(new Date(note.gone))).toLowerCase().replace(/^(on )?/, '') : 'today'}, stays ${count(daysLeft(note.gone), 'more day')}`);
    });
  }
  return { open() { draw(); room.open(); }, draw: () => room.element.open && draw() };
}

export function past({ toast }) {
  const room = panel('past', 'Older versions', { wide: true }), list = make('div', { class: 'past-list', role: 'listbox', 'aria-label': 'Older versions' }), page = make('div', { class: 'past-page' }), foot = make('footer', {}, make('small'), make('button', { class: 'soft main', type: 'button', onclick: () => back() }, 'Bring this one back'));
  const none = make('p', { class: 'hint' }, icon('clock'), make('span', {}, 'No older versions yet. While you write, Upfront keeps one every few minutes, so you can always go back.'));
  room.inside.append(none, make('div', { class: 'past' }, list, make('div', { class: 'past-side' }, page, foot)));
  let id = '', on = 0, text = '', turn = 0;
  async function show(when) {
    const mine = ++turn, got = await backend.version(id, when).catch(error => toast(error.message));
    if (mine !== turn || got === undefined) return;
    on = when;
    text = got;
    for (const row of list.children) row.setAttribute('aria-selected', String(row.value === String(when)));
    const marks = planner.note(id).kind === 'board' ? drawWall(got) : drawWords(got);
    page.scrollTop = 0;
    move(page, [{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], smooth);
    const many = marks.filter(Boolean).length;
    write(foot.firstElementChild, many ? `${count(many, `marked ${planner.note(id).kind === 'board' ? 'card' : 'line'}`)} ${many === 1 ? 'is' : 'are'} not there now` : 'Nothing here that you do not have now');
  }
  function drawWords(got) {
    const now = new Set(read(planner.note(id).text).map(part => writeOut([{ ...part, raw: undefined }]).trim())), blocks = read(got), marks = blocks.map(part => { const line = writeOut([{ ...part, raw: undefined }]).trim(); return line && !now.has(line); });
    page.replaceChildren(...glance(blocks, marks));
    return marks;
  }
  function drawWall(got) {
    const sign = node => JSON.stringify([node.text, node.label, node.file, node.url]), now = new Set(readWall(planner.note(id).text).nodes.map(sign)), gone = new Set(readWall(got).nodes.filter(node => !now.has(sign(node))).map(node => node.id));
    page.replaceChildren(...[mini(got, gone)].filter(Boolean));
    return [...gone];
  }
  async function back() {
    const note = planner.note(id), before = note.text, mine = id;
    if (before === text) return room.close();
    await backend.keepVersion(id).catch(() => {});
    planner.editNote(mine, { text });
    room.close();
    toast('That version is back. What you had is kept as an older version too.', 'Undo', () => planner.note(mine) && planner.editNote(mine, { text: before }));
  }
  return {
    async open(note) {
      id = note.id;
      await wait(60);
      const all = (await backend.versions(id).catch(() => [])) ?? [];
      none.hidden = !!all.length;
      none.nextElementSibling.hidden = !all.length;
      write(room.heading, all.length ? `Older versions of “${short(nameOf(note), 26)}”` : 'Older versions');
      list.replaceChildren(...all.map(({ when }) => make('button', { type: 'button', role: 'option', value: when, onclick: () => on !== when && show(when) }, whenWas(when))));
      room.open();
      if (all.length) show(all[0].when);
    },
  };
}
