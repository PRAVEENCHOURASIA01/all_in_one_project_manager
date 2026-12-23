import { make, icon } from './page.js';
import { move, smooth, quick } from './motion.js';
import { plainText } from './plain.js';

let open;
export const menuOpen = () => open;

export function menu({ at, items, choose, empty = 'Nothing found', wide, find }) {
  open?.away();
  const list = make('div', { class: 'menu-list', role: 'listbox' }), seek = find && make('input', { class: 'line-input menu-find', placeholder: find, 'aria-label': find, spellcheck: false, autocomplete: 'off', oninput: () => { const words = plainText(seek.value).split(/\s+/).filter(Boolean); fill(items.filter(item => item.always || words.every(word => plainText(`${item.name} ${item.about ?? ''}`).includes(word)))); } }), element = make('div', { class: `pop menu${wide ? ' wide' : ''}` }, seek, list);
  let rows = [], on = 0;
  const mark = to => { on = Math.max(0, Math.min(rows.length - 1, to)); rows.forEach(({ row }, n) => row.setAttribute('aria-selected', String(n === on))); rows[on]?.row.scrollIntoView({ block: 'nearest' }); };
  function fill(next) {
    rows = [];
    let group;
    list.replaceChildren(...next.flatMap(item => {
      const row = make('button', { type: 'button', role: 'option', tabIndex: -1, onclick: () => pick(item) }, item.spot ? make('i', { class: 'spot', style: `--book:${item.spot}` }) : item.sheet ? make('i', { class: 'sheet' }) : item.icon ? icon(item.icon) : item.sign ? make('i', { class: 'sign' }, item.sign) : make('i'), make('span', {}, make('b', {}, item.name), item.about && make('small', {}, item.about)), item.keys && make('kbd', {}, item.keys));
      if (item.on !== undefined) row.setAttribute('aria-checked', String(!!item.on));
      const n = rows.push({ row, item }) - 1, head = item.group && item.group !== group ? [make('h3', {}, item.group)] : [];
      group = item.group;
      row.addEventListener('pointermove', () => on !== n && mark(n));
      return [...head, row];
    }));
    if (!rows.length) list.append(make('p', { class: 'hint' }, empty));
    mark(0);
    sit();
  }
  function sit() {
    const near = typeof at === 'function' ? at() : at.getBoundingClientRect?.() ?? at, size = element.getBoundingClientRect(), edge = 10;
    const width = element.offsetWidth, height = element.offsetHeight, below = innerHeight - edge - near.bottom - 6, above = near.top - edge - 6;
    const down = height <= below || below >= above;
    list.style.maxHeight = `${Math.max(120, Math.min(360, (down ? below : above) - 14))}px`;
    const tall = element.offsetHeight;
    Object.assign(element.style, { left: `${Math.max(edge, Math.min(innerWidth - width - edge, near.left))}px`, top: `${down ? near.bottom + 6 : near.top - 6 - tall}px`, transformOrigin: `16px ${down ? '0' : '100%'}` });
    return size;
  }
  function pick(item) { away(); choose(item); }
  function away() {
    if (open !== mine) return;
    open = undefined;
    removeEventListener('pointerdown', outside, true);
    element.inert = true;
    move(element, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.96)' }], quick, { fill: 'forwards' }).finished.finally(() => element.remove());
    mine.left?.();
  }
  const outside = event => { if (!element.contains(event.target)) away(); };
  element.addEventListener('pointerdown', event => event.target !== seek && event.preventDefault());
  const mine = {
    element, away, fill,
    key(event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); mark((on + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(1, rows.length)); return true; }
      if ((event.key === 'Enter' || event.key === 'Tab') && rows[on]) { event.preventDefault(); pick(rows[on].item); return true; }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); away(); return true; }
      return false;
    },
  };
  document.body.append(element);
  open = mine;
  fill(items);
  move(element, [{ opacity: 0, transform: 'scale(.94) translateY(-4px)' }, { opacity: 1, transform: 'none' }], smooth);
  addEventListener('pointerdown', outside, true);
  seek?.focus({ preventScroll: true });
  return mine;
}

addEventListener('keydown', event => { if (open && !event.target.closest?.('[contenteditable=true]')) open.key(event) && event.stopPropagation(); }, true);
