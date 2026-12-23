import { make } from './page.js';
import { drawMaths } from './maths.js';

const KEYS = [['x²', '^{|}', 'Power'], ['xₙ', '_{|}', 'Small below'], ['½', '\\frac{|}{}', 'Fraction'], ['√', '\\sqrt{|}', 'Square root'], ['×', '\\times ', 'Times'], ['÷', '\\div ', 'Divided by'], ['±', '\\pm ', 'Plus or minus'], ['≤', '\\le ', 'At most'], ['≥', '\\ge ', 'At least'], ['≠', '\\ne ', 'Not equal'], ['≈', '\\approx ', 'About'], ['π', '\\pi ', 'Pi'], ['θ', '\\theta ', 'Theta'], ['Δ', '\\Delta ', 'Delta'], ['∞', '\\infty ', 'Infinity'], ['∑', '\\sum_{|}^{}', 'Sum'], ['∫', '\\int_{|}^{}', 'Integral'], ['lim', '\\lim_{|}', 'Limit'], ['→', '\\to ', 'Arrow'], ['( )', '\\left(|\\right)', 'Tall brackets'], ['[ ]', '\\begin{bmatrix}|&\\\\&\\end{bmatrix}', 'Matrix']];

export function mathsPad({ tex, change, done, big }) {
  const shown = make('div', { class: 'sum-shown' }), input = make('textarea', { rows: 1, value: tex, spellcheck: false, placeholder: 'x^2 + y^2 = r^2', 'aria-label': 'Maths' });
  const fit = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight}px`; };
  const draw = () => { shown.replaceChildren(input.value.trim() ? drawMaths(input.value, big) : make('small', {}, 'Type the maths, or press the buttons')); fit(); };
  const put = made => {
    const [start, end] = [input.selectionStart, input.selectionEnd], held = input.value.slice(start, end), text = made.replace('|', held), at = made.indexOf('|');
    input.setRangeText(text, start, end, 'end');
    if (at >= 0) input.setSelectionRange(start + at + held.length, start + at + held.length);
    input.dispatchEvent(new Event('input'));
    input.focus();
  };
  const next = () => { const from = input.selectionStart, hole = input.value.indexOf('{}', from); if (hole < 0) return false; input.setSelectionRange(hole + 1, hole + 1); return true; };
  input.addEventListener('input', () => { draw(); change(input.value.trim()); });
  input.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Tab' && next()) event.preventDefault();
    else if (event.key === 'Escape' || event.key === 'Enter' && !(big && event.shiftKey)) { event.preventDefault(); done(); }
  });
  const root = make('div', { class: 'sum-pad' }, !big && shown, input,
    make('div', { class: 'sum-keys' }, KEYS.map(([sign, made, name]) => make('button', { type: 'button', title: name, 'aria-label': name, onpointerdown: event => event.preventDefault(), onclick: () => put(made) }, sign))));
  draw();
  requestAnimationFrame(fit);
  return { root, shown, focus: () => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); fit(); } };
}
