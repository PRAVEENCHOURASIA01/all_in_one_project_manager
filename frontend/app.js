import * as planner from './planner.js';
import * as backend from './backend.js';
import * as dates from './dates.js';
import { glide, fly, bump, shake, reveal, move, wait, smooth, lively, quick, calm } from './motion.js';
import { $, make, icon, round, fill, write, tick, LOOKS, lookOf, onSystemLook } from './page.js';
import { light, tank, recolour, burst, rain } from './live.js';
import { hello, meet, corner } from './welcome.js';
import { understand as readTask, say, like, weekly, next as nextTime, falls, always } from './repeat.js';
import { readNumber, showAmount, keyOf } from './numbers.js';
import { chartsPage } from './charts.js';
import { finder } from './find.js';
import { remind, refresh as refreshReminders } from './remind.js';
import { ring, updateRing, stepList } from './steps.js';
import { timeline } from './timeline.js';
import { focusTimer } from './focus.js';
import { evening as eveningPage } from './evening.js';
import { covered } from './cover.js';

const { today, showTime, showSpan, showLong, nameDay } = dates;
let now = today();
let show = { view: 'day', day: now, month: now.slice(0, 7) };
let page = now.slice(0, 7);
let showDone = false;
const area = document.body, view = $('#view'), box = $('#box'), adding = $('#add');

const pages = {};

function render() {
  const { root, update } = pages[show.view];
  if (view.firstElementChild !== root) view.replaceChildren(root);
  document.body.classList.toggle('showing-month', show.view === 'month');
  update();
  bar();
  side();
  if (show.view !== 'month') rail();
  evening.refresh(show.view === 'day' ? show.day : '');
}

const redraw = from => glide(area, render, from);

function go(next, morph) {
  const before = show, change = { ...show, ...next };
  if (JSON.stringify(before) === JSON.stringify(change)) return;
  closePop();
  const same = before.view === change.view && change.view !== 'note', places = tabOrder(), way = Math.sign(places.indexOf(tabOf(change)) - places.indexOf(tabOf(before)));
  const turn = () => { show = change; if (change.view === 'day') page = change.day.slice(0, 7); view.scrollTop = 0; };
  if (morph && document.startViewTransition && !calm()) return reveal(() => { turn(); render(); });
  turn();
  if (same) return redraw();
  render();
  const { root } = pages[show.view];
  move(root, [{ opacity: 0, transform: `translateX(${(way || 1) * 34}px)` }, { opacity: 1, transform: 'none' }], smooth);
}

planner.onChange(({ kind, outside }) => {
  const gone = tabs.filter(id => !planner.note(id));
  if (gone.length) return gone.forEach(closeTab);
  if (kind === 'settings' || kind === 'all') { look(); settingsPage(); timer.beat(); }
  if (kind === 'notes' && !outside) return render();
  redraw(landing);
  refreshReminders(complete);
  pop?.update?.();
});
planner.onProblem(text => toast(text));
let landing;

const openSteps = new Set();
function toggleSteps(id) {
  const opens = !openSteps.has(id);
  opens ? openSteps.add(id) : openSteps.delete(id);
  redraw();
  if (opens) stepLists.get($(`[data-key="i:${id}"]`, view))?.focus();
}
const stepLists = new WeakMap();
const stepsDone = id => { const item = planner.item(id); if (item && !item.done) toast(`Every step is done: ${item.text.length > 32 ? `${item.text.slice(0, 31).trim()}…` : item.text}`, 'Finish the task', () => complete(id)); };

function taskRow(item, small) {
  const id = item.id;
  const row = make('li', { class: 'item' },
    make('div', { class: 'line' },
      tick(item.done, () => check(id, row)),
      make('div', { class: 'words', role: 'button', tabIndex: 0, 'aria-label': 'Edit', onclick: () => edit(id, row), onkeydown: event => { if (event.key === 'Enter') { event.preventDefault(); edit(id, row); } } }, make('span')),
      make('div', { class: 'tools' },
        !small && round('steps', 'Break it into steps', () => toggleSteps(id)),
        !small && round('play', 'Start a timer', event => timer.start(id, event.currentTarget.getBoundingClientRect())),
        !small && round('day', 'Move to another day', event => chooseWhen(id, event.currentTarget)),
        round('close', 'Remove', () => drop(id))),
      make('button', { class: 'when', type: 'button', title: 'Change the day or time', onclick: event => chooseWhen(id, event.currentTarget) })));
  $('.when', row).before(ring(() => small ? showTask(id) : toggleSteps(id)));
  if (!small) row.addEventListener('pointerdown', event => lift(event, id, row));
  return row;
}

function updateRow(row, item, place = '') {
  row.classList.toggle('done', !!item.done);
  row.classList.toggle('stepped', !!item.steps.length);
  row.classList.toggle('timing', timer.item() === item.id);
  updateRing($('.ring', row), item, openSteps.has(item.id));
  const check = $('.check', row), words = $('.words span', row), when = $('.when', row), late = planner.late(item, now) && !place;
  check.setAttribute('aria-checked', String(!!item.done));
  check.setAttribute('aria-label', item.text);
  if (words) write(words, item.text);
  const told = [late ? `from ${nameDay(item.day, now)}` : place === 'when' && !item.done ? nameDay(item.day, now) : '', item.time && !late ? showSpan(item.time, item.length) : item.length ? showLong(item.length) : ''].filter(Boolean).join(', ');
  const said = `${told}|${item.repeat}`;
  if (when.dataset.said !== said) {
    when.dataset.said = said;
    when.replaceChildren(...item.repeat ? [icon('repeat')] : [], told);
    when.title = item.repeat ? `${say(item.repeat)}. Click to change.` : 'Change the day or time';
    when.classList.toggle('bare', !told);
  }
  when.hidden = !told && !item.repeat;
  when.classList.toggle('left', late);
  when.classList.toggle('long', !item.time && !!item.length && !late);
  row.classList.toggle('dated', !when.hidden);
  if (!row.closest('.pop')) {
    const open = openSteps.has(item.id), have = $('.steps', row);
    if (open && !have) {
      const list = stepList(item.id, { allDone: () => stepsDone(item.id) });
      stepLists.set(row, list);
      $('.line', row).after(list.root);
      move(list.root, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], smooth);
    } else if (!open && have) have.remove();
    if (open) stepLists.get(row).update(item);
  }
  const old = !place && late && planner.daysLate(item, now) >= 3;
  if (!!$('.old', row) === old) return;
  if (!old) return $('.old', row).remove();
  row.append(make('div', { class: 'old' }, 'Still want to do this?',
    make('button', { class: 'soft', type: 'button', onclick: () => planner.editItem(item.id, { day: now, time: '' }) }, 'Yes, today'),
    make('button', { class: 'soft', type: 'button', onclick: event => chooseWhen(item.id, event.currentTarget) }, 'Pick a day'),
    item.repeat ? make('button', { class: 'soft', type: 'button', onclick: () => skip(item.id) }, 'Skip this time') : make('button', { class: 'soft', type: 'button', onclick: () => drop(item.id) }, 'No, drop it')));
}

function skip(id) {
  const before = planner.item(id), after = planner.skip(id);
  toast(`Skipped. Next one: ${nameDay(after.day, now)}`, 'Undo', () => planner.item(id) && planner.editItem(id, { day: before.day }));
}

function echoRow(item) {
  return make('li', { class: 'item echo' }, make('div', { class: 'line' }, make('span', { class: 'check' }, icon('repeat')),
    make('div', { class: 'words' }, make('span')), make('button', { class: 'when', type: 'button', onclick: event => chooseWhen(item.of, event.currentTarget) })));
}
function updateEcho(row, item) {
  write($('.words span', row), item.text);
  write($('.when', row), item.time ? showTime(item.time) : 'Repeats');
  $('.when', row).title = `${say(item.repeat)}. Click to change.`;
}
const anyRow = small => i => i.of ? echoRow(i) : taskRow(i, small);
const anyUpdate = place => (row, i) => i.of ? updateEcho(row, i) : updateRow(row, i, place);


async function check(id, row) {
  const item = planner.item(id);
  if (item.done) return planner.unfinish(id);
  const spot = $('.check i', row);
  bump(spot);
  sparkle(spot);
  complete(id);
}

async function complete(id) {
  if (!planner.item(id) || planner.item(id).done) return;
  if (timer.item() === id) timer.stop();
  const after = planner.finish(id);
  await wait(620);
  if (!planner.settling.has(id)) return;
  planner.settle(id);
  if (after.id !== id && !always(after.repeat)) toast(`Done. Next one: ${nameDay(after.day, now)}`, 'Undo', () => planner.item(id) && planner.unfinish(id));
  if (!planner.toDo(now).length && planner.finished(now).length) celebrate();
}

function drop(id) {
  const gone = planner.removeItem(id);
  toast(gone.repeat && !gone.done ? `Removed “${short(gone.text)}”. It won't come back.` : `Removed “${short(gone.text)}”`, 'Undo', () => planner.bringBack('items', gone));
}

const short = (text, length = 40) => text.length > length ? `${text.slice(0, length).trim()}…` : text;

function edit(id, row) {
  const words = $('.words', row), item = planner.item(id);
  if (!item || words.tagName === 'INPUT') return;
  const input = make('input', { class: 'words', value: item.text, 'aria-label': 'Task' });
  words.replaceWith(input);
  input.focus();
  let over = false;
  const finish = (save, again) => {
    if (over) return;
    over = true;
    input.replaceWith(words);
    const text = input.value.trim().replace(/\s+/g, ' ');
    if (save && text && text !== item.text) planner.editItem(id, { text });
    if (again) words.focus();
  };
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Enter') { event.preventDefault(); finish(true, true); }
    if (event.key === 'Escape') finish(false, true);
  });
}

function dayPage() {
  const title = make('h1'), under = make('p');
  const pool = tank();
  pool.element.append(icon('tick'));
  const back = make('button', { class: 'soft', type: 'button', onclick: () => go({ day: now }) }, 'Back to today');
  const open = make('ul', { class: 'tasks' }), done = make('ul', { class: 'tasks' });
  const fold = make('button', { class: 'fold', type: 'button', onclick: () => { showDone = !showDone; redraw(); } }, icon('right'), make('span'));
  const clear = make('div', { class: 'clear' });
  const root = make('div', {}, make('header', { class: 'top' }, pool.element, make('div', {}, title, under), back), evening.card, open, clear, fold, done);

  function update() {
    const { day } = show, list = planner.toDo(day, now), finished = planner.finished(day, now);
    const mine = list.filter(i => !i.of), ready = finished.length + mine.filter(i => i.done).length, all = finished.length + mine.length;
    write(title, nameDay(day, now));
    write(under, [`${dates.weekday(day)}, ${dates.longDate(day)}`, all ? `${ready} of ${all} done` : ''].filter(Boolean).join(' · '));
    pool.fill(all ? ready / all : 0);
    pool.element.classList.toggle('full', !!all && ready === all);
    back.hidden = day === now;
    fill(open, list, i => `i:${i.id}`, anyRow(), anyUpdate(day === now ? '' : 'day'));
    fold.hidden = !finished.length;
    write(fold.lastElementChild, `${finished.length} done`);
    fold.setAttribute('aria-expanded', String(showDone));
    fill(done, showDone ? finished : [], i => `i:${i.id}`, i => taskRow(i), (row, i) => updateRow(row, i, 'day'));
    emptyDay(clear, list.length, ready, day);
  }
  return { root, update };
}

function emptyDay(clear, left, ready, day) {
  const kind = left ? '' : !planner.allItems().length ? 'first' : ready ? 'finished' : 'free';
  if (clear.dataset.kind === kind) return;
  clear.dataset.kind = kind;
  clear.hidden = !kind;
  if (!kind) return clear.replaceChildren();
  const [title, text] = {
    first: ['What do you need to do?', 'Type it the way you would say it. Upfront works out the day and time.'],
    finished: ['All done', day === now ? 'Nothing left for today.' : 'Everything on this day is done.'],
    free: [day === now ? 'Nothing for today yet' : 'Nothing on this day', 'Type above to add something.'],
  }[kind];
  clear.replaceChildren(make('div', { class: 'art' }, icon(kind === 'finished' ? 'tick' : kind === 'first' ? 'list' : 'day')), make('h2', {}, title), make('p', {}, text));
  if (kind === 'first') {
    clear.append(make('div', { class: 'tries' }, ['Submit report Friday 5pm', 'Study physics 4pm for 2h', 'Dentist tomorrow 9:30am'].map(words =>
      make('button', { class: 'soft', type: 'button', onclick: () => typeOut(words) }, words))));
  }
}

function sparkle(element) {
  const at = element.getBoundingClientRect();
  burst(at.left + at.width / 2, at.top + at.height / 2);
}

function celebrate() {
  rain();
  if (show.view !== 'day') toast('All done for today');
  const art = $('.clear .art');
  if (art) move(art, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], lively);
}

const initials = () => dates.monthDays('2024-01').slice(0, 7).map(day => make('span', {}, dates.shortWeekday(day)));

function monthPage() {
  const title = make('h1'), squares = make('div', { class: 'month' });
  const root = make('div', { class: 'month-page' },
    make('header', { class: 'top' }, make('div', {}, title),
      make('button', { class: 'soft', type: 'button', onclick: () => turn(now.slice(0, 7)) }, 'This month'),
      round('left', 'Month before', () => turn(dates.addMonths(show.month, -1))),
      round('right', 'Month after', () => turn(dates.addMonths(show.month, 1)))),
    make('div', { class: 'week', 'aria-hidden': 'true' }, initials()), squares);

  function turn(month) {
    const way = Math.sign(month.localeCompare(show.month));
    if (!way) return;
    closePop();
    show = { ...show, month };
    render();
    move(squares, [{ opacity: 0, transform: `translateX(${way * 36}px)` }, { opacity: 1, transform: 'none' }], smooth);
  }

  function update() {
    write(title, dates.monthYear(`${show.month}-01`));
    const room = Math.max(1, Math.floor((squares.clientHeight / 6 - 36) / 22));
    dates.monthDays(show.month).forEach((day, i) => {
      const square = squares.children[i] ?? squares.appendChild(make('div', { class: 'square' },
        make('button', { type: 'button', onclick: event => openDay(event.currentTarget.parentElement.dataset.drop, event.currentTarget) }), make('b'), make('ul'), make('small')));
      const list = planner.onDay(day, now, true);
      square.dataset.drop = day;
      square.classList.toggle('other', !day.startsWith(show.month));
      square.classList.toggle('now', day === now);
      square.children[0].setAttribute('aria-label', `${dates.weekday(day)}, ${dates.longDate(day)}, ${list.length || 'no'} ${list.length === 1 ? 'task' : 'tasks'}`);
      write(square.children[1], String(Number(day.slice(8))));
      fill(square.children[2], list.slice(0, room), i => `m:${i.id}`, i => {
        const tag = make('li', { class: 'tag' });
        if (!i.of) tag.addEventListener('pointerdown', event => lift(event, i.id, tag));
        tag.addEventListener('click', () => openDay(tag.closest('.square').dataset.drop, tag.closest('.square').firstElementChild));
        return tag;
      }, (tag, i) => {
        write(tag, i.time ? `${showTime(i.time)} ${i.text}` : i.text);
        tag.className = `tag${i.time ? ' timed' : ''}${i.done ? ' done' : ''}${i.of ? ' echo' : ''}`;
        tag.title = i.repeat && !i.done ? `${i.text}. ${say(i.repeat)}` : i.text;
      });
      write(square.children[3], list.length > room ? `${list.length - room} more` : '');
    });
  }
  new ResizeObserver(() => show.view === 'month' && update()).observe(squares);
  return { root, update };
}

function openDay(day, anchor) {
  const list = make('ul'), input = make('input', { placeholder: 'Add to this day…', 'aria-label': `Add to ${nameDay(day, now)}` });
  const update = () => fill(list, planner.onDay(day, now), i => `p:${i.id}`, anyRow(true), anyUpdate('day'));
  const form = make('form', { onsubmit: event => {
    event.preventDefault();
    const got = readTask(input.value, { day });
    if (!got.text) return shake(form);
    input.value = '';
    planner.addItem(got);
    if (got.day !== day) toast(`Added to ${nameDay(got.day, now)}`);
  } }, icon('plus'), input);
  update();
  openPop(anchor, make('div', { class: 'pop dayroom' }, make('h2', {}, `${dates.weekday(day)}, ${dates.longDate(day)}`), list, form), update);
  input.focus({ preventScroll: true });
}

let tabs = [];
const tabOf = place => place.view === 'note' ? place.note : place.view;
const tabOrder = () => ['day', 'month', 'charts', ...tabs];
const keepTabs = () => { planner.settings.tabs = tabs; backend.setTabs(tabs).catch(problem); };

function turnTo(place) {
  if (place === 'day') go({ view: 'day', day: now });
  else if (place === 'month') go({ view: 'month', month: page }, true);
  else if (place === 'charts') { pages.charts.home(); go({ view: 'charts' }); }
  else go({ view: 'note', note: place });
}

function openNote(id) {
  if (!tabs.includes(id)) { tabs = [...tabs, id]; keepTabs(); }
  go({ view: 'note', note: id });
}

function closeTab(id) {
  const at = tabs.indexOf(id), open = show.view === 'note' && show.note === id;
  if (at < 0) return;
  const next = tabs[at + 1] ?? tabs[at - 1] ?? 'day';
  if (open && planner.note(id)) turnTo(next);
  tabs = tabs.filter(other => other !== id);
  keepTabs();
  if (open && !planner.note(id)) return turnTo(next);
  glide($('#tabs'), bar);
}

function bar() {
  const left = planner.toDo(now, now).filter(i => !i.done).length, count = $('#tab-day small'), before = count.textContent;
  write(count, left ? String(left) : '');
  if (before && left && before !== String(left)) bump(count);
  write($('.leaf'), String(Number(now.slice(8))));
  current($('#tab-day'), show.view === 'day');
  current($('#tab-month'), show.view === 'month');
  current($('#tab-charts'), show.view === 'charts');
  box.placeholder = show.view === 'charts' ? 'Try spent 450 food' : 'Add anything…';
  fill($('#open-notes'), tabs.map(planner.note).filter(Boolean), n => `t:${n.id}`, n => make('div', { class: 'tab paged', onauxclick: event => event.button === 1 && closeTab(n.id) },
    make('button', { type: 'button', onclick: () => openNote(n.id) }), make('i', { class: 'sheet' }), make('span'), round('close', 'Close tab', () => closeTab(n.id))), (tab, n) => {
    const name = nameOf(n);
    write($('span', tab), name);
    tab.firstElementChild.setAttribute('aria-label', name);
    tab.firstElementChild.title = name;
    current(tab, show.view === 'note' && show.note === n.id);
    current(tab.firstElementChild, show.view === 'note' && show.note === n.id);
  });
  slideSlab();
  upNext();
}

let slabAt;
const notesBar = $('#open-notes');
function edges() {
  notesBar.classList.toggle('before', notesBar.scrollLeft > 2);
  notesBar.classList.toggle('after', notesBar.scrollLeft + notesBar.clientWidth < notesBar.scrollWidth - 2);
}
function placeSlab(tab) {
  if (tab.parentElement !== notesBar) return { left: tab.offsetLeft, width: tab.offsetWidth };
  const low = notesBar.offsetLeft, high = low + notesBar.clientWidth, left = tab.offsetLeft - notesBar.scrollLeft;
  const start = Math.min(high, Math.max(low, left));
  return { left: start, width: Math.max(0, Math.min(high, left + tab.offsetWidth) - start) };
}
let slabTab;
function slideSlab() {
  const strip = $('#tabs'), tab = $('.tab[aria-current]', strip), slab = $('#slab');
  strip.classList.remove('packed');
  strip.classList.toggle('packed', notesBar.scrollWidth > notesBar.clientWidth + 1);
  if (tab && tab !== slabTab && tab.parentElement === notesBar) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  slabTab = tab;
  edges();
  if (!tab) return;
  const to = placeSlab(tab), from = slabAt;
  if (from?.left === to.left && from.width === to.width) return;
  slabAt = to;
  slab.style.left = `${to.left}px`;
  slab.style.width = `${to.width}px`;
  if (!from?.width) return;
  const box = ({ left, width }) => ({ left: `${left}px`, width: `${width}px` });
  const start = Math.min(from.left, to.left), end = Math.max(from.left + from.width, to.left + to.width);
  const far = Math.abs(from.left - to.left) > 8;
  move(slab, far ? [{ ...box(from), easing: 'cubic-bezier(.5, 0, .6, 1)' }, { ...box({ left: start, width: end - start }), offset: .3, easing: smooth.easing }, box(to)] : [box(from), box(to)], far ? { duration: smooth.duration + 90, easing: 'linear' } : smooth);
}
notesBar.addEventListener('scroll', () => {
  edges();
  const tab = $('.tab[aria-current]', notesBar);
  if (!tab) return;
  slabAt = placeSlab(tab);
  Object.assign($('#slab').style, { left: `${slabAt.left}px`, width: `${slabAt.width}px` });
}, { passive: true });
notesBar.addEventListener('wheel', event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) notesBar.scrollLeft += event.deltaY; }, { passive: true });
addEventListener('resize', () => { slabAt = undefined; slideSlab(); });

let nextShown = '';
function upNext() {
  const strip = $('#upnext'), clock = new Date(), item = planner.current(clock);
  const seen = !item || show.view === 'day' && show.day === now;
  if (!strip.firstChild) {
    strip.className = 'tile';
    strip.append(tick(false, () => { if (!nextShown) return; $('.check', strip).setAttribute('aria-checked', 'true'); check(nextShown, strip); }), make('button', { type: 'button', title: 'Show it in your list', onclick: () => go({ view: 'day', day: now }) }, make('small'), make('b')));
  }
  const was = strip.hidden;
  strip.hidden = seen;
  if (seen) { nextShown = ''; return; }
  if (planner.settling.has(nextShown)) return;
  const minutes = item.time && item.day === now ? planner.minutesOf(item) - clock.getHours() * 60 - clock.getMinutes() : undefined;
  const near = minutes !== undefined && minutes <= 60;
  $('.check', strip).setAttribute('aria-checked', 'false');
  $('.check', strip).setAttribute('aria-label', `Done: ${item.text}`);
  write($('small', strip), minutes === undefined ? 'Next up' : !near ? `At ${showTime(item.time)}` : minutes < 1 ? 'Now' : `In ${minutes} min`);
  write($('b', strip), item.text);
  strip.classList.toggle('due', near && minutes <= 10);
  if (was) move(strip, [{ opacity: 0, transform: 'translateY(-40px)' }, { opacity: 1, transform: 'none' }], lively);
  else if (nextShown !== item.id) move(strip.children[1], [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], smooth);
  nextShown = item.id;
}

function side() {
  const list = planner.allNotes();
  fill($('#notes'), list.length ? list : [{ id: '' }], n => n.id ? `n:${n.id}` : 'none', n => n.id
    ? make('li', {}, make('button', { type: 'button', onclick: () => openNote(n.id) }, make('i', { class: 'sheet' }), make('b'), make('small')))
    : make('li', { class: 'hint' }, 'Write things down, and link the files that go with them.'),
  (row, n) => {
    if (!n.id) return;
    write($('b', row), nameOf(n));
    const about = [n.files.length ? `${n.files.length} ${n.files.length === 1 ? 'file' : 'files'}` : '', n.title ? firstLine(n.text) : ''].filter(Boolean).join(' · ');
    write($('small', row), about);
    $('small', row).hidden = !about;
    current(row.firstElementChild, show.view === 'note' && show.note === n.id);
  });
}
const current = (element, yes) => yes ? element.setAttribute('aria-current', 'page') : element.removeAttribute('aria-current');
const firstLine = text => text.trim().split('\n')[0].slice(0, 60);
const nameOf = n => n.title.trim() || firstLine(n.text) || n.files[0]?.name || 'New note';

function daysGrid(grid, month, picked, choose, dots) {
  dates.monthDays(month).forEach((day, i) => {
    const button = grid.children[i] ?? grid.appendChild(make('button', { type: 'button', onclick: event => choose(event.currentTarget.dataset.day) }, make('span'), make('i', { class: 'dots' })));
    button.dataset.day = day;
    if (dots) button.dataset.drop = day;
    button.className = [day.startsWith(month) ? '' : 'other', day === now ? 'now' : '', day === picked ? 'picked' : ''].join(' ').trim();
    write(button.firstElementChild, String(Number(day.slice(8))));
    const list = dots ? planner.onDay(day, now, true).filter(i => !i.done).slice(0, 3) : [];
    button.setAttribute('aria-label', `${dates.weekday(day)}, ${dates.longDate(day)}${list.length ? ', has tasks' : ''}`);
    fill(button.lastElementChild, list.map((item, n) => ({ n, item })), d => String(d.n), () => make('i', { 'data-still': true }), (dot, d) => { dot.className = d.item.time ? 'timed' : ''; });
  });
}

const hours = timeline({
  now: () => now, lift, toast, closePop, openTask,
  openPop: (...all) => openPop(...all),
  readTask: (typed, day) => readTask(typed, { day }),
  turn(count) {
    const day = dates.addDays(show.day, count);
    if (show.view === 'day') return go({ day });
    show = { ...show, day };
    page = day.slice(0, 7);
    rail();
  },
});
$('.rail').append(hours.root);

function railWay(rail_) {
  if (planner.settings.rail === rail_) return;
  keep({ rail: rail_ });
  hours.home();
  rail();
  move(rail_ === 'hours' ? hours.root : $('.rail .scroll'), [{ opacity: 0, transform: `translateX(${rail_ === 'hours' ? 30 : -30}px)` }, { opacity: 1, transform: 'none' }], smooth);
}
for (const button of $('#rail-way').children) button.addEventListener('click', () => railWay(button.value));

function rail() {
  const byHours = planner.settings.rail === 'hours';
  for (const button of $('#rail-way').children) button.setAttribute('aria-checked', String((button.value === 'hours') === byHours));
  $('.rail .scroll').hidden = byHours;
  hours.root.hidden = !byHours;
  if (byHours) return hours.update(show.day);
  write($('#mini-title'), dates.monthYear(`${page}-01`));
  daysGrid($('#mini-days'), page, show.view === 'day' ? show.day : '', day => go({ view: 'day', day }), true);
  const groups = planner.comingUp(7, now), soon = $('#soon');
  soon.hidden = !groups.length;
  if (!soon.children.length) soon.append(make('h2', {}, 'Coming up'), make('div'));
  fill(soon.lastElementChild, groups, g => `g:${g.day}`, () => make('section', { 'data-still': true }, make('h3', {}, make('span'), make('small')), make('div')), (section, g) => {
    write($('h3 span', section), nameDay(g.day, now));
    write($('h3 small', section), dates.shortDate(g.day));
    fill(section.lastElementChild, g.list, i => `c:${i.id}`, i => {
      const row = make('button', { class: 'next', type: 'button', onclick: event => go({ view: 'day', day: event.currentTarget.dataset.day }) }, make('span'), make('small'));
      if (!i.of) row.addEventListener('pointerdown', event => lift(event, i.id, row));
      return row;
    }, (row, i) => {
      row.dataset.day = i.day;
      row.classList.toggle('timed', !!i.time);
      row.classList.toggle('echo', !!i.of);
      write(row.firstElementChild, i.text);
      write(row.lastElementChild, i.time ? showTime(i.time) : '');
    });
  });
}

function turnMini(count) {
  page = dates.addMonths(page, count);
  rail();
  move($('#mini-days'), [{ opacity: 0, transform: `translateX(${count * 26}px)` }, { opacity: 1, transform: 'none' }], smooth);
}

const KINDS = [['#d2473d', 'pdf'], ['#3a66c8', 'doc docx odt pages txt md rtf'], ['#23885a', 'xls xlsx csv ods numbers'], ['#cd6a1a', 'ppt pptx key odp'], ['#2f82d6', 'png jpg jpeg gif webp heic svg avif bmp tiff'], ['#7c50cc', 'mp4 mov mkv webm avi'], ['#c43f85', 'mp3 wav m4a flac aac ogg'], ['#8f6f1c', 'zip rar 7z gz tar dmg']];
const ending = name => /\.([a-z0-9]{1,5})$/i.exec(name)?.[1].toLowerCase() ?? '';

function notePage() {
  const title = make('input', { class: 'title', placeholder: 'Title', 'aria-label': 'Title' });
  const text = make('textarea', { placeholder: 'Write anything…', 'aria-label': 'Note' });
  const files = make('div', { class: 'files' });
  const drop = make('div', { class: 'drop' }, icon('link'), make('p', {}, 'Drop files here to link them. They stay where they are on your computer.'),
    make('button', { class: 'soft', type: 'button', onclick: () => backend.chooseFiles().then(link).catch(problem) }, 'Choose files'));
  const remove = round('bin', 'Delete this note', () => {
    const gone = planner.removeNote(show.note);
    toast(`Deleted “${short(nameOf(gone))}”`, 'Undo', () => { planner.bringBack('notes', gone); openNote(gone.id); });
  });
  const root = make('div', { class: 'note-page' }, make('header', { class: 'top' }, title, remove), text, files, drop);
  let shown = '', timer, lost = new Set();

  const fit = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight}px`; };
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    const note = planner.note(shown);
    if (note && (note.title !== title.value || note.text !== text.value)) planner.editNote(shown, { title: title.value, text: text.value });
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(save, 120); };
  title.addEventListener('input', later);
  text.addEventListener('input', () => { fit(); later(); });
  title.addEventListener('blur', save);
  text.addEventListener('blur', save);
  addEventListener('pagehide', save);
  title.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); text.focus(); } });
  text.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    const start = text.value.lastIndexOf('\n', text.selectionStart - 1) + 1, line = text.value.slice(start, text.selectionStart), dash = /^(\s*[-•*] )(.*)$/.exec(line);
    if (!dash) return;
    event.preventDefault();
    if (dash[2]) return document.execCommand('insertText', false, `\n${dash[1]}`);
    text.setSelectionRange(start, text.selectionStart);
    document.execCommand('delete');
  });
  new ResizeObserver(() => root.isConnected && fit()).observe(view);

  async function lookFor() {
    const note = planner.note(shown);
    if (!note?.files.length) return;
    const missing = new Set(await backend.missingFiles(note.files.map(f => f.path)));
    if ([...missing].join() === [...lost].join()) return;
    lost = missing;
    if (show.view === 'note') render();
  }
  addEventListener('focus', () => show.view === 'note' && lookFor());

  function update() {
    if (shown !== show.note) {
      save();
      shown = show.note;
      lost = new Set();
      const note = planner.note(shown);
      title.value = note.title;
      text.value = note.text;
      queueMicrotask(() => { fit(); if (!note.title && !note.text && !note.files.length) title.focus(); });
      lookFor();
    }
    const note = planner.note(shown);
    fill(files, note.files, f => `f:${f.path}`, f => {
      const kind = ending(f.name), colour = KINDS.find(([, names]) => names.split(' ').includes(kind))?.[0];
      const paper = make('i', { class: `paper${f.folder ? ' folder' : ''}`, style: colour && !f.folder ? `--kind:${colour}` : undefined }, f.folder ? '' : kind.slice(0, 4).toUpperCase());
      return make('div', { class: 'file' },
        make('button', { type: 'button', onclick: event => event.currentTarget.parentElement.classList.contains('lost') ? find(f) : backend.openFile(f.path).catch(error => { problem(error); lookFor(); }) }, paper, make('span', {}, make('b', { title: f.path }, f.name), make('small'))),
        make('div', { class: 'tools' }, round('folder', 'Show in its folder', () => backend.revealFile(f.path).catch(problem)), round('close', 'Unlink (the file stays)', () => unlink(f))));
    }, (card, f) => {
      card.classList.toggle('lost', lost.has(f.path));
      write($('small', card), lost.has(f.path) ? 'Moved or deleted. Click to find it' : placeOf(f.path));
    });
  }
  const placeOf = path => path.split(/[\\/]/).slice(-3, -1).join(' › ');

  function link(added) {
    if (!added?.length) return;
    const have = planner.note(shown).files, fresh = added.filter(f => !have.some(old => old.path === f.path));
    if (!fresh.length) return toast('Already linked to this note');
    save();
    planner.editNote(shown, { files: [...have, ...fresh] });
    glideFiles(fresh);
  }
  const glideFiles = fresh => { for (const f of fresh) { const card = files.querySelector(`[data-key="${CSS.escape(`f:${f.path}`)}"]`); if (card) move(card, [{ opacity: 0, transform: 'scale(.8) translateY(16px)' }, { opacity: 1, transform: 'none' }], lively); } };
  function unlink(f) {
    const before = planner.note(shown).files, id = shown;
    glide(files, () => planner.editNote(id, { files: before.filter(old => old.path !== f.path) }));
    toast(`Unlinked “${short(f.name)}”. The file is still on your computer.`, 'Undo', () => planner.note(id) && planner.editNote(id, { files: before }));
  }
  async function find(f) {
    const [found] = await backend.findFile(f.name).catch(error => (problem(error), []));
    if (!found) return;
    lost.delete(f.path);
    planner.editNote(shown, { files: planner.note(shown).files.map(old => old.path === f.path ? found : old) });
    lookFor();
  }
  return { root, update, link };
}

function newNote(files) {
  openNote(planner.addNote(files).id);
}

let plain = false, chosen, asTask = false;

function understand() {
  const typed = box.value, day = show.view === 'day' ? show.day : now;
  if (!plain && !asTask) {
    const got = readNumber(typed, { now, day, known: planner.allCharts(), eager: show.view === 'charts' });
    if (got) return { ...got, ...chosen?.day && { day: chosen.day }, number: true };
  }
  const got = plain ? { text: typed.trim().replace(/\s+/g, ' '), day, time: '', length: 0, repeat: '', marks: [] } : readTask(typed, { day });
  return { ...got, ...chosen };
}

function preview() {
  const typed = box.value, got = understand(), marks = $('#marks'), parts = [];
  if (!typed) { plain = asTask = false; chosen = undefined; }
  adding.classList.toggle('typing', !!typed.trim());
  if (!typed.trim()) return marks.replaceChildren();
  let end = 0;
  for (const [from, to] of got.marks) {
    parts.push(typed.slice(end, from), make('mark', {}, typed.slice(from, to)));
    end = to;
  }
  marks.replaceChildren(...parts, typed.slice(end));
  marks.scrollLeft = box.scrollLeft;
  const day = $('#add-day'), time = $('#add-time'), said = nameDay(got.day, now), was = day.dataset.said, hour = got.time ? showSpan(got.time, got.length) : got.length ? `Takes ${showLong(got.length)}` : 'Add a time';
  day.dataset.said = said;
  day.replaceChildren(icon('day'), said);
  day.classList.toggle('set', got.day !== now);
  if (was && was !== said) bump(day);
  if (time.dataset.said && time.dataset.said !== hour) bump(time);
  time.dataset.said = hour;
  time.replaceChildren(icon('clock'), hour);
  time.classList.toggle('set', !!(got.time || got.length));
  const again = $('#add-repeat'), number = $('#add-number');
  const rule = got.repeat ? say(got.repeat) : 'Repeat';
  if (again.dataset.said && again.dataset.said !== rule) bump(again);
  again.dataset.said = rule;
  again.replaceChildren(icon('repeat'), rule);
  again.classList.toggle('set', !!got.repeat);
  time.hidden = again.hidden = !!got.number;
  number.hidden = !got.number;
  if (got.number) {
    const said = `${got.name} ${showAmount(got.amount, got.unit)}`;
    if (number.hidden || number.dataset.said !== said) bump(number);
    number.dataset.said = said;
    number.replaceChildren(icon('chart'), said);
  } else delete number.dataset.said;
  $('#add-plain').hidden = !got.number && !got.marks.length;
  write($('#add-plain'), got.number ? 'Make it a task' : 'Keep my words as they are');
}

function add(event) {
  event.preventDefault();
  const got = understand();
  if (got.number) { addNumber(got); return leaveQuick(); }
  if (!got.text) return shake(adding);
  const from = $('.field', adding).getBoundingClientRect(), words = $('.typed').getBoundingClientRect();
  box.value = '';
  preview();
  const inSight = show.view === 'day' && got.day === show.day, id = crypto.randomUUID();
  if (inSight) landing = new Map([[`i:${id}`, from]]);
  const item = planner.addItem({ id, text: got.text, day: got.day, time: got.time, repeat: got.repeat, length: got.length });
  hintReminders(item);
  leaveQuick();
  landing = undefined;
  if (inSight) $(`[data-key="i:${id}"]`, view)?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  else send(item, words);
}

async function send(item, from) {
  if (planner.settings.rail === 'hours' && show.view !== 'month') return toast(`Added to ${nameDay(item.day, now)}`, 'Show', () => go({ view: 'day', day: item.day }));
  const targets = show.view === 'month' ? [`.square[data-drop="${item.day}"]`] : [`#mini-days [data-drop="${item.day}"]`];
  const target = $(targets[0]) ?? (item.day === now ? $('#tab-day') : show.view === 'month' ? $('#tab-month') : $('#mini-next'));
  const card = make('div', {}, item.text);
  await fly(card, from, target.getBoundingClientRect());
  bump(target);
  if (!$(targets[0])) toast(`Added to ${nameDay(item.day, now)}`, 'Show', () => go({ view: 'day', day: item.day }));
}

async function addNumber(got) {
  const words = $('.typed').getBoundingClientRect(), said = `${got.name} ${showAmount(got.amount, got.unit)}`;
  box.value = '';
  preview();
  const entry = planner.addNumber(got);
  if (show.view === 'charts') return pages.charts.cheer(keyOf(entry));
  await fly(make('div', {}, said), words, $('#tab-charts').getBoundingClientRect());
  bump($('#tab-charts'));
  toast(`Added to your ${got.name} chart`, 'Show', () => { turnTo('charts'); pages.charts.cheer(keyOf(entry)); });
}

function hintReminders(item) {
  const { remind: minutes, stay, hinted } = planner.settings;
  if (!item.time || hinted || stay || minutes < 0) return;
  setReminders({ hinted: true });
  setTimeout(() => toast(`Upfront will remind you ${minutes ? 'before it starts' : 'when it starts'}, while it is open.`, 'Even when closed', () => setReminders({ stay: true })), 1400);
}

function setReminders(change) {
  const before = { ...planner.settings };
  Object.assign(planner.settings, change);
  const { remind: minutes, stay, hinted } = planner.settings;
  settingsPage();
  return backend.setReminders(minutes, stay, hinted).catch(error => { Object.assign(planner.settings, before); settingsPage(); problem(error); });
}

async function typeOut(words) {
  box.focus();
  box.value = '';
  for (const letter of words) {
    box.value += letter;
    preview();
    await wait(26);
  }
}

adding.addEventListener('submit', add);
box.addEventListener('input', preview);
box.addEventListener('scroll', () => { $('#marks').scrollLeft = box.scrollLeft; });
box.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  box.value = '';
  preview();
  box.blur();
  leaveQuick(true);
});
$('#add-plain').addEventListener('click', () => { if (understand().number) { asTask = true; chosen = undefined; } else plain = true; preview(); box.focus(); });
$('#add-number').addEventListener('click', () => box.focus());
for (const chip of [$('#add-day'), $('#add-time'), $('#add-repeat')]) chip.addEventListener('click', () => whenPop(chip, understand(), change => { chosen = { ...chosen, ...change }; preview(); }, () => box.focus()));

const chooseWhen = (id, anchor) => {
  const row = anchor.closest('.item'), item = planner.item(id);
  whenPop(anchor, item, async change => {
    const from = row?.getBoundingClientRect();
    const leaves = change.day && change.day !== show.day && !(show.day === now && change.day < now) && show.view === 'day';
    if (covered()) return planner.editItem(id, change);
    if (leaves && row) row.dataset.gone = 'quiet';
    planner.editItem(id, change);
    if (leaves) send(planner.item(id), from);
  });
};

function whenPop(anchor, item, change, after) {
  let month = item.day.slice(0, 7);
  if (anchor.id === 'add-repeat') return openPop(anchor, make('div', { class: 'pop' }, repeatPanel(item, change)));
  const title = make('h2'), grid = make('div', { class: 'days' });
  const pick = day => { closePop(); change({ day }); after?.(); };
  const draw = () => { write(title, dates.monthYear(`${month}-01`)); daysGrid(grid, month, item.day, pick); };
  const turn = count => { month = dates.addMonths(month, count); draw(); move(grid, [{ opacity: 0, transform: `translateX(${count * 22}px)` }, { opacity: 1, transform: 'none' }], smooth); };
  const nextWeek = dates.addDays(now, 7 - (dates.toDate(now).getDay() + 6) % 7);
  const time = make('input', { type: 'time', value: item.time ?? '', 'aria-label': 'Time' });
  const none = make('button', { class: 'soft', type: 'button', onclick: () => { closePop(); change({ time: '' }); after?.(); } }, 'No time');
  time.addEventListener('change', () => { if (time.value) change({ time: time.value }); });
  time.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); closePop(); after?.(); } });
  draw();
  openPop(anchor, make('div', { class: 'pop' },
    make('div', { class: 'choices' }, (item.number ? [['Today', now], ['Yesterday', dates.addDays(now, -1)]] : [['Today', now], ['Tomorrow', dates.addDays(now, 1)], ['Next week', nextWeek]]).map(([name, day]) => make('button', { class: 'soft', type: 'button', onclick: () => pick(day) }, name))),
    make('div', { class: 'mini' }, make('header', {}, title, round('left', 'Month before', () => turn(-1)), round('right', 'Month after', () => turn(1))), make('div', { class: 'week', 'aria-hidden': 'true' }, initials()), grid),
    !item.number && make('div', { class: 'clock' }, icon('clock'), time, item.time && none),
    !item.number && lengthLine(item, change),
    !item.number && repeatLine(item, change)));
  if (anchor.id === 'add-time') time.focus();
}

function lengthLine(item, change) {
  let length = item.length ?? 0;
  const some = [...new Set([15, 30, 45, 60, 90, 120, ...length ? [length] : []])].sort((a, b) => a - b);
  const words = minutes => minutes < 60 ? `${minutes}m` : minutes % 60 === 0 ? `${minutes / 60}h` : minutes % 60 === 30 ? `${Math.floor(minutes / 60)}½h` : `${Math.floor(minutes / 60)}h${minutes % 60}`;
  const draw = () => { for (const button of list.children) button.setAttribute('aria-pressed', String(Number(button.value) === length)); };
  const list = make('div', { class: 'letters long', role: 'group', 'aria-label': 'How long it takes' }, some.map(minutes => make('button', { type: 'button', value: String(minutes), 'aria-label': showLong(minutes), title: showLong(minutes), onclick: () => { length = length === minutes ? 0 : minutes; draw(); change({ length }); } }, words(minutes))));
  draw();
  return make('div', { class: 'takes' }, make('small', {}, 'Takes'), list);
}

function openTask(id, anchor) {
  const item = planner.item(id);
  if (!item) return;
  const title = make('h2'), told = make('p'), steps = stepList(id, { mark: 'o', allDone: () => stepsDone(id) });
  const start = make('button', { class: 'soft main', type: 'button', onclick: () => { closePop(); timer.start(id, anchor.getBoundingClientRect()); } }, icon('play'), 'Start timer');
  const done = make('button', { class: 'soft', type: 'button', onclick: () => { closePop(); planner.item(id).done ? planner.unfinish(id) : complete(id); } });
  const update = () => {
    const shown = planner.item(id);
    if (!shown) return closePop();
    write(title, shown.text);
    write(told, [nameDay(shown.day, now), shown.time && showSpan(shown.time, shown.length), shown.repeat && say(shown.repeat)].filter(Boolean).join(', '));
    write(done, shown.done ? 'Not done' : 'Done');
    start.hidden = !!shown.done;
    steps.update(shown);
  };
  update();
  openPop(anchor, make('div', { class: 'pop taskroom' }, title, told, make('div', { class: 'acts' }, start, done), lengthLine(item, change => planner.editItem(id, change)), steps.root,
    make('div', { class: 'acts' }, make('button', { class: 'soft', type: 'button', onclick: () => { const near = anchor.isConnected ? anchor : $('.rail'); closePop(); whenPop(near, planner.item(id), change => planner.editItem(id, change)); } }, 'Change time'), make('button', { class: 'soft', type: 'button', onclick: () => { closePop(); drop(id); } }, 'Remove'))), update);
}

function repeatLine(item, change) {
  const words = () => item.repeat ? say(item.repeat) : 'Does not repeat';
  const button = make('button', { class: 'soft', type: 'button', 'aria-expanded': 'false', onclick: () => {
    const open = line.nextElementSibling;
    button.setAttribute('aria-expanded', String(!open));
    pop.element.classList.toggle('repeating', !open);
    if (open) open.remove();
    else {
      const panel = repeatPanel(item, made => { item = { ...item, ...made }; write(button, words()); change(made); });
      line.after(panel);
      move(panel, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], smooth);
    }
    keepInside();
  } }, words());
  const line = make('div', { class: 'clock again' }, icon('repeat'), button);
  return line;
}

function repeatPanel(item, change) {
  let rule = item.repeat ?? '', day = item.day;
  const options = [['', 'Does not repeat'], ['day 1', ''], [weekly([1, 2, 3, 4, 5]), ''], [like('week', day), ''], [like('month', day), ''], [like('year', day), '']];
  const pick = to => {
    rule = to;
    const start = to && !to.startsWith('day') && !falls(to, dates.addDays(day, -1), day) ? nextTime(to, day, dates.addDays(day, -1)) : day;
    draw();
    change({ repeat: to, ...start !== item.day && { day: start } });
  };
  const list = make('div', { class: 'ways', role: 'radiogroup', 'aria-label': 'Repeat' }, options.map(([value, name]) => make('button', { type: 'button', role: 'radio', value, onclick: () => pick(value) }, make('span', {}, name || say(value)), icon('tick'))));
  const chosenDays = () => rule.startsWith('week 1 ') ? rule.split(' ')[2].split(',').map(Number) : [];
  const letters = make('div', { class: 'letters', role: 'group', 'aria-label': 'On these days' }, dates.monthDays('2024-01').slice(0, 7).map(date => {
    const n = dates.toDate(date).getDay();
    return make('button', { type: 'button', value: String(n), 'aria-label': dates.weekday(date), onclick: () => {
      const days = chosenDays(), next = days.includes(n) ? days.filter(d => d !== n) : [...days, n];
      pick(next.length ? weekly(next) : '');
    } }, dates.shortWeekday(date).slice(0, 2));
  }));
  const draw = () => {
    for (const button of list.children) button.setAttribute('aria-checked', String(button.value === rule));
    for (const button of letters.children) button.setAttribute('aria-pressed', String(chosenDays().includes(Number(button.value))));
  };
  draw();
  return make('div', { class: 'repeats' }, list, letters);
}

function keepInside() {
  if (!pop) return;
  const { element } = pop, top = Math.max(10, Math.min(element.offsetTop, innerHeight - element.offsetHeight - 10));
  if (top === element.offsetTop) return;
  const from = element.offsetTop;
  element.style.top = `${top}px`;
  move(element, [{ transform: `translateY(${from - top}px)` }, { transform: 'none' }], smooth);
}

let pop;
function openPop(anchor, element, update, leave) {
  const again = pop?.anchor === anchor;
  closePop();
  if (again) return;
  document.body.append(element);
  const at = anchor.getBoundingClientRect(), size = element.getBoundingClientRect(), edge = 10;
  const below = at.bottom + 8 + size.height < innerHeight - edge, tall = at.height > 60;
  const left = Math.max(edge, Math.min(innerWidth - size.width - edge, tall ? (at.right + size.width + 8 < innerWidth ? at.right + 6 : at.left - size.width - 6) : at.left + at.width / 2 - size.width / 2));
  const top = tall ? Math.max(edge, Math.min(innerHeight - size.height - edge, at.top)) : below ? at.bottom + 8 : Math.max(edge, at.top - size.height - 8);
  Object.assign(element.style, { left: `${left}px`, top: `${top}px`, transformOrigin: `${at.left + at.width / 2 - left}px ${at.top + at.height / 2 - top}px` });
  pop = { anchor, element, update, leave };
  move(element, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], smooth);
}
function closePop(focus) {
  if (!pop) return;
  const { element, anchor, leave } = pop;
  pop = undefined;
  leave?.();
  if (focus && anchor.isConnected) anchor.focus();
  element.inert = true;
  move(element, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.95)' }], quick, { fill: 'forwards' }).finished.finally(() => element.remove());
}
addEventListener('pointerdown', event => { if (pop && !pop.element.contains(event.target) && !pop.anchor.contains(event.target)) closePop(); }, true);

function lift(event, id, row) {
  if (event.button || event.target.closest('input, .check, .when, .tools, .old, .steps, .ring, .edge')) return;
  const start = { x: event.clientX, y: event.clientY };
  let held;

  const onMove = moved => {
    if (!held) {
      if (Math.hypot(moved.clientX - start.x, moved.clientY - start.y) < 6) return;
      held = pickUp(row, start, id);
    }
    held.to(moved.clientX, moved.clientY);
  };
  const end = async (dropped, up) => {
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onCancel);
    removeEventListener('keydown', onKey, true);
    if (!held) return;
    const swallow = click => { click.stopPropagation(); click.preventDefault(); };
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, true), 50);
    held.let(dropped);
  };
  const onUp = () => end(true);
  const onCancel = () => end(false);
  const onKey = key => { if (key.key === 'Escape') { key.stopPropagation(); end(false); } };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onCancel);
  addEventListener('keydown', onKey, true);
}

function pickUp(row, start, id) {
  closePop();
  getSelection()?.removeAllRanges();
  const item = planner.item(id), at = row.getBoundingClientRect(), list = row.closest('.tasks');
  const sorts = list && !item.done && (!item.time || planner.late(item, now));
  const card = row.cloneNode(true);
  card.classList.add('lifted');
  card.removeAttribute('data-key');
  $('.old', card)?.remove();
  $('.steps', card)?.remove();
  Object.assign(card.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px` });
  $('.flying').append(card);
  row.classList.add('held');
  let x = 0, y = 0, frame, over, spot, scale = 1;
  const grab = start.x - at.left, down = row.classList.contains('block') ? start.y - at.top : 6;

  const draw = () => {
    frame = undefined;
    const want = over ? .5 : 1.015;
    scale += (want - scale) * .28;
    card.style.transformOrigin = `${grab}px ${at.height / 2}px`;
    card.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    const edge = view.getBoundingClientRect(), pointer = start.y + y;
    const roll = over || spot ? 0 : pointer < edge.top + 30 ? -7 : pointer > edge.bottom - 30 ? 7 : 0;
    if (roll) view.scrollTop += roll;
    if (spot?.rolling) spot = hours.aim(start.y + y, item, down);
    if (Math.abs(want - scale) > .004 || roll || spot?.rolling) frame = requestAnimationFrame(draw);
  };

  return {
    to(px, py) {
      x = px - start.x;
      y = py - start.y;
      frame ??= requestAnimationFrame(draw);
      const beneath = document.elementFromPoint(px, py), under = beneath?.closest('[data-drop]');
      if (beneath?.closest('#rail-way [value=hours]')) railWay('hours');
      if (beneath?.closest('.hours-scroll')) spot = hours.aim(py, item, down);
      else if (spot) { spot = undefined; hours.away(); }
      card.classList.toggle('aiming', !!spot);
      if (under !== over) {
        over?.classList.remove('over');
        over = under;
        over?.classList.add('over');
        frame ??= requestAnimationFrame(draw);
      }
      if (!sorts || over || spot) return;
      const rows = [...list.children].filter(other => other !== row && sortable(other));
      const next = rows.find(other => { const box = other.getBoundingClientRect(); return py < box.top + box.height / 2; });
      const place = next ?? null;
      if (place === row.nextElementSibling || (!place && list.lastElementChild === row)) return;
      glide(list, () => list.insertBefore(row, place));
    },
    async let(dropped) {
      cancelAnimationFrame(frame);
      over?.classList.remove('over');
      hours.away();
      if (dropped && spot) {
        const { day, time, length } = spot, before = { day: item.day, time: item.time, length: item.length };
        card.remove();
        row.classList.remove('held');
        if (day === before.day && time === before.time && length === before.length) return;
        planner.editItem(id, { day, time, length });
        hours.landed(id);
        return toast(`${short(item.text, 30)}: ${showSpan(time, length)}`, 'Undo', () => planner.item(id) && planner.editItem(id, before));
      }
      const day = over?.dataset.drop === 'today' ? now : over?.dataset.drop;
      if (dropped && day && day !== item.day) {
        row.dataset.gone = 'quiet';
        const to = over.getBoundingClientRect();
        move(card, [{ transform: card.style.transform, opacity: 1 }, { transform: `translate(${to.left + to.width / 2 - at.left - grab}px, ${to.top + to.height / 2 - at.top - at.height / 2}px) scale(.08)`, opacity: .3 }], { duration: 220, easing: 'cubic-bezier(.4, 0, 1, 1)' }).finished.finally(() => { card.remove(); bump(over); });
        row.classList.remove('held');
        planner.editItem(id, { day });
        toast(`Moved to ${nameDay(day, now)}`, 'Undo', () => planner.editItem(id, { day: item.day }));
        return;
      }
      if (dropped && sorts) {
        const near = way => { let other = row[way]; while (other && !sortable(other)) other = other[way]; return other && planner.item(other.dataset.key.slice(2)); };
        const before = near('previousElementSibling'), after = near('nextElementSibling');
        if (before && before.order > item.order || after && after.order < item.order) planner.place(id, before, after);
      }
      const home = row.getBoundingClientRect();
      await move(card, [{ transform: card.style.transform }, { transform: `translate(${home.left - at.left}px, ${home.top - at.top}px)` }], smooth).finished.catch(() => {});
      card.remove();
      row.classList.remove('held');
      redraw();
    },
  };
}
const sortable = row => { const item = planner.item(row.dataset.key?.slice(2)); return item && (!item.time || planner.late(item, now)); };

let toastTimer;
function toast(text, action, act) {
  const element = $('#toast');
  element.replaceChildren(make('span', {}, text), action ? make('button', { type: 'button', onclick: () => { element.classList.remove('on'); act(); } }, action) : '');
  element.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('on'), action ? 7000 : 4000);
}
const problem = error => toast(error.message);

function look(x, y) {
  const next = lookOf(planner.settings.theme), root = document.documentElement;
  if (root.dataset.theme === next) return;
  reveal(() => { root.dataset.theme = next; recolour(); }, x, y);
}
onSystemLook(() => look());

function settingsPage() {
  const themes = $('.themes');
  if (!themes.children.length) {
    themes.append(...[['auto', 'Like my computer'], ...Object.entries(LOOKS)].map(([name, label]) => make('button', { type: 'button', role: 'radio', value: name, onclick: event => {
      const at = event.currentTarget.getBoundingClientRect();
      planner.settings.theme = name;
      look(at.left + at.width / 2, at.top + 38);
      settingsPage();
      backend.setTheme(name).catch(problem);
    } }, make('div', { class: 'face' }, ...(name === 'auto' ? ['daylight', 'night'] : [name]).map(theme => make('div', { class: 'scene', 'data-theme': theme }, make('i'), make('i'), make('i')))), label)));
  }
  for (const button of themes.children) button.setAttribute('aria-checked', String(button.value === (planner.settings.theme || 'auto')));
  $('#autostart').checked = planner.about.autostart;
  $('#your-name').value = planner.settings.name ?? '';
  const times = $('#remind-when'), { remind: minutes, stay } = planner.settings;
  if (!times.children.length) times.append(...[[-1, 'Never'], [0, 'On time'], [10, '10 min before'], [30, '30 min'], [60, '1 hour']].map(([value, words]) => make('button', { type: 'button', role: 'radio', value: String(value), onclick: () => setReminders({ remind: value }) }, words)));
  for (const button of times.children) button.setAttribute('aria-checked', String(Number(button.value) === minutes));
  $('#stay').checked = stay;
  const keys = planner.about.shortcut.replaceAll('+', ' + ');
  $('#quick').checked = planner.settings.quick && !!keys;
  $('#quick').disabled = !keys;
  write($('#quick-how'), keys ? `Press ${keys} anywhere, type it, press Enter and carry on.` : 'Your kind of Linux desktop does not let apps do this.');
  $('#stay').disabled = minutes < 0;
  write($('#stay-where'), { darwin: 'Upfront stays in the Dock until you quit it.', linux: 'Upfront keeps running. Open it again to bring the window back.' }[planner.about.system] ?? 'Upfront stays next to the clock until you quit it there.');
}

const CHOICES = ['rail', 'quick', 'wrapped', 'countAs', 'goal', 'focus'];
function keep(change) {
  const { settings } = planner, before = Object.fromEntries(Object.keys(change).map(name => [name, settings[name]]));
  Object.assign(settings, change);
  return backend.setChoices(Object.fromEntries(CHOICES.map(name => [name, settings[name]]))).catch(error => { Object.assign(settings, before); render(); settingsPage(); problem(error); });
}

function backupsPage({ folder, problem: trouble, list }) {
  const when = new Intl.DateTimeFormat(dates.language, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const act = work => () => work().then(status => status && backupsPage(status)).catch(problem);
  $('#backups').replaceChildren(
    make('div', { class: 'kept' }, make('div', {}, make('b', {}, folder || 'Only on this computer'),
      make('small', {}, folder ? 'A copy is saved here every day you use Upfront.' : 'If this computer breaks, these are lost too. Choose a folder on a USB drive, or one that Google Drive or Dropbox keeps for you.')),
    folder && make('button', { class: 'soft', type: 'button', onclick: act(backend.stopBackupFolder) }, 'Stop'),
    make('button', { class: `soft${folder ? '' : ' main'}`, type: 'button', onclick: act(backend.chooseBackupFolder) }, folder ? 'Change' : 'Choose a folder')),
    trouble ? make('p', { class: 'trouble' }, trouble) : '',
    list.length ? '' : make('small', {}, 'The first backup is made within a minute of your first change.'),
    make('ul', { class: 'history' }, list.slice(0, 5).map(backup => make('li', {}, make('div', {}, make('b', {}, when.format(new Date(backup.when))), make('small', {}, `${count(backup.items, 'task')}, ${count(backup.notes, 'note')}`)),
      make('button', { class: 'soft', type: 'button', onclick: () => bringBack(backup.path) }, 'Bring back')))),
    make('button', { class: 'plain', type: 'button', onclick: () => backend.chooseBackup().then(path => path && bringBack(path)).catch(problem) }, 'Bring back a backup from a file'));
}
async function bringBack(path) {
  try {
    await backend.restore(path);
    $('#settings').close();
    toast('Your backup is back. What you had before was kept as a backup too.');
  } catch (error) { problem(error); }
}

function openSettings() {
  settingsPage();
  backend.backups().then(backupsPage).catch(problem);
  const dialog = $('#settings');
  dialog.showModal();
  move(dialog, [{ opacity: 0, transform: 'translateY(22px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
}
$('#open-settings').addEventListener('click', openSettings);
$('#who').addEventListener('click', () => { openSettings(); $('#your-name').select(); });
$('#your-name').addEventListener('change', event => setName(event.target.value.trim().replace(/\s+/g, ' ')));
$('#your-name').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); event.target.blur(); $('#settings').close(); } });

function setName(name) {
  planner.settings.name = name;
  planner.settings.welcomed = true;
  corner(name);
  bump($('#name'));
  backend.setName(name).catch(problem);
}
$('#settings').addEventListener('click', event => { if (event.target === event.currentTarget || event.target.closest('[data-close]')) $('#settings').close(); });
$('#autostart').addEventListener('change', event => {
  const { checked } = event.target;
  planner.about.autostart = checked;
  backend.setAutostart(checked).catch(error => { planner.about.autostart = event.target.checked = !checked; problem(error); });
});

$('#quick').addEventListener('change', event => keep({ quick: event.target.checked }));
$('#stay').addEventListener('change', event => setReminders({ stay: event.target.checked, hinted: true }));

$('#tab-charts').addEventListener('click', () => turnTo('charts'));
$('#tab-day').addEventListener('click', () => go({ view: 'day', day: now }));
$('#tab-month').addEventListener('click', () => go({ view: 'month', month: page }, true));
$('#new-tab').addEventListener('click', () => newNote());
$('#mini-grow').addEventListener('click', () => go({ view: 'month', month: page }, true));
$('#mini-back').addEventListener('click', () => turnMini(-1));
$('#mini-next').addEventListener('click', () => turnMini(1));
$('#new-note').addEventListener('click', () => newNote());
$('.rail .week').append(...initials());

addEventListener('keydown', event => {
  if (event.metaKey && event.ctrlKey) return;
  if ((event.metaKey || event.ctrlKey) && ['f', 'k'].includes(event.key.toLowerCase())) { event.preventDefault(); return $('#settings').open || $('.meet') || covered() || openFind(); }
  if (event.key === 'Escape' && pop) { event.preventDefault(); return closePop(true); }
  if (covered()) { if (event.key === 'Escape') { event.preventDefault(); covered().away(); } return; }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n') { event.preventDefault(); return box.focus(); }
  if ((event.metaKey || event.ctrlKey) && event.key >= '1' && event.key <= '9') { event.preventDefault(); const place = tabOrder()[event.key - 1]; return place && turnTo(place); }
  if (event.ctrlKey && event.key === 'Tab') { event.preventDefault(); const places = tabOrder(), at = places.indexOf(tabOf(show)); return turnTo(places.at((at + (event.shiftKey ? -1 : 1)) % places.length)); }
  const busy = event.target.closest?.('input, textarea') || $('#settings').open || $('#find').open || pop || $('.meet');
  if (busy || event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.key.length !== 1 || event.key === ' ') return;
  box.focus();
});

let fromAway = false;
function quickAdd(back) {
  if ($('.meet')) return;
  for (const dialog of [$('#settings'), $('#find')]) if (dialog.open) dialog.close();
  closePop();
  covered()?.away(true);
  fromAway = !!back;
  box.focus();
  move(adding, [{ transform: 'scale(.97)' }, { transform: 'none' }], lively);
  if (fromAway) box.placeholder = 'Type it, press Enter, carry on';
}
async function leaveQuick(now_) {
  if (!fromAway) return;
  fromAway = false;
  if (!now_) await wait(700);
  bar();
  backend.goBack().catch(() => {});
}
addEventListener('pointerdown', () => { if (fromAway) { fromAway = false; bar(); } }, true);

function tomorrow() {
  if (today() === now) return;
  const was = now;
  now = today();
  if (show.day === was) show = { ...show, day: now };
  page = show.day.slice(0, 7);
  planner.roll(now);
  redraw();
}
setInterval(tomorrow, 20000);
addEventListener('focus', tomorrow);
document.addEventListener('visibilitychange', tomorrow);

let marked = '';
const timer = focusTimer({ keep, complete, toast, showChart: () => turnTo('charts'), changed: () => { if (marked !== timer.item()) { marked = timer.item(); redraw(); } } });
const evening = eveningPage({ now: () => now, keep, toast, chooseWhen, check, drop });
Object.assign(pages, { day: dayPage(), month: monthPage(), note: notePage(), charts: chartsPage({ now: () => now, openPop, closePop, toast, typeOut, readIn: (typed, day) => readNumber(typed, { now, day, known: planner.allCharts(), eager: true }) }) });

async function reach(id, from = view) {
  await wait(60);
  const row = from.querySelector(`[data-key="${CSS.escape(id)}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  row.classList.add('found');
  setTimeout(() => row.classList.remove('found'), 1800);
}
function showTask(id) {
  const item = planner.item(id);
  if (!item) return;
  if (item.done && !showDone) { showDone = true; redraw(); }
  go({ view: 'day', day: planner.pageOf(item, now) });
  reach(`i:${id}`);
}
new ResizeObserver(slideSlab).observe($('#tabs'));
const openFind = finder(found => {
  if (found.kind === 'task') return showTask(found.id);
  if (found.kind === 'chart') { turnTo('charts'); return reach(`k:${found.id}`); }
  openNote(found.id);
  if (found.kind === 'file') reach(`f:${found.path}`);
}, nameOf);
$('#open-find').addEventListener('click', openFind);

for (const panel of document.querySelectorAll('.glass')) light(panel);
await planner.start();
planner.roll(now);
tabs = (planner.settings.tabs ?? []).filter(id => planner.note(id));
document.documentElement.dataset.theme = lookOf(planner.settings.theme);
settingsPage();
corner(planner.settings.name);
render();
if (planner.settings.welcomed) hello(planner.settings.name);
else meet(setName);
if (planner.about.message) toast(planner.about.message, 'OK', () => {});
backend.on('dropped', files => show.view === 'note' ? pages.note.link(files) : newNote(files));
backend.on('due', list => remind(list, complete));
backend.on('open', id => { covered()?.away(true); showTask(id); });
backend.on('quick', quickAdd);
const fullScreen = on => document.documentElement.classList.toggle('full', on);
fullScreen(planner.about.full);
backend.on('full', fullScreen);
$('#lights').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  button.blur();
  backend.press(button.value).catch(problem);
});
backend.on('focus-over', () => timer.beat());
timer.beat();
document.addEventListener('visibilitychange', () => document.hidden || timer.beat());
setInterval(() => { upNext(); refreshReminders(complete); if (show.view !== 'month') rail(); evening.refresh(show.view === 'day' ? show.day : ''); }, 15000);
