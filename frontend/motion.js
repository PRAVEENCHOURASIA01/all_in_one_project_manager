const less = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => less.matches || document.hidden;

const curves = CSS.supports('transition-timing-function', 'linear(0, 1)');

function spring(stiffness, damping) {
  const speed = Math.sqrt(stiffness), drag = damping / (2 * speed), swing = speed * Math.sqrt(1 - drag * drag);
  const at = t => 1 - Math.exp(-drag * speed * t) * (Math.cos(swing * t) + drag * speed / swing * Math.sin(swing * t));
  const seconds = Math.log(500) / (drag * speed);
  const points = Array.from({ length: 41 }, (_, i) => i === 40 ? 1 : +at(seconds * i / 40).toFixed(4));
  return { duration: Math.round(seconds * 1000), easing: curves ? `linear(${points})` : 'cubic-bezier(.2, .9, .25, 1)' };
}
export const smooth = spring(260, 29);
export const lively = spring(420, 25);
export const quick = { duration: 160, easing: 'cubic-bezier(.3, 0, .2, 1)' };

const root = document.documentElement.style;
for (const [name, motion] of Object.entries({ smooth, lively })) {
  root.setProperty(`--${name}`, `${motion.duration}ms ${motion.easing}`);
}

export function move(element, frames, motion = smooth, options = {}) {
  if (calm()) return { finished: Promise.resolve(), cancel() {} };
  const animation = element.animate(frames, { fill: 'backwards', ...motion, ...options });
  animation.finished.catch(() => {});
  return animation;
}

export const wait = ms => new Promise(done => setTimeout(done, calm() ? 0 : ms));

const layer = document.createElement('div');
layer.className = 'flying';
layer.setAttribute('aria-hidden', 'true');
document.body.append(layer);

const MOVES = '[data-key]:not([data-still])';
const visible = box => box.width && box.bottom > 0 && box.top < innerHeight;

export function glide(area, change, from = new Map()) {
  if (calm()) return change();
  const before = new Map();
  for (const element of area.querySelectorAll(MOVES)) before.set(element.dataset.key, { element, box: element.getBoundingClientRect() });
  change();
  const after = [...area.querySelectorAll(MOVES)];
  for (const element of after) for (const animation of element.getAnimations()) if (animation.id === 'glide') animation.cancel();
  const boxes = after.map(element => element.getBoundingClientRect());
  const kept = new Set();
  after.forEach((element, i) => {
    const key = element.dataset.key, box = boxes[i], old = from.get(key) ?? before.get(key)?.box;
    kept.add(key);
    if (!visible(box) && !(old && visible(old))) return;
    if (from.has(key)) {
      const animation = move(element, [{ transform: `translate(${old.left - box.left}px, ${old.top - box.top}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], smooth);
      animation.id = 'glide';
    } else if (old) {
      const x = old.left - box.left, y = old.top - box.top;
      if (Math.abs(x) > .5 || Math.abs(y) > .5) move(element, [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], smooth).id = 'glide';
    } else {
      move(element, [{ opacity: 0, transform: 'scale(.94) translateY(-6px)' }, { opacity: 1, transform: 'none' }], smooth).id = 'glide';
    }
  });
  for (const [key, { element, box }] of before) {
    if (kept.has(key) || element.isConnected || !visible(box) || element.dataset.gone === 'quiet') continue;
    const ghost = float(element, box);
    move(ghost, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.95)' }], quick, { fill: 'forwards' }).finished.finally(() => ghost.remove());
  }
}

function float(element, box) {
  Object.assign(element.style, { position: 'absolute', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, margin: 0 });
  element.removeAttribute('data-key');
  element.inert = true;
  layer.append(element);
  return element;
}

export async function fly(card, from, to) {
  if (calm() || !from || !to) return;
  card.classList.add('flyer');
  layer.append(card);
  const size = card.getBoundingClientRect();
  const start = [from.left, from.top + (from.height - size.height) / 2];
  const end = [to.left + to.width / 2 - size.width / 2, to.top + to.height / 2 - size.height / 2];
  const lift = Math.min(90, 30 + Math.abs(end[0] - start[0]) * .12);
  const steps = 24;
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, x = start[0] + (end[0] - start[0]) * t, y = start[1] + (end[1] - start[1]) * t - Math.sin(Math.PI * t) * lift;
    return { transform: `translate(${x}px, ${y}px) scale(${1 - .86 * t ** 2.2})`, opacity: t > .9 ? 1 - (t - .9) * 6 : 1 };
  });
  await move(card, frames, { duration: 520, easing: 'cubic-bezier(.45, .05, .35, 1)' }, { fill: 'both' }).finished.catch(() => {});
  card.remove();
}

export const bump = element => element && move(element, [{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: .3 }, { transform: 'scale(1)' }], lively);

export const shake = element => element && move(element, [0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 320, easing: 'ease-out' });

export function reveal(change, x, y) {
  if (calm() || !document.startViewTransition) return change();
  document.documentElement.dataset.reveal = x === undefined ? 'fade' : 'spread';
  const transition = document.startViewTransition(change);
  if (x !== undefined) {
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    transition.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 520, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
    )).catch(() => {});
  }
  transition.finished.catch(() => {}).finally(() => delete document.documentElement.dataset.reveal);
  if (x === undefined) transition.ready.catch(() => {});
}
