import { make, round } from './page.js';
import { move, smooth } from './motion.js';

export function panel(id, title, { wide } = {}) {
  const tools = make('div', { class: 'panel-tools' }), inside = make('div', { class: 'inside' }), heading = make('h1', { id: `${id}-title` }, title);
  const element = make('dialog', { id, class: wide ? 'wide' : undefined, 'aria-labelledby': `${id}-title` }, make('header', {}, heading, tools, round('close', 'Close', () => element.close())), inside);
  element.addEventListener('click', event => event.target === element && element.close());
  document.body.append(element);
  return {
    element, inside, tools, heading,
    open() {
      if (element.open) return;
      element.showModal();
      move(element, [{ opacity: 0, transform: 'translateY(22px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
    },
    close: () => element.close(),
  };
}

export function sure(button, question, act) {
  const said = button.textContent;
  let timer;
  const rest = () => { clearTimeout(timer); button.classList.remove('sure'); button.textContent = said; };
  button.addEventListener('click', () => {
    if (button.classList.contains('sure')) { rest(); return act(); }
    button.classList.add('sure');
    button.textContent = question();
    move(button, [{ transform: 'scale(.94)' }, { transform: 'none' }], smooth);
    timer = setTimeout(rest, 5000);
  });
  button.addEventListener('blur', rest);
  return button;
}
