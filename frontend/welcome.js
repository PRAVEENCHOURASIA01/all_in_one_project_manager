import { move, smooth, lively, quick, calm } from './motion.js';
import { $, make, write } from './page.js';

export function greeting() {
  const hour = new Date().getHours();
  return hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function corner(name) {
  write($('#greeting'), name ? greeting() : '');
  write($('#name'), name || greeting());
  $('#greeting').hidden = !name;
}

const PANELS = [['#top', 0, -46], ['aside', -60, 0], ['main', 0, 70], ['.rail', 60, 0]];

function arrive() {
  document.body.classList.remove('arriving');
  PANELS.forEach(([what, x, y], i) => move($(what), [{ opacity: 0, transform: `translate(${x}px, ${y}px) scale(.97)` }, { opacity: 1, transform: 'none' }], smooth, { delay: 90 + i * 55 }));
}

const letters = text => [...text].map(letter => make('span', {}, letter === ' ' ? '\u00a0' : letter));

function slide(from, to) {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), size = parseFloat(getComputedStyle(to).fontSize) / parseFloat(getComputedStyle(from).fontSize);
  from.style.transformOrigin = '0 0';
  return move(from, [{ transform: 'none' }, { transform: `translate(${b.left - a.left}px, ${b.top + b.height / 2 - a.top - a.height * size / 2}px) scale(${size})` }], { duration: 760, easing: 'cubic-bezier(.6, 0, .12, 1)' }, { fill: 'both' }).finished;
}

export async function hello(name) {
  corner(name);
  if (calm()) return arrive();
  const small = make('p', {}, name ? greeting() : ''), big = make('h1', { 'aria-label': name || greeting() }, letters(name || greeting()));
  const cube = make('i', { class: 'cube' }), screen = make('div', { class: 'hello' }, cube, make('div', { class: 'said' }, small, big));
  document.body.append(screen);
  inside(big, cube.offsetWidth * .84);
  move(cube, [{ opacity: 0, transform: 'scale(.6) rotate(-14deg)' }, { opacity: 1, transform: 'none' }], smooth);
  move(small, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], smooth, { delay: 60 });
  [...big.children].forEach((letter, i) => move(letter, [{ opacity: 0, transform: 'translateY(46px) scale(.7) rotate(7deg)' }, { opacity: 1, transform: 'none' }], lively, { delay: 130 + i * 34 }));
  await new Promise(done => {
    const go = () => { clearTimeout(timer); removeEventListener('keydown', go, true); removeEventListener('pointerdown', go, true); done(); };
    const timer = setTimeout(go, 1050 + big.children.length * 34);
    addEventListener('keydown', go, true);
    addEventListener('pointerdown', go, true);
  });
  $('#who').classList.add('waiting');
  const slides = [slide(big, $('#name'))];
  move(small, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-22px)' }], quick, { fill: 'both' });
  arrive();
  move(cube, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.5)' }], { duration: 420, easing: 'ease-in' }, { fill: 'both' });
  await Promise.all(slides);
  $('#who').classList.remove('waiting');
  if (name) move($('#greeting'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], smooth);
  screen.remove();
}

const inside = (text, room) => { const fits = room / text.offsetWidth; if (fits < 1) text.style.fontSize = `${parseFloat(getComputedStyle(text).fontSize) * fits}px`; };

export function meet(save) {
  const input = make('input', { maxLength: 24, 'aria-label': 'Your name', placeholder: 'Your name', autocomplete: 'off', spellcheck: false });
  const form = make('form', { class: 'meet' }, make('p', {}, 'Welcome to Upfront'), make('h1', {}, 'What should I call you?'),
    make('div', { class: 'ask' }, input, make('button', { class: 'soft main' }, 'Start')),
    make('small', {}, 'Your name and everything you write stay on this computer.'),
    make('button', { class: 'plain', type: 'button', onclick: () => done('') }, 'Skip'));
  const screen = make('div', { class: 'hello' }, make('i', { class: 'cube' }), form);
  document.body.append(screen);
  inside($('h1', form), form.offsetWidth - 48);
  move(form, [{ opacity: 0, transform: 'translateY(26px) scale(.96)' }, { opacity: 1, transform: 'none' }], smooth);
  input.focus();
  let over = false;
  async function done(name) {
    if (over) return;
    over = true;
    save(name);
    await move(form, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], quick, { fill: 'both' }).finished;
    screen.remove();
    hello(name);
  }
  form.addEventListener('submit', event => { event.preventDefault(); done(input.value.trim().replace(/\s+/g, ' ')); });
}
