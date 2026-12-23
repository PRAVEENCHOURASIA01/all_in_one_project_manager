import * as planner from './planner.js';
import { toDay, today } from './dates.js';
import { running, spent, left, pause, resume, endOf, digits, NOTHING } from './time.js';
import { showAmount } from './numbers.js';
import { move, fly, bump, smooth, lively } from './motion.js';
import { $, make, icon, round, write } from './page.js';
import { tank, burst } from './live.js';
import { cover } from './cover.js';
import { stepList } from './steps.js';
import { chime } from './remind.js';

const GOALS = [15, 25, 45, 60], WAYS = ['Studied', 'Worked', 'Focused'];

export function focusTimer({ keep, complete, toast, showChart, changed }) {
  const tile = $('#timing');
  let room, over, clock;
  const state = () => planner.settings.focus;
  const set = focus => keep({ focus });

  tile.append(make('button', { class: 'round', type: 'button', onclick: () => toggle() }, icon('pause')), make('button', { type: 'button', class: 'about', title: 'Open the timer', onclick: () => open() }, make('small'), make('b')));

  function record(at = Date.now(), day = today()) {
    const focus = state(), minutes = Math.round(spent(focus, at) / 60000);
    if (!minutes) return 0;
    planner.addNumber({ name: planner.settings.countAs, unit: 'min', amount: minutes, about: focus.text.slice(0, 60), day });
    return minutes;
  }

  function start(id, from) {
    const item = planner.item(id), focus = state();
    if (!item) return;
    over = undefined;
    if (running(focus)) {
      if (focus.item === id) return open();
      record();
    }
    const goal = item.length ? Math.min(180, item.length) : planner.settings.goal;
    set({ item: id, text: item.text, goal, since: Date.now(), kept: 0 });
    beat();
    open(from);
  }

  function toggle() {
    const focus = state();
    if (!running(focus)) return;
    set(focus.since ? pause(focus) : resume(focus));
    beat();
  }

  function stop() {
    const minutes = record(), { countAs } = planner.settings;
    set({ ...NOTHING });
    shut();
    beat();
    if (minutes) toast(`${showAmount(minutes, 'min')} added to ${countAs}`, 'Show', showChart);
    else toast('Less than a minute, so it was not counted');
  }

  function ended() {
    const focus = state();
    if (!running(focus) || !focus.since || left(focus) > 0) return;
    const at = endOf(focus), late = Date.now() - at > 120000, minutes = record(at, toDay(new Date(at)));
    set({ ...NOTHING });
    over = { ...focus, minutes };
    beat();
    if (late) { over = undefined; shut(); return toast(`${showAmount(minutes, 'min')} added to ${planner.settings.countAs}`, 'Show', showChart); }
    chime();
    if (!room) open();
    room.pool.fill(1);
    const spot = room.pool.element.getBoundingClientRect();
    burst(spot.left + spot.width / 2, spot.top + spot.height / 2, 26);
    move(room.pool.element, [{ transform: 'none' }, { transform: 'scale(1.09)', offset: .35 }, { transform: 'none' }], lively);
  }

  function more(minutes) {
    const { item, text } = over;
    over = undefined;
    set({ item, text, goal: minutes, since: Date.now(), kept: 0 });
    beat();
  }

  function done() {
    const id = over?.item ?? state().item;
    if (running(state())) stop(); else { over = undefined; shut(); beat(); }
    if (planner.item(id) && !planner.item(id).done) complete(id);
  }

  function build() {
    const pool = tank(230, { low: .02 });
    const inks = [make('span'), make('span', { class: 'wet' })];
    pool.element.append(...inks);
    const title = make('h1', { id: 'room-title' }), under = make('p', { role: 'status' });
    const goals = make('div', { class: 'choice', role: 'radiogroup', 'aria-label': 'How long' });
    const ways = make('div', { class: 'choice', role: 'radiogroup', 'aria-label': 'Count it as' }, WAYS.map(name => make('button', { type: 'button', role: 'radio', value: name, onclick: () => { keep({ countAs: name }); draw(); } }, name)));
    const main = make('button', { class: 'soft main', type: 'button', onclick: () => over ? done() : toggle() }), second = make('button', { class: 'soft', type: 'button', onclick: () => over ? more(5) : done() }), third = make('button', { class: 'soft', type: 'button', onclick: () => { if (!over) return stop(); over = undefined; shut(); beat(); } });
    const steps = make('div', { class: 'room-steps' });
    const root = make('div', { class: 'room', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'room-title' },
      round('shrink', 'Make it small', () => shut()),
      make('div', { class: 'middle' }, title, under, pool.element, goals, steps, make('div', { class: 'acts' }, main, second, third), make('label', { class: 'counts' }, make('span', {}, 'Count the time as'), ways)));
    return { root, pool, inks, title, under, goals, ways, main, second, third, steps };
  }

  function open(from) {
    if (room || !running(state()) && !over) return;
    room = build();
    const { item } = over ?? state();
    if (planner.item(item)?.steps.length) { room.list = stepList(item, { mark: 'q' }); room.steps.append(room.list.root); }
    room.cover = cover(room.root, { leave: () => { room.pool.end(); room = undefined; beat(); } });
    draw();
    const to = room.pool.element.getBoundingClientRect(), start = from ?? (tile.hidden ? undefined : tile.getBoundingClientRect());
    move(room.pool.element, [{ transform: start ? `translate(${start.left + start.width / 2 - to.left - to.width / 2}px, ${start.top + start.height / 2 - to.top - to.height / 2}px) scale(.12)` : 'scale(.8)', opacity: .3 }, { transform: 'none', opacity: 1 }], smooth);
    [room.title, room.under, room.goals, room.steps, room.main.parentElement, room.ways.parentElement].forEach((part, i) => move(part, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], smooth, { delay: 60 + i * 35 }));
    room.main.focus({ preventScroll: true });
  }

  function shut() {
    if (!room) return;
    const at = room.pool.element.getBoundingClientRect(), keeps = running(state());
    room.cover.away();
    if (keeps) { fly(make('div', {}, digits(left(state()))), at, tile.getBoundingClientRect()).then(() => bump(tile)); }
  }

  function draw() {
    const focus = over ?? state(), on = running(focus);
    if (over && room) { room.pool.fill(1); }
    const rest = over ? 0 : on ? left(focus) : 0, part = on ? 1 - rest / (focus.goal * 60000) : 0;
    tile.hidden = !running(state());
    $('#ahead').classList.toggle('busy', !tile.hidden);
    if (!tile.hidden) {
      const { since } = focus;
      tile.style.setProperty('--part', part);
      tile.classList.toggle('still', !since);
      write($('small', tile), since ? `${digits(rest)} left` : `Paused, ${digits(rest)} left`);
      write($('b', tile), focus.text);
      const button = tile.firstElementChild, name = since ? 'pause' : 'play';
      $('use', button).setAttribute('href', `#${name}`);
      button.title = since ? 'Pause' : 'Go on';
      button.setAttribute('aria-label', button.title);
    }
    if (!room) return;
    const { pool, inks, title, under, goals, ways, main, second, third } = room;
    room.root.classList.toggle('ended', !!over);
    room.root.classList.toggle('still', !over && !focus.since);
    write(title, over ? 'Time’s up' : focus.text);
    write(under, over ? `${focus.minutes ? `${showAmount(focus.minutes, 'min')} added to ${planner.settings.countAs}` : focus.text}` : focus.since ? 'One thing at a time' : 'Paused');
    if (!over) pool.fill(part);
    const shown = over ? digits(focus.goal * 60000) : digits(rest);
    pool.element.classList.toggle('hours-long', shown.length > 5);
    for (const ink of inks) write(ink, shown);
    inks[1].style.clipPath = `inset(${(1 - pool.shown(over ? 1 : part)) * 100}% 0 0 0)`;
    const options = [...new Set([...GOALS, focus.goal])].sort((a, b) => a - b);
    if (goals.dataset.said !== options.join()) {
      goals.dataset.said = options.join();
      goals.replaceChildren(...options.map(minutes => make('button', { type: 'button', role: 'radio', value: String(minutes), onclick: () => {
        const now = state();
        if (minutes * 60000 <= spent(now)) return toast('You are already past that');
        keep({ goal: minutes, focus: { ...now, goal: minutes } });
        beat();
      } }, `${minutes} min`)));
    }
    goals.hidden = !!over;
    for (const button of goals.children) button.setAttribute('aria-checked', String(Number(button.value) === focus.goal));
    for (const button of ways.children) button.setAttribute('aria-checked', String(button.value === planner.settings.countAs));
    ways.parentElement.hidden = !!over;
    const known = planner.item(focus.item), open = known && !known.done;
    write(main, over ? open ? 'Done with it' : 'Close' : focus.since ? 'Pause' : 'Go on');
    write(second, over ? '5 more minutes' : 'Finish the task');
    second.hidden = !over && !open;
    write(third, over ? 'Stop here' : 'Stop');
    third.hidden = !!over && !open;
    if (known && room.list) room.list.update(known);
  }

  function beat() {
    clearTimeout(clock);
    ended();
    draw();
    const focus = state();
    if (running(focus) && focus.since) clock = setTimeout(beat, Math.min(1000, left(focus) % 1000 + 15));
    changed();
  }

  return { start, stop, open, beat, item: () => running(state()) ? state().item : '' };
}
