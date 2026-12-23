import * as planner from './planner.js';
import * as dates from './dates.js';
import { summary, shift, span, showAmount } from './numbers.js';
import { move, smooth, bump } from './motion.js';
import { $, make, icon, round, fill, write } from './page.js';

const NAMES = { week: 'week', month: 'month', year: 'year' };
const svg = (tag, props) => { const element = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [name, value] of Object.entries(props)) element.setAttribute(name, value); return element; };

export function chartsPage({ now, openPop, closePop, toast, typeOut, readIn }) {
  let range = 'week', day = now(), tipFor;
  const title = make('h1'), under = make('p');
  const ranges = make('div', { class: 'choice', role: 'radiogroup', 'aria-label': 'Show' }, Object.keys(NAMES).map(name => make('button', { type: 'button', role: 'radio', value: name, onclick: () => { range = name; day = now(); turned(0); } }, name[0].toUpperCase() + name.slice(1))));
  const back = round('left', 'Earlier', () => { day = shift(range, day, -1); turned(-1); });
  const ahead = round('right', 'Later', () => { day = [shift(range, day, 1), now()].sort()[0]; turned(1); });
  const cards = make('div', { class: 'charts' });
  const tip = make('div', { class: 'tip', role: 'presentation', hidden: true });
  const root = make('div', { class: 'charts-page' }, make('header', { class: 'top' }, make('div', {}, title, under), ranges, back, ahead), cards);
  root.addEventListener('pointerleave', () => showTip());
  root.addEventListener('focusout', () => showTip());

  function turned(way) {
    closePop();
    showTip();
    update();
    if (way) move(cards, [{ opacity: 0, transform: `translateX(${way * 34}px)` }, { opacity: 1, transform: 'none' }], smooth);
  }

  const amount = (chart, value, small) => chart.key === 'done' ? String(value) : showAmount(value, chart.unit, small);
  const nameStep = step => range === 'year' ? dates.monthYear(`${step}-01`) : dates.nameDay(step, now());
  const label = step => range === 'year' ? dates.monthName(`${step}-01`).slice(0, 1) : range === 'week' ? dates.shortWeekday(step) : (Number(step.slice(8)) - 1) % 7 ? '' : String(Number(step.slice(8)));

  function compared(chart, got) {
    if (chart.level) {
      if (!got.last || got.first === got.last) return '';
      const change = Math.round((got.last.amount - got.first.amount) * 100) / 100;
      return change ? `${change > 0 ? 'Up' : 'Down'} ${amount(chart, Math.abs(change))} since ${dates.shortDate(got.first.day)}` : `The same as on ${dates.shortDate(got.first.day)}`;
    }
    if (got.before === null) return '';
    const change = Math.round((got.amount - got.before) * 1000) / 1000, than = got.running ? `by this time last ${NAMES[range]}` : `the ${NAMES[range]} before`;
    return change ? `${amount(chart, Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${than}` : `The same as ${than}`;
  }

  function showTip(button, chart, value) {
    tip.hidden = !button;
    tipFor?.classList.remove('hot');
    tipFor = button;
    if (!button) return tip.remove();
    button.classList.add('hot');
    if (!tip.isConnected) document.body.append(tip);
    tip.replaceChildren(make('b', {}, value.value === null ? 'Nothing' : amount(chart, value.value)), make('small', {}, nameStep(value.step)));
    const at = button.getBoundingClientRect(), size = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(innerWidth - size.width - 8, at.left + at.width / 2 - size.width / 2))}px`;
    tip.style.top = `${at.top - size.height - 6}px`;
  }

  function list(key, step, anchor) {
    const find = () => key === 'done' ? planner.doneChart() : planner.allCharts().find(chart => chart.key === key);
    const rows = make('ul'), input = make('input', { 'aria-label': 'Add a number', placeholder: 'Add a number…' }), chart = find();
    const form = make('form', { onsubmit: event => {
      event.preventDefault();
      const got = readIn(`${chart.name} ${input.value}`, step);
      if (!got) return bump(form);
      input.value = '';
      planner.addNumber({ ...got, name: chart.name, unit: ['₹', '$', '€', '£', 'money'].includes(got.unit) ? got.unit : chart.unit, day: step });
    } }, icon('plus'), input);
    const refresh = () => {
      const entries = find()?.entries.filter(entry => entry.day === step) ?? [];
      fill(rows, entries.length ? entries : [{ id: 'none' }], entry => `e:${entry.id}`, entry => entry.id === 'none' ? make('li', { class: 'hint' }, 'Nothing on this day.')
        : make('li', { class: 'entry' }, make('b'), make('span'), key !== 'done' && round('close', 'Remove', () => forget([entry.id]))), (row, entry) => {
        if (entry.id === 'none') return;
        write($('b', row), key === 'done' ? '' : showAmount(entry.amount, entry.unit));
        $('b', row).hidden = key === 'done';
        write($('span', row), key === 'done' ? entry.text : entry.about);
      });
    };
    refresh();
    openPop(anchor, make('div', { class: 'pop dayroom' }, make('h2', {}, `${chart.name}, ${dates.nameDay(step, now())}`), rows, key !== 'done' && form), refresh);
    if (key !== 'done') input.focus({ preventScroll: true });
  }

  function forget(ids, name) {
    const gone = planner.removeNumbers(ids);
    if (gone.length) toast(name ? `Removed the ${name} chart` : `Removed ${showAmount(gone[0].amount, gone[0].unit)}`, 'Undo', () => planner.bringBack('numbers', ...gone));
  }

  function card(chart) {
    const plot = make('div', { class: 'plot' });
    return make('article', { class: 'chart tile' }, make('header', {}, make('h2'), chart.key !== 'done' && round('bin', 'Remove this chart', () => forget(planner.allCharts().find(c => c.key === chart.key).entries.map(e => e.id), chart.name))),
      make('strong'), make('p'), plot, make('ul', { class: 'parts' }));
  }

  function bars(plot, chart, got, part, peak) {
    while (plot.children.length > got.values.length) plot.lastElementChild.remove();
    got.values.forEach((value, n) => {
      const button = plot.children[n] ?? plot.appendChild(make('button', { type: 'button' }, make('i'), make('b'), make('small')));
      const show = () => showTip(button, chart, value);
      button.onpointerenter = show;
      button.onfocus = show;
      button.onclick = () => {
        showTip();
        if (value.ahead) return;
        if (range !== 'year') return list(chart.key, value.step, button);
        range = 'month';
        day = [`${value.step}-01`, now()].sort()[0];
        turned(0);
      };
      button.classList.toggle('now', value.step === now().slice(0, value.step.length));
      button.classList.toggle('ahead', value.ahead);
      button.setAttribute('aria-label', `${nameStep(value.step)}: ${value.value === null ? 'nothing' : amount(chart, value.value)}`);
      const height = value.value === null ? 0 : Math.max(.02, part(value.value));
      button.style.setProperty('--h', height);
      button.classList.toggle('none', value.value === null);
      write($('b', button), value === peak ? amount(chart, value.value, true) : '');
      $('b', button).classList.toggle('wide', $('b', button).textContent.length > 4);
      write($('small', button), label(value.step));
    });
    plot.querySelector('svg')?.remove();
    if (!chart.level) return;
    const points = got.values.flatMap((value, n) => value.value === null ? [] : [[(n + .5) / got.values.length * 100, (1 - part(value.value)) * 100]]);
    const line = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    if (points.length > 1) line.append(svg('polyline', { points: points.map(p => p.join()).join(' ') }));
    plot.append(line);
  }

  function update() {
    if (day > now()) day = now();
    const { from, to } = span(range, day), running = now() >= from && now() <= to;
    write(title, running ? `This ${NAMES[range]}` : range === 'year' ? from.slice(0, 4) : range === 'month' ? dates.monthYear(from) : `${dates.shortDate(from)} to ${dates.shortDate(to)}`);
    write(under, running ? range === 'year' ? from.slice(0, 4) : range === 'month' ? dates.monthYear(from) : `${dates.shortDate(from)} to ${dates.shortDate(to)}` : '');
    for (const button of ranges.children) button.setAttribute('aria-checked', String(button.value === range));
    ahead.disabled = running;
    const all = [planner.doneChart(), ...planner.allCharts()];
    fill(cards, [...all, { key: 'hint' }], chart => `k:${chart.key}`, chart => chart.key === 'hint' ? hint() : card(chart), (element, chart) => {
      if (chart.key === 'hint') return void element.classList.toggle('small', all.length > 1);
      const got = summary(chart, range, day, now()), known = got.values.flatMap(v => v.value === null ? [] : [v.value]);
      write($('h2', element), chart.name);
      write($('strong', element), got.amount === null ? 'No number' : amount(chart, got.amount));
      write($('p', element), compared(chart, got) || (got.entries.length ? '\u00a0' : `Nothing ${running ? 'this' : 'that'} ${NAMES[range]}${running ? ' yet' : ''}`));
      const top = Math.max(0, ...known), low = known.length ? Math.min(...known) : 0, gap = top - low || top || 1;
      const floor = chart.level ? low - gap * .3 : 0, high = chart.level ? top + gap * .1 : top || 1;
      const peak = chart.level ? got.values.filter(v => v.value !== null).at(-1) : top ? got.values.find(v => v.value === top) : undefined;
      const plot = $('.plot', element);
      plot.className = `plot by-${range}${chart.level ? ' level' : ''}${chart.level && known.at(-2) > known.at(-1) ? ' falling' : ''}`;
      bars(plot, chart, got, value => (value - floor) / (high - floor), peak);
      const some = got.parts.length > 1 ? got.parts : [], rest = some.slice(4), shown = rest.length > 1 ? [...some.slice(0, 4), { name: 'The rest', amount: rest.reduce((sum, p) => sum + p.amount, 0) }] : some;
      fill($('.parts', element), shown, p => `a:${chart.key}:${p.name.toLowerCase()}`, () => make('li', { 'data-still': true }, make('span'), make('i', {}, make('i')), make('small')), (row, p) => {
        write($('span', row), p.name);
        write($('small', row), amount(chart, p.amount));
        row.style.setProperty('--w', p.amount / shown.reduce((most, other) => Math.max(most, other.amount), 0));
      });
    });
  }

  const hint = () => make('article', { class: 'chart hint-card' }, make('div', { class: 'art' }, icon('chart')), make('h2', {}, 'Count anything'), make('p', {}, 'Type it in the box above and the chart draws itself.'),
    make('div', { class: 'tries' }, ['spent 450 food', 'studied 3h', 'walked 5 km', 'weight 62 kg'].map(words => make('button', { class: 'soft', type: 'button', onclick: () => typeOut(words) }, words))));

  const cheer = key => { const element = [...cards.children].find(c => c.dataset.key === `k:${key}`); element?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); bump($('strong', element ?? cards)); };
  return { root, update, cheer, home: () => { day = now(); } };
}
