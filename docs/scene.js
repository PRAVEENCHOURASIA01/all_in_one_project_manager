import { today, addDays, toDate, firstWeekday, shortWeekday, monthName, weekday, longDate, showTime, read } from './demo/dates.js';
import { make, icon, $ } from './demo/page.js';
import { tank, burst } from './demo/live.js';
import { move, smooth, lively } from './demo/motion.js';

export const still = matchMedia('(prefers-reduced-motion: reduce)');

const SAY = ['Submit report Friday 5pm', 'Dentist tomorrow 9:30am', 'Call the bank Monday', 'Movie night Saturday 8pm', 'Hand in the project Thursday', 'Football Sunday 7am'];
const JOBS = [['Buy milk and bread', 'Call the dentist'], ['Water the plants', 'Read ten pages'], ['Pay the phone bill', 'Clean the desk']];
const now = today();

export function watch(element, seen, margin = '0px') {
  new IntersectionObserver(entries => seen(entries.at(-1).isIntersecting), { rootMargin: margin }).observe(element);
}

export function stage(element) {
  let inSight = false, waiting = [];
  const free = () => inSight && !document.hidden;
  const check = () => { if (free()) waiting.splice(0).forEach(go => go()); };
  watch(element, seen => { inSight = seen; check(); });
  document.addEventListener('visibilitychange', check);
  return () => free() ? Promise.resolve() : new Promise(go => waiting.push(go));
}

export const rest = ms => new Promise(done => setTimeout(done, ms));

function marked(typed, got) {
  const parts = [];
  let end = 0;
  for (const [from, to] of got.marks) {
    if (from >= typed.length) break;
    parts.push(typed.slice(end, from), make('mark', {}, typed.slice(from, to)));
    end = to;
  }
  return [...parts, typed.slice(end)];
}

export function job(text) {
  return make('div', { class: 'job' }, make('i', {}, icon('tick')), make('span', {}, text));
}

export function scene(area) {
  const words = make('span'), caret = make('i', { class: 'caret' });
  const field = make('div', { class: 'field' }, icon('plus'), make('span', {}, words, caret));
  const start = addDays(now, -((toDate(now).getDay() - firstWeekday() + 7) % 7));
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const grid = make('div', { class: 'grid' }, days.slice(0, 7).map(day => make('span', {}, shortWeekday(day))),
    days.map(day => make('div', { class: day < now ? 'before' : day === now ? 'now' : '' }, make('b', {}, String(toDate(day).getDate())))));
  const cell = day => grid.children[7 + days.indexOf(day)];
  const calendar = make('div', { class: 'box calendar' }, make('h4', {}, monthName(now)), grid);
  const pool = tank(52), left = make('small'), jobs = make('div');
  const list = make('div', { class: 'box list' }, make('div', { class: 'up' }, pool.element, make('h4', {}, weekday(now), left)), jobs);
  const layers = [[calendar, 7], [list, 15], [field, 11]].map(([part, deep]) => {
    const layer = make('div', { class: 'layer' }, part);
    layer.style.setProperty('--deep', deep);
    return layer;
  });
  area.append(...layers);

  let round = 0, ticked = 0;
  function deal() {
    ticked = 0;
    jobs.replaceChildren(...JOBS[round++ % JOBS.length].map(job));
    level();
  }
  function level() {
    const total = jobs.children.length;
    left.textContent = ticked === total ? 'All done' : `${total - ticked} left, ${ticked} done`;
    pool.fill(ticked / total);
  }
  async function tickNext() {
    if (ticked === jobs.children.length) {
      await Promise.all([...jobs.children].map((row, i) => move(row, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(24px)' }], { duration: 220, easing: 'ease-in' }, { delay: i * 60, fill: 'both' }).finished));
      deal();
      [...jobs.children].forEach((row, i) => move(row, [{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }], smooth, { delay: i * 70 }));
      return;
    }
    const row = jobs.children[ticked++], box = row.firstElementChild;
    row.classList.add('done');
    move(box, [{ transform: 'scale(.6)' }, { transform: 'none' }], lively);
    const at = box.getBoundingClientRect();
    burst(at.left + at.width / 2, at.top + at.height / 2, 9);
    level();
  }

  const landed = [];
  function land(got) {
    const home = cell(got.day);
    if (!home) return;
    const bar = make('i', { class: got.time ? 'timed' : '' });
    home.append(bar);
    landed.push(bar);
    move(bar, [{ transform: 'scaleX(0)' }, { transform: 'none' }], lively);
    move(home, [{ transform: 'none' }, { transform: 'scale(1.13)', offset: .3 }, { transform: 'none' }], lively);
    while (landed.length > 7 || home.querySelectorAll('i').length > 3) {
      const old = home.querySelectorAll('i').length > 3 ? landed.find(other => other.parentElement === home) : landed[0];
      landed.splice(landed.indexOf(old), 1);
      old.remove();
    }
  }

  async function send(got) {
    const home = cell(got.day);
    if (!home) return;
    const card = make('div', { class: 'flyer' }, got.text);
    area.append(card);
    const zero = area.getBoundingClientRect(), from = field.getBoundingClientRect(), to = home.getBoundingClientRect(), wide = card.offsetWidth, high = card.offsetHeight;
    const a = [from.left - zero.left + 44, from.top - zero.top + (from.height - high) / 2], b = [to.left - zero.left + to.width / 2 - wide / 2, to.top - zero.top + to.height / 2 - high / 2];
    const frames = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24, size = 1 - .74 * t ** 2.4;
      return { transform: `translate(${a[0] + (b[0] - a[0]) * t}px, ${a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * 34}px) rotate(${Math.sin(Math.PI * t) * 5}deg) scale(${size})`, opacity: t > .9 ? 1 - (t - .9) * 7 : 1 };
    });
    await move(card, frames, { duration: 760, easing: 'cubic-bezier(.45, .05, .3, 1)' }, { fill: 'both' }).finished.catch(() => {});
    card.remove();
    land(got);
  }

  deal();
  const first = read(SAY[0]);
  if (still.matches) {
    words.append(...marked(SAY[0], first));
    caret.remove();
    for (const said of SAY.slice(0, 4)) land(read(said));
    jobs.firstElementChild.classList.add('done');
    ticked = 1;
    return level();
  }
  for (const said of SAY.slice(1, 3)) land(read(said));

  const ready = stage(area);
  let asked = 0, hurry = () => {};
  const pause = ms => asked ? Promise.resolve() : new Promise(done => { const timer = setTimeout(done, ms); hurry = () => { clearTimeout(timer); done(); }; });
  area.addEventListener('click', () => { asked = Math.min(asked + 1, 6); hurry(); });
  const mouse = area.closest('section');
  mouse.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const box = mouse.getBoundingClientRect();
    area.style.setProperty('--mx', ((event.clientX - box.left) / box.width * 2 - 1).toFixed(3));
    area.style.setProperty('--my', ((event.clientY - box.top) / box.height * 2 - 1).toFixed(3));
  }, { passive: true });

  (async () => {
    for (let turn = 0; ; turn++) {
      const said = SAY[turn % SAY.length], got = read(said);
      await ready();
      for (let i = 1; i <= said.length && !asked; i++) {
        words.replaceChildren(...marked(said.slice(0, i), got));
        await pause(said[i] === ' ' ? 80 : 42);
      }
      words.replaceChildren(...marked(said, got));
      await pause(520);
      await ready();
      const quickly = asked > 0;
      if (asked) asked--;
      words.replaceChildren();
      const flight = send(got);
      if (quickly) await rest(170);
      else await flight;
      await pause(380);
      await ready();
      await tickNext();
      await pause(900);
    }
  })();
}

export function filling(area) {
  const pool = tank(94), rows = ['Pack the bag', 'Post the letter'].map(job);
  area.append(pool.element, make('div', { class: 'jobs' }, rows));
  if (still.matches) {
    rows[0].classList.add('done');
    return pool.fill(.5);
  }
  const colours = ['--accent', '--event', '--note', '--file', '--liquid'];
  const ready = stage(area);
  (async () => {
    for (;;) {
      await ready();
      pool.fill(0);
      for (const row of rows) row.classList.remove('done');
      await rest(900);
      for (const [i, row] of rows.entries()) {
        await ready();
        row.classList.add('done');
        move(row.firstElementChild, [{ transform: 'scale(.6)' }, { transform: 'none' }], lively);
        pool.fill((i + 1) / rows.length);
        await rest(i ? 420 : 1300);
      }
      for (let i = 0; i < 26; i++) {
        const size = 7 + Math.random() * 8, shard = make('i', { class: 'shard' });
        Object.assign(shard.style, { width: `${size}px`, height: `${size}px`, left: `${Math.random() * 100}%`, top: '-20px', background: `var(${colours[i % colours.length]})` });
        area.append(shard);
        const turn = Math.random() * 500 - 250;
        move(shard, [{ transform: 'none' }, { transform: `translate(${Math.random() * 40 - 20}px, 250px) rotate(${turn}deg)` }], { duration: 1300 + Math.random() * 900, easing: 'cubic-bezier(.4, 0, .9, .8)' }, { delay: Math.random() * 500 }).finished.finally(() => shard.remove());
      }
      await rest(3200);
    }
  })();
}
