import * as planner from './planner.js';
import { bump, shake } from './motion.js';
import { $, make, icon, round, fill, write, tick } from './page.js';
import { burst } from './live.js';

const clean = text => text.trim().replace(/^[-•*]\s+/, '').replace(/\s+/g, ' ');
export const count = item => ({ done: item.steps.filter(s => s.done).length, all: item.steps.length });

const svg = (tag, props) => { const element = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [name, value] of Object.entries(props)) element.setAttribute(name, value); return element; };

export function ring(click) {
  const art = svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' });
  art.append(svg('circle', { cx: 10, cy: 10, r: 7.5, pathLength: 1 }), svg('circle', { cx: 10, cy: 10, r: 7.5, pathLength: 1 }));
  return make('button', { class: 'ring', type: 'button', onclick: click }, art, make('span'));
}

export function updateRing(button, item, open) {
  const { done, all } = count(item), said = `${done}/${all}`;
  button.hidden = !all;
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', `${done} of ${all} steps done`);
  button.title = open ? 'Hide the steps' : 'Show the steps';
  button.style.setProperty('--part', all ? done / all : 0);
  button.classList.toggle('full', !!all && done === all);
  if (button.lastElementChild.textContent && button.lastElementChild.textContent !== said && all) bump(button.firstElementChild);
  write(button.lastElementChild, said);
}

export function stepList(id, { allDone = () => {}, mark = 's' } = {}) {
  const list = make('ul'), input = make('input', { placeholder: 'Add a step…', 'aria-label': 'Add a step', autocomplete: 'off', spellcheck: false });
  const form = make('form', { onsubmit: event => {
    event.preventDefault();
    const text = clean(input.value);
    if (!text) return shake(form);
    input.value = '';
    planner.addSteps(id, [text]);
  } }, icon('plus'), input);
  input.addEventListener('paste', event => {
    const lines = event.clipboardData.getData('text').split('\n').map(clean).filter(Boolean);
    if (lines.length < 2) return;
    event.preventDefault();
    planner.addSteps(id, lines);
  });
  input.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); input.blur(); } });

  const row = step => {
    const name = make('input', { class: 'step-name', 'aria-label': 'Step', autocomplete: 'off', spellcheck: false });
    const save = () => {
      const text = clean(name.value), old = planner.item(id)?.steps.find(s => s.id === step.id);
      if (!old || text === old.text) return;
      text ? planner.editStep(id, step.id, { text }) : planner.removeStep(id, step.id);
    };
    name.addEventListener('blur', save);
    name.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Enter') { event.preventDefault(); save(); input.focus(); }
      if (event.key === 'Escape') { name.value = planner.item(id).steps.find(s => s.id === step.id).text; name.blur(); }
    });
    const check = tick(step.done, () => {
      const old = planner.item(id).steps.find(s => s.id === step.id), spot = $('i', check), at = spot.getBoundingClientRect();
      if (!old.done) { bump(spot); burst(at.left + at.width / 2, at.top + at.height / 2, 7); }
      planner.editStep(id, step.id, { done: !old.done });
      const { done, all } = count(planner.item(id));
      if (!old.done && done === all) allDone();
    });
    return make('li', { class: 'step' }, check, name, round('close', 'Remove this step', () => planner.removeStep(id, step.id)));
  };

  const root = make('div', { class: 'steps' }, list, form);
  const update = item => fill(list, item.steps, s => `${mark}:${s.id}`, row, (element, step) => {
    element.classList.toggle('done', step.done);
    $('.check', element).setAttribute('aria-checked', String(step.done));
    $('.check', element).setAttribute('aria-label', step.text);
    const name = $('.step-name', element);
    if (document.activeElement !== name && name.value !== step.text) name.value = step.text;
  });
  return { root, update, focus: () => input.focus({ preventScroll: true }) };
}
