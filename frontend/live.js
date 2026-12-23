import { calm } from './motion.js';
import { make } from './page.js';

const root = document.documentElement;
const colour = name => getComputedStyle(root).getPropertyValue(name).trim();
const sharp = () => Math.min(2, devicePixelRatio || 1);

const REST = 9000;
let resting;
export const awake = () => root.classList.contains('awake');
function wake() {
  clearTimeout(resting);
  resting = setTimeout(() => root.classList.remove('awake'), REST);
  if (awake() || calm()) return;
  root.classList.add('awake');
  for (const pool of pools) pool.run();
}
for (const event of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus']) addEventListener(event, wake, { passive: true });
addEventListener('blur', () => root.classList.remove('awake'));

const lit = [];
export function light(element) {
  const spot = make('i');
  element.append(make('i', { class: 'light', 'aria-hidden': 'true' }, spot));
  lit.push({ element, spot });
}
let pointer, moving;
addEventListener('pointermove', event => {
  pointer = event;
  moving ??= requestAnimationFrame(() => {
    moving = undefined;
    const boxes = lit.map(({ element }) => element.getBoundingClientRect());
    lit.forEach(({ spot }, i) => { spot.style.transform = `translate(${pointer.clientX - boxes[i].left}px, ${pointer.clientY - boxes[i].top}px)`; });
  });
}, { passive: true });

const pools = new Set();
const PARTS = 22;

export function tank(size = 52, { low = .12 } = {}) {
  const canvas = make('canvas'), brush = canvas.getContext('2d');
  const element = make('div', { class: 'tank', 'aria-hidden': 'true' }, canvas);
  const height = new Float32Array(PARTS), speed = new Float32Array(PARTS);
  let level = 0, push = 0, goal = 0, time = 0, last = 0, frame = 0, shade = '', paint;

  function step() {
    push = (push + (goal - level) * .035) * .86;
    level += push;
    for (let i = 0; i < PARTS; i++) {
      const left = height[i - 1] ?? height[i], right = height[i + 1] ?? height[i];
      speed[i] = (speed[i] + (left + right - 2 * height[i]) * .16 - height[i] * .018) * .975;
    }
    for (let i = 0; i < PARTS; i++) height[i] += speed[i];
  }

  function wave(offset, swell) {
    const top = size * (1 - level * 1.02) + 1, gap = size / (PARTS - 1);
    brush.beginPath();
    brush.moveTo(0, size);
    for (let i = 0; i < PARTS; i++) brush.lineTo(i * gap, top + height[i] + Math.sin(i * .5 + time * 2.1 + offset) * swell);
    brush.lineTo(size, size);
    brush.closePath();
  }

  function draw() {
    const scale = sharp();
    if (canvas.width !== size * scale) canvas.width = canvas.height = size * scale;
    const accent = colour('--accent');
    if (accent !== shade) {
      shade = accent;
      paint = brush.createLinearGradient(0, 0, 0, size);
      paint.addColorStop(0, colour('--liquid'));
      paint.addColorStop(1, accent);
    }
    brush.setTransform(scale, 0, 0, scale, 0, 0);
    brush.clearRect(0, 0, size, size);
    if (level < .004) return;
    const swell = (level > .97 ? .4 : 1.3) * Math.max(1, size / 90);
    brush.fillStyle = paint;
    brush.globalAlpha = .45;
    wave(2.4, swell * 1.3);
    brush.fill();
    brush.globalAlpha = .95;
    wave(0, swell);
    brush.fill();
    brush.globalAlpha = .75;
    brush.strokeStyle = '#fff';
    brush.lineWidth = 1.2;
    brush.stroke();
    brush.globalAlpha = 1;
  }

  function busy() {
    let sum = Math.abs(goal - level) * 40 + Math.abs(push) * 40;
    for (let i = 0; i < PARTS; i++) sum += Math.abs(height[i]) + Math.abs(speed[i]);
    return sum > .3;
  }

  function loop(at) {
    const passed = Math.min(50, at - last);
    last = at;
    time += passed / 1000;
    for (let n = Math.max(1, Math.round(passed / 8)); n > 0; n--) step();
    draw();
    frame = canvas.isConnected && !document.hidden && (busy() || awake()) ? requestAnimationFrame(loop) : 0;
  }

  const pool = {
    element,
    shown: done => done && Math.max(low, done),
    end: () => pools.delete(pool),
    run() {
      if (calm()) { level = goal; push = 0; height.fill(0); return draw(); }
      if (!frame && canvas.isConnected) { last = performance.now(); frame = requestAnimationFrame(loop); }
    },
    fill(done) {
      const part = pool.shown(done);
      if (part === goal) return;
      const rise = part - goal;
      goal = part;
      if (!calm()) for (let i = 0; i < PARTS; i++) speed[i] -= Math.sin(i / PARTS * Math.PI) * Math.sign(rise) * 1.6;
      pool.run();
    },
    poke(x, force = 2.2) {
      const at = Math.round(x / size * (PARTS - 1));
      for (let i = -2; i <= 2; i++) if (speed[at + i] !== undefined) speed[at + i] += force / (1 + Math.abs(i));
      pool.run();
    },
    recolour() { shade = ''; pool.run(); },
  };
  let before = 0;
  element.addEventListener('pointermove', event => {
    const x = event.offsetX;
    if (Math.abs(x - before) > 3) pool.poke(x, .9);
    before = x;
  });
  element.addEventListener('pointerdown', event => pool.poke(event.offsetX, 6));
  pools.add(pool);
  return pool;
}
export const recolour = () => { for (const pool of pools) pool.recolour(); };

const stage = make('canvas', { class: 'stage', 'aria-hidden': 'true' }), pen = stage.getContext('2d');
const bits = [];
let playing = 0, clock = 0;

function throwBits(list) {
  if (calm()) return;
  bits.push(...list);
  if (playing) return;
  document.body.append(stage);
  stage.width = innerWidth * sharp();
  stage.height = innerHeight * sharp();
  clock = performance.now();
  playing = requestAnimationFrame(play);
}

function play(at) {
  const passed = Math.min(90, at - clock) / 1000, scale = sharp();
  clock = at;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, stage.width, stage.height);
  for (let i = bits.length - 1; i >= 0; i--) {
    const bit = bits[i];
    bit.age += passed;
    if (bit.age < 0) continue;
    if (bit.age > bit.life || bit.y > innerHeight + 40) { bits.splice(i, 1); continue; }
    bit.vy += bit.weight * passed;
    bit.vx *= 1 - bit.drag * passed;
    bit.vy *= 1 - bit.drag * passed;
    bit.x += bit.vx * passed;
    bit.y += bit.vy * passed;
    bit.turn += bit.spin * passed;
    const flat = bit.flip ? Math.cos(bit.age * bit.flip) : 1, cos = Math.cos(bit.turn) * scale, sin = Math.sin(bit.turn) * scale, half = bit.size / 2;
    pen.setTransform(cos * flat, sin * flat, -sin, cos, bit.x * scale, bit.y * scale);
    const fade = Math.min(1, (bit.life - bit.age) / (bit.life * .35));
    pen.globalAlpha = .85 * fade;
    pen.fillStyle = bit.colour;
    pen.beginPath();
    pen.roundRect(-half, -half, bit.size, bit.size, bit.size * .24);
    pen.fill();
    pen.globalAlpha = .7 * fade;
    pen.strokeStyle = '#fff';
    pen.lineWidth = 1;
    pen.beginPath();
    pen.moveTo(-half + .8, half - 1.5);
    pen.lineTo(-half + .8, -half + .8);
    pen.lineTo(half - 1.5, -half + .8);
    pen.stroke();
  }
  if (bits.length) playing = requestAnimationFrame(play);
  else { playing = 0; stage.remove(); }
}

const between = (low, high) => low + Math.random() * (high - low);
const colours = () => ['--accent', '--event', '--note', '--file', '--liquid'].map(colour);

export function burst(x, y, many = 12) {
  const shades = colours();
  throwBits(Array.from({ length: many }, (_, i) => {
    const angle = i / many * Math.PI * 2 + between(-.25, .25), force = between(130, 290);
    return { x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force - 70, weight: 720, drag: 1.6, size: between(5, 11), turn: angle, spin: between(-9, 9), age: 0, life: between(.5, .85), colour: shades[i % shades.length] };
  }));
}

export function rain() {
  const shades = colours();
  throwBits(Array.from({ length: 90 }, (_, i) => ({
    x: between(0, innerWidth), y: -20, vx: between(-40, 40), vy: between(60, 260), weight: 260, drag: .7, size: between(7, 16), turn: between(0, 6), spin: between(-3, 3), flip: between(3, 8), age: -between(0, .7), life: between(2, 3.1), colour: shades[i % shades.length],
  })));
}
