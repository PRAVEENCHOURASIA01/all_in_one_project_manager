import * as backend from './backend.js';
import { read } from './marks.js';
import { slidesOf } from './deck.js';
import { toHtml, inlineHtml } from './html.js';
import { draw, foot, chart } from './out.js';
import { cover } from './cover.js';
import { make, round, write } from './page.js';
import { move, calm } from './motion.js';
import { nameOf } from './names.js';

const FITS = [1, .92, .84, .76, .69, .62, .56, .5, .45, .4], html = { picture: backend.picture, draw, foot, chart };

export function openSlides(note) {
  const name = nameOf(note), slides = slidesOf(name, read(note.text)), stage = make('div', { class: 'slide-stage', 'aria-live': 'polite' }), told = make('span'), parts = make('div', { class: 'slide-parts' }, slides.map((slide, n) => make('button', { type: 'button', tabIndex: -1, 'aria-label': `Slide ${n + 1}`, onclick: () => show(n) })));
  const back = round('left', 'Back', () => show(at - 1)), next = round('right', 'Next', () => show(at + 1)), whole = round('grow', 'Fill the screen', () => screen());
  const root = make('div', { class: 'room slides-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Slides of ${name}`, tabIndex: -1 }, stage, make('footer', { class: 'slide-foot' }, parts, make('div', { class: 'slide-acts' }, back, told, next, whole)), round('close', 'Close', () => page.away()));
  let at = -1, now, resting = 0, mine = false;

  function build(slide) {
    const inside = make('div', { class: `slide-words${slide.cover ? ' is-cover' : !slide.blocks.length ? ' is-part' : ''}` }), area = make('template');
    if (slide.cover) inside.append(make('h1', {}, name));
    else if (slide.head) { const head = make(slide.head.level === 1 ? 'h1' : 'h2'); head.innerHTML = inlineHtml(slide.head.inline, html); inside.append(head); }
    area.innerHTML = toHtml(slide.blocks, html);
    for (const link of area.content.querySelectorAll('a')) link.removeAttribute('href');
    const list = slide.start && area.content.querySelector('ol');
    if (list) list.start = slide.start;
    inside.append(area.content);
    for (const image of inside.querySelectorAll('img')) image.addEventListener('load', () => fit(inside));
    return make('section', { class: 'slide' }, inside);
  }
  function fit(inside) {
    const room = inside.parentElement;
    if (!room?.isConnected) return;
    for (const size of FITS) { inside.style.setProperty('--fit', size); if (inside.offsetHeight <= room.clientHeight && inside.scrollWidth <= inside.clientWidth + 1) break; }
  }
  function show(to) {
    if (to < 0 || to >= slides.length) { if (now) move(now, [{ transform: 'none' }, { transform: `translateX(${to < 0 ? 18 : -18}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); return; }
    if (to === at) return;
    const way = to > at ? 1 : -1, old = now, first = at < 0;
    at = to;
    now = build(slides[at]);
    stage.append(now);
    fit(now.firstElementChild);
    if (old) { old.inert = true; move(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${way * -6}%)` }], { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)' }, { fill: 'forwards' }).finished.finally(() => old.remove()); }
    move(now, [{ opacity: 0, transform: first ? 'scale(.97)' : `translateX(${way * 7}%)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)' }, { delay: old && !calm() ? 90 : 0 });
    write(told, `${at + 1} / ${slides.length}`);
    back.disabled = !at;
    next.disabled = at === slides.length - 1;
    [...parts.children].forEach((part, n) => { part.classList.toggle('gone-by', n < at); part.setAttribute('aria-current', String(n === at)); });
  }
  const full = () => document.documentElement.classList.contains('full');
  function screen() {
    if (full()) { mine = false; return backend.press('full').catch(() => {}); }
    mine = true;
    backend.press('fill').catch(() => {});
  }
  function wake() {
    root.classList.remove('still');
    clearTimeout(resting);
    resting = setTimeout(() => root.classList.add('still'), 2600);
  }
  stage.addEventListener('click', event => show(event.clientX < innerWidth / 3 ? at - 1 : at + 1));
  root.addEventListener('pointermove', wake);
  root.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const { key } = event, on = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(key), off = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(key);
    if (event.target.closest('button') && (key === ' ' || key === 'Enter')) return;
    if (on || off || key === 'Home' || key === 'End') event.preventDefault();
    if (on) show(at + 1);
    else if (off) show(at - 1);
    else if (key === 'Home') show(0);
    else if (key === 'End') show(slides.length - 1);
    else if (key.toLowerCase() === 'f') screen();
  });
  for (const bar of [parts, root.querySelector('.slide-acts')]) bar.addEventListener('mousedown', event => event.preventDefault());
  const sized = new ResizeObserver(() => { if (now) fit(now.firstElementChild); }), page = cover(root, { leave: () => { sized.disconnect(); clearTimeout(resting); if (mine && full()) backend.press('full').catch(() => {}); } });
  show(0);
  sized.observe(stage);
  root.focus({ preventScroll: true });
  wake();
}
