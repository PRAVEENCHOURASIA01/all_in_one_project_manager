import * as planner from './planner.js';
import * as dates from './dates.js';
import { charts, showAmount } from './numbers.js';
import { glide, move, smooth, bump } from './motion.js';
import { $, make, icon, round, fill, write, tick } from './page.js';
import { rain } from './live.js';
import { cover } from './cover.js';

const { addDays, nameDay, showTime } = dates;
const minutesNow = () => { const at = new Date(); return at.getHours() * 60 + at.getMinutes(); };
export const isEvening = () => new Date().getHours() >= 18;

export function sort(now) {
  const open = planner.toDo(now, now).filter(i => !i.done), ahead = i => i.time && i.day === now && planner.minutesOf(i) + i.length > minutesNow();
  return { done: planner.finished(now, now).filter(i => i.done === now), later: open.filter(ahead), left: open.filter(i => !ahead(i)) };
}

export function evening({ now, keep, toast, chooseWhen, check, drop }) {
  let page;
  const next = () => addDays(now(), 1);

  const shift = item => item.repeat ? planner.skip(item.id) : planner.editItem(item.id, { day: next(), time: item.day < now() ? '' : item.time });
  const back = before => () => before.forEach(old => planner.item(old.id) && planner.editItem(old.id, { day: old.day, time: old.time }));

  function moveOne(id) {
    const before = planner.item(id), after = shift(before);
    toast(`Moved to ${nameDay(after.day, now())}`, 'Undo', back([before]));
  }
  function moveAll() {
    const { left } = sort(now()), before = left.map(i => planner.item(i.id));
    before.forEach(shift);
    toast(`Moved ${before.length} ${before.length === 1 ? 'task' : 'tasks'}`, 'Undo', back(before));
  }

  function row(item) {
    const id = item.id, element = make('li', { class: 'item' }, make('div', { class: 'line' }, tick(false, () => check(id, element)), make('div', { class: 'words' }, make('span')), make('small'),
      make('button', { class: 'soft', type: 'button', onclick: () => moveOne(id) }), round('day', 'Pick a day', event => chooseWhen(id, event.currentTarget)), round('close', 'Remove', () => drop(id))));
    return element;
  }

  function open() {
    const title = make('h1', { id: 'evening-title' }), under = make('p'), numbers = make('div', { class: 'numbers' });
    const did = make('ul', { class: 'did' }), list = make('ul', { class: 'tasks' }), rest = make('ul', { class: 'did later' }), ahead = make('p', { class: 'next-day' });
    const all = make('button', { class: 'soft', type: 'button', onclick: moveAll }), headLeft = make('h2', {}, 'Not done yet'), headLater = make('h2', {}, 'Still to come tonight');
    const finish = make('button', { class: 'soft main', type: 'button', onclick: () => { const clean = !sort(now()).left.length; keep({ wrapped: now() }); page.away(); refresh(now()); if (clean) rain(); toast('Good night. Tomorrow is ready for you.'); } }, icon('moon'), 'Good night');
    const root = make('div', { class: 'room evening-room', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'evening-title' }, round('close', 'Close', () => page.away()),
      make('div', { class: 'middle wide' }, make('header', {}, make('i', { class: 'moon' }, icon('moon')), make('div', {}, title, under)), numbers, did, make('div', { class: 'split' }, headLeft, all), list, headLater, rest, ahead, make('div', { class: 'acts' }, finish)));
    const update = () => {
      const { done, later, left } = sort(now()), name = planner.settings.name;
      write(title, name ? `Good evening, ${name}` : 'Good evening');
      write(under, done.length ? `You finished ${done.length} ${done.length === 1 ? 'thing' : 'things'} today.` : 'Let’s get tomorrow ready.');
      const counted = charts(planner.allNumbers().filter(n => n.day === now()));
      fill(numbers, counted, c => `w:${c.key}`, () => make('div', { class: 'tile', 'data-still': true }, make('small'), make('b')), (card, c) => {
        write($('small', card), c.name);
        write($('b', card), showAmount(c.level ? c.entries.at(-1).amount : c.entries.reduce((sum, e) => sum + e.amount, 0), c.unit));
      });
      numbers.hidden = !counted.length;
      const shown = done.slice(0, 6), more = done.length - shown.length;
      fill(did, more ? [...shown, { id: 'more', text: `and ${more} more` }] : shown, i => `d:${i.id}`, i => make('li', { 'data-still': true }, i.id === 'more' ? '' : icon('tick'), make('span')), (element, i) => write($('span', element), i.text));
      did.hidden = !done.length;
      headLeft.parentElement.hidden = !left.length;
      all.hidden = left.length < 2;
      write(all, `Move all ${left.length} to tomorrow`);
      fill(list, left, i => `v:${i.id}`, row, (element, i) => {
        write($('.words span', element), i.text);
        const days = i.day < now() ? `from ${nameDay(i.day, now())}` : '';
        write($('small', element), days);
        write($('.soft', element), i.repeat ? 'Skip today' : 'Tomorrow');
        element.firstElementChild.firstElementChild.setAttribute('aria-label', i.text);
      });
      list.hidden = !left.length;
      headLater.hidden = rest.hidden = !later.length;
      fill(rest, later, i => `z:${i.id}`, () => make('li', { 'data-still': true }, icon('clock'), make('span')), (element, i) => write($('span', element), `${i.text}, ${showTime(i.time)}`));
      const coming = planner.toDo(next(), now()), first = coming.find(i => i.time);
      write(ahead, coming.length ? `Tomorrow: ${coming.length} ${coming.length === 1 ? 'thing' : 'things'}${first ? `, starting with ${first.text} at ${showTime(first.time)}` : ''}.` : 'Tomorrow is free so far.');
    };
    update();
    page = { ...cover(root, { leave: () => { page = undefined; } }), update, root };
    move($('.middle', root), [{ opacity: 0, transform: 'translateY(30px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
    finish.focus({ preventScroll: true });
  }

  const card = make('button', { class: 'evening tile', type: 'button', onclick: open }, make('i', { class: 'moon' }, icon('moon')), make('span', {}, make('b', {}, 'Wrap up your day'), make('small')), icon('right'));
  function refresh(day) {
    if (page) glide(page.root, page.update);
    const { done, left, later } = sort(now()), before = card.hidden;
    card.hidden = day !== now() || !isEvening() || planner.settings.wrapped === now() || !done.length && !left.length && !later.length;
    if (card.hidden) return;
    write($('small', card), [done.length && `${done.length} done`, left.length && `${left.length} to sort out`].filter(Boolean).join(', ') || 'Take a look at tomorrow');
    if (before) bump($('.moon', card));
  }
  card.hidden = true;
  return { card, refresh, open };
}
