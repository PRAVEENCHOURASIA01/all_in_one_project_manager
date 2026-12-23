export const $ = (what, area = document) => area.querySelector(what);

export function make(tag, props = {}, ...inside) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false && name !== 'spellcheck' && name !== 'draggable') continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'class') element.className = value;
    else if (name in element && !name.startsWith('aria')) element[name] = value;
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...inside.flat().filter(part => part !== undefined && part !== null && part !== false));
  return element;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg'), use = document.createElementNS(SVG, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#${name}`);
  svg.append(use);
  return svg;
}

export function shape(tag, props = {}, ...inside) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(props)) if (value !== undefined && value !== false) element.setAttribute(name, value);
  element.append(...inside.filter(Boolean));
  return element;
}
export const round = (name, label, click) => make('button', { class: 'round', type: 'button', 'aria-label': label, title: label, onclick: click }, icon(name));

export function fill(list, records, key, create, update) {
  const have = new Map([...list.children].map(element => [element.dataset.key, element]));
  let spot = list.firstElementChild;
  for (const record of records) {
    const name = key(record);
    let element = have.get(name);
    if (!element) {
      element = create(record);
      element.dataset.key = name;
    }
    have.delete(name);
    update?.(element, record);
    if (element === spot) spot = spot.nextElementSibling;
    else list.insertBefore(element, spot);
  }
  for (const element of have.values()) element.remove();
}

export const write = (element, text) => { if (element.textContent !== text) element.textContent = text; };

export const LOOKS = { daylight: 'Daylight', night: 'Night', sunrise: 'Sunrise', meadow: 'Meadow', frost: 'Frost', lagoon: 'Lagoon', plum: 'Plum' };
const dark = matchMedia('(prefers-color-scheme: dark)');
export const lookOf = theme => LOOKS[theme] ? theme : dark.matches ? 'night' : 'daylight';
export const onSystemLook = heard => dark.addEventListener('change', heard);

export function tick(done, click) {
  return make('button', { class: 'check', type: 'button', role: 'checkbox', 'aria-checked': String(!!done), onclick: click }, make('i', {}, icon('tick')));
}
