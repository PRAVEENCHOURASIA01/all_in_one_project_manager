import * as planner from './planner.js';
import * as dates from './dates.js';
import { layout, plan, clampStart, toTime, SNAP } from './time.js';
import { move, lively, calm, shake } from './motion.js';
import { $, make, icon, round, fill, write } from './page.js';

const SIZE = .8;
const { minutesOf, showSpan, showTime, showLong } = dates;
const minutesNow = () => { const at = new Date(); return at.getHours() * 60 + at.getMinutes(); };

export function timeline({ now, turn, lift, openPop, closePop, openTask, toast, readTask }) {
  let day = '', placed = '';
  const title = make('h2'), told = make('p', { role: 'status' });
  const lines = Array.from({ length: 24 }, (_, hour) => make('i', { class: 'hour', style: `top:${hour * 60 * SIZE}px` }, make('small', {}, hour ? showTime(`${toTime(hour * 60)}`).replace(':00', '') : '')));
  const line = make('div', { class: 'at-now', 'aria-hidden': 'true' }, make('i')), slot = make('div', { class: 'slot', hidden: true }, make('b'), make('small')), blocks = make('div', { class: 'blocks' });
  const sheet = make('div', { class: 'sheet-of-hours', style: `height:${1440 * SIZE}px`, 'data-hours': 'true' }, ...lines, blocks, line, slot);
  const area = make('div', { class: 'hours-scroll' }, sheet);
  const root = make('div', { class: 'hours' }, make('header', {}, make('div', {}, title, told), round('left', 'Day before', () => turn(-1)), round('right', 'Day after', () => turn(1))), area);

  const at = y => (y - sheet.getBoundingClientRect().top) / SIZE;

  sheet.addEventListener('click', event => {
    if (event.target.closest('.block')) return;
    const start = clampStart(at(event.clientY) - SNAP / 2);
    addAt(start);
  });

  function addAt(start) {
    const time = toTime(start), input = make('input', { placeholder: 'What is it?', 'aria-label': `Add at ${showTime(time)}` });
    ghost(start, 60, '');
    const form = make('form', { onsubmit: event => {
      event.preventDefault();
      const got = readTask(input.value, day);
      if (!got.text) return shake(form);
      closePop();
      planner.addItem({ ...got, time: got.time || time, length: got.length || 60 });
      if (got.day !== day) toast(`Added to ${dates.nameDay(got.day, now())}`);
    } }, icon('plus'), input);
    openPop(slot, make('div', { class: 'pop dayroom' }, make('h2', {}, `${dates.nameDay(day, now())}, ${showTime(time)}`), form), undefined, away);
    input.focus({ preventScroll: true });
  }

  function ghost(start, length, text) {
    slot.hidden = false;
    slot.style.top = `${start * SIZE}px`;
    slot.style.height = `${Math.max(24, Math.min(1440 - start, length || 30) * SIZE)}px`;
    slot.classList.toggle('short', (length || 30) < 45);
    write($('b', slot), text);
    write($('small', slot), showSpan(toTime(start), length));
  }
  const away = () => { slot.hidden = true; };

  function stretch(event, id, element) {
    event.preventDefault();
    event.stopPropagation();
    closePop();
    const item = planner.item(id), start = minutesOf(item.time);
    let length = item.length;
    const onMove = moved => {
      length = Math.max(SNAP, Math.min(1440 - start, Math.round((at(moved.clientY) - start) / SNAP) * SNAP));
      element.style.height = `${Math.max(24, length * SIZE)}px`;
      element.classList.add('stretching');
      element.classList.toggle('short', length < 45);
      write($('small', element), showSpan(item.time, length));
    };
    const end = keep => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onCancel);
      removeEventListener('keydown', onKey, true);
      const swallow = click => { click.stopPropagation(); click.preventDefault(); };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', swallow, true), 50);
      element.classList.remove('stretching');
      if (keep && length !== item.length) planner.editItem(id, { length });
      else update(day);
    };
    const onUp = () => end(true), onCancel = () => end(false), onKey = key => { if (key.key === 'Escape') { key.stopPropagation(); end(false); } };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onCancel);
    addEventListener('keydown', onKey, true);
  }

  function block({ item }) {
    const id = item.id, element = make('div', { class: 'block', 'data-gone': 'quiet' },
      make('button', { type: 'button', onclick: event => openTask(item.of ?? id, event.currentTarget.parentElement), onkeydown: event => {
        const way = { ArrowUp: -1, ArrowDown: 1 }[event.key], own = planner.item(id);
        if (!way || !own || own.done) return;
        event.preventDefault();
        if (event.shiftKey) planner.editItem(id, { length: Math.max(SNAP, Math.min(1440 - minutesOf(own.time), (own.length || 30) + way * SNAP)) });
        else planner.editItem(id, { time: toTime(clampStart(minutesOf(own.time) + way * SNAP)) });
      } }, make('b'), make('small')));
    if (item.of) return element;
    element.append(make('i', { class: 'edge', onpointerdown: event => event.button || planner.item(id)?.done || stretch(event, id, element) }));
    element.addEventListener('pointerdown', event => { if (!planner.item(id)?.done) lift(event, id, element); });
    return element;
  }

  function dress(element, { item, from, to, column, columns }) {
    if (element.classList.contains('stretching')) return;
    Object.assign(element.style, { top: `${from * SIZE}px`, height: `${(to - from) * SIZE - 1}px`, left: `${column / columns * 100}%`, width: `calc(${100 / columns}% - 3px)` });
    element.classList.toggle('short', to - from < 45);
    element.classList.toggle('done', !!item.done);
    element.classList.toggle('echo', !!item.of);
    element.classList.toggle('open', !item.length);
    element.classList.toggle('live', !item.done && planner.goingOn(item, minutesNow(), now()));
    write($('b', element), item.text);
    write($('small', element), showSpan(item.time, item.length));
    element.title = `${item.text}, ${showSpan(item.time, item.length)}`;
    element.firstElementChild.setAttribute('aria-label', `${element.title}${item.done ? ', done' : ''}`);
  }

  function update(shown) {
    const fresh = shown !== day;
    day = shown;
    const today = day === now(), items = planner.onDay(day, now()), all = layout(items), { minutes, clashes } = plan(items);
    write(title, dates.nameDay(day, now()));
    const words = [minutes ? `${showLong(minutes)} planned` : 'Drag tasks here to plan', clashes ? `${clashes} ${clashes === 1 ? 'clash' : 'clashes'}` : minutes > 600 ? 'a very full day' : ''].filter(Boolean).join(', ');
    write(told, words);
    told.classList.toggle('full', !!clashes || minutes > 600);
    fill(blocks, all, b => `h:${b.item.id}`, block, dress);
    line.hidden = !today;
    line.style.top = `${minutesNow() * SIZE}px`;
    if (fresh || placed !== day) queueMicrotask(() => {
      if (!area.clientHeight) return;
      placed = day;
      area.scrollTop = Math.max(0, (today ? minutesNow() - 60 : (all[0]?.from ?? 540) - 30) * SIZE);
    });
  }

  return {
    root, update,
    home: () => { placed = ''; },
    aim(y, item, grab) {
      const box = area.getBoundingClientRect(), roll = y < box.top + 26 ? -6 : y > box.bottom - 26 ? 6 : 0;
      if (roll) area.scrollTop += roll;
      const length = item.length || (item.time ? 0 : 60), start = clampStart(at(y - grab));
      ghost(start, length, item.text);
      return { day, time: toTime(start), length, rolling: !!roll };
    },
    away,
    landed(id) {
      const element = [...blocks.children].find(b => b.dataset.key === `h:${id}`);
      if (element && !calm()) move(element, [{ transform: 'scale(1.05)' }, { transform: 'none' }], lively);
      return element;
    },
  };
}
