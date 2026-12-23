import { shade, paint, toHsl, fromHsl } from './colours.js';
import { make, round } from './page.js';
import { move, lively, smooth } from './motion.js';

const PLAIN = { black: ['Black', '#000000'], graphite: ['Graphite', '#1d1d20'], navy: ['Navy', '#0b1733'], white: ['White', '#ffffff'], paper: ['Paper', '#f7f1e6'] };
const START = { colour: ['#1f4d3a'], mix: ['#ffb3c7', '#b8c7ff', '#bff0dc'] };
const MOST = 4;

export const made = (kind, colours) => kind ? { kind, colours, ...shade(colours) } : { kind: '', colours: [], shades: [], dark: false };

const root = document.documentElement;
let worn = [];
export function wear(background, look) {
  for (const name of worn) root.style.removeProperty(name);
  worn = [];
  if (!background?.kind) return;
  const sample = make('i', { 'data-theme': look, hidden: true });
  document.body.append(sample);
  const style = getComputedStyle(sample), colour = name => style.getPropertyValue(name).trim();
  const values = paint(background, { accent: colour('--accent'), event: colour('--event'), note: colour('--note'), file: colour('--file') });
  sample.remove();
  worn = Object.keys(values);
  for (const [name, value] of Object.entries(values)) root.style.setProperty(name, value);
}

const wash = shades => shades.length < 2 ? shades[0] : [`radial-gradient(circle at 0 0, ${shades[0]}, transparent 70%)`, `radial-gradient(circle at 100% 0, ${shades[1]}, transparent 70%)`, `radial-gradient(circle at 100% 100%, ${shades[2 % shades.length]}, transparent 70%)`, `radial-gradient(circle at 0 100%, ${shades[3 % shades.length]}, transparent 70%)`, shades[0]].join(', ');

export function chooser(now, change) {
  const tiles = make('div', { class: 'grounds', role: 'radiogroup', 'aria-label': 'Background' }), editor = make('div', { class: 'mixer', hidden: true });
  const own = { colour: START.colour, mix: START.mix };
  let at = 0;
  const names = [['', 'From the look'], ...Object.entries(PLAIN).map(([kind, [label]]) => [kind, label]), ['colour', 'My colour'], ['mix', 'My mix']];
  const coloursOf = kind => PLAIN[kind] ? [PLAIN[kind][1]] : own[kind] ?? [];
  tiles.append(...names.map(([kind, label]) => make('button', { type: 'button', role: 'radio', value: kind, onclick: event => {
    const box = event.currentTarget.getBoundingClientRect();
    at = 0;
    change(made(kind, coloursOf(kind)), box.left + box.width / 2, box.top + 28);
    draw();
  } }, make('div', { class: 'face' }), label)));

  const slide = (name, label, most) => {
    const input = make('input', { type: 'range', min: '0', max: String(most), 'aria-label': label });
    input.addEventListener('input', () => {
      const { kind } = now(), colours = [...own[kind]], hsl = Object.fromEntries(sliders.map(([part, slider]) => [part, Number(slider.value)]));
      colours[at] = fromHsl(hsl);
      own[kind] = colours;
      change(made(kind, colours));
      draw(name);
    });
    return [name, input, label];
  };
  const sliders = [slide('hue', 'Colour', 359), slide('strength', 'Strength', 100), slide('light', 'Dark to light', 100)];
  const dots = make('div', { class: 'dots' });
  editor.append(dots, ...sliders.map(([, input, label]) => make('label', {}, make('span', {}, label), input)));

  function draw(held) {
    const { kind, colours } = now();
    if (own[kind] && colours.length) own[kind] = colours;
    for (const tile of tiles.children) {
      tile.setAttribute('aria-checked', String(tile.value === (kind ?? '')));
      const { shades } = made(tile.value, coloursOf(tile.value));
      tile.firstElementChild.style.background = tile.value ? wash(shades) : '';
      tile.firstElementChild.classList.toggle('from-look', !tile.value);
    }
    const opens = !!own[kind];
    if (opens && editor.hidden) requestAnimationFrame(() => { editor.scrollIntoView({ block: 'nearest' }); move(editor, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], smooth); });
    editor.hidden = !opens;
    if (!opens) return;
    at = Math.min(at, colours.length - 1);
    dots.hidden = kind !== 'mix';
    if (kind === 'mix') {
      dots.replaceChildren(...colours.map((colour, n) => make('span', { class: 'dot' }, make('button', { type: 'button', 'aria-label': `Colour ${n + 1}`, 'aria-pressed': String(n === at), style: `background:${colour}`, onclick: () => { at = n; draw(); } }),
        colours.length > 2 && round('close', 'Remove this colour', () => { own.mix = colours.filter((_, i) => i !== n); change(made('mix', own.mix)); draw(); }))),
      ...colours.length < MOST ? [round('plus', 'Add a colour', () => { own.mix = [...colours, fromHsl({ hue: Math.round(Math.random() * 359), strength: 75, light: made('mix', colours).dark ? 22 : 84 })]; at = own.mix.length - 1; change(made('mix', own.mix)); draw(); move(dots.children[at], [{ transform: 'scale(.4)' }, { transform: 'none' }], lively); })] : []);
    }
    const hsl = toHsl(colours[at]);
    if (!held) for (const [name, input] of sliders) input.value = String(hsl[name]);
    const [hue, strength, light] = sliders.map(([, input]) => Number(input.value));
    editor.style.setProperty('--whole', fromHsl({ hue, strength: 100, light: 50 }));
    editor.style.setProperty('--faded', fromHsl({ hue, strength: 0, light }));
    editor.style.setProperty('--full', fromHsl({ hue, strength: 100, light }));
    editor.style.setProperty('--mid', fromHsl({ hue, strength, light: 50 }));
  }
  return { root: make('div', {}, tiles, editor), draw };
}
