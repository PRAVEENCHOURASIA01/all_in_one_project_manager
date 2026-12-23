import { read } from './marks.js';
import { branches, lay, hidden, parents } from './tree.js';
import { SHADES } from './board.js';
import { lens } from './lens.js';
import { cover } from './cover.js';
import { make, icon, round, shape, write } from './page.js';
import { calm } from './motion.js';
import { nameOf, count } from './names.js';

const LOOK = [[19, 720, 21, 13, 270], [15.5, 660, 14, 9, 230], [14, 600, 12, 7, 220]], POINT = [13.5, 480, 11, 6, 230];
const seen = new WeakMap();
export const grown = note => { if (!seen.has(note)) { const { heads, points } = branches('', read(note.text)); seen.set(note, heads > 1 || points > 2); } return seen.get(note); };

export function openMind(note, { reach, print }) {
  const name = nameOf(note), blocks = read(note.text), family = getComputedStyle(document.body).fontFamily, brush = make('canvas').getContext('2d');
  const lines = shape('g'), boxes = shape('g'), world = shape('g', {}, lines, boxes), picture = shape('svg', { class: 'mind', role: 'group', 'aria-label': `Mind map of ${name}` }, world);
  const sky = make('div', { class: 'map-sky' }, picture), points = make('button', { type: 'button', class: 'pill', 'aria-pressed': 'true', onclick: () => { showing = !showing; points.setAttribute('aria-pressed', String(showing)); grow(); show(true); } }, icon('tick'), make('span', {}, 'Points')), folds = make('button', { type: 'button', class: 'pill', onclick: () => { const all = inner(); if (all.some(node => !shut.has(node.id))) for (const node of all) shut.add(node.id); else shut.clear(); show(true); } }, icon('bullets'), make('span'));
  const told = make('small');
  const root = make('div', { class: 'room map-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Mind map of ${name}` }, sky, make('header', { class: 'map-head' }, make('div', {}, make('b', {}, 'Mind map'), told)),
    make('footer', { class: 'map-foot' }, make('div', { class: 'map-legend' }, points, folds, make('button', { type: 'button', class: 'pill', onclick: () => paper() }, icon('print'), make('span', {}, 'Print or save as PDF'))), make('div', { class: 'wall-side' }, round('less', 'Smaller', () => view.by(1 / 1.3)), round('plus', 'Bigger', () => view.by(1.3)), round('fit', 'Show everything', () => whole(true)))),
    round('close', 'Close', () => page.away()));
  const view = lens(sky, { look: ({ x, y, zoom }) => world.setAttribute('transform', `translate(${x} ${y}) scale(${zoom})`), low: .12, high: 3 });
  const shut = new Set(), drawn = new Map(), texts = new Map();
  let showing = true, tree, up, frame = 0, now = new Map(), goal = new Map();

  function grow() {
    const made = branches(name, blocks, { points: showing });
    tree = made.root;
    up = parents(tree);
    write(told, count(up.size, 'branch', 'branches'));
  }
  const inner = () => { const all = [], walk = node => { for (const kid of node.kids) { if (kid.kids.length) all.push(kid); walk(kid); } }; walk(tree); return all; };
  const lookOf = node => node === tree ? LOOK[0] : node.point ? POINT : LOOK[up.get(node.id) === 'root' ? 1 : 2];
  function split(node) {
    const key = `${node.id}|${node.text}`;
    if (texts.has(key)) return texts.get(key);
    const [size, weight, , , most] = lookOf(node), rows = [];
    brush.font = `${weight} ${size}px ${family}`;
    let row = '';
    for (const word of node.text.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (brush.measureText(next).width <= most || !row) row = next; else { rows.push(row); row = word; }
      while (brush.measureText(row).width > most && row.length > 4) { let end = row.length - 1; while (end > 2 && brush.measureText(row.slice(0, end)).width > most) end--; rows.push(row.slice(0, end)); row = row.slice(end); }
    }
    rows.push(row);
    const shown = rows.length > 5 ? [...rows.slice(0, 4), `${rows[4]}…`] : rows, made = { rows: shown, wide: Math.max(...shown.map(line => brush.measureText(line).width)) };
    texts.set(key, made);
    return made;
  }
  const sizeOf = node => { const [size, , across, down] = lookOf(node), { rows, wide } = split(node); return [Math.ceil(wide) + across * 2, Math.round(rows.length * size * 1.32) + down * 2]; };

  function build(place) {
    const { node, branch } = place, [size, weight, across, down] = lookOf(node), { rows } = split(node), group = shape('g', { class: `mind-box${node === tree ? ' is-root' : node.point ? ' is-point' : ''}${node.done ? ' is-done' : ''}`, style: branch >= 0 ? `--book:${SHADES[branch % SHADES.length]}` : undefined, tabindex: node.goto ? 0 : undefined, role: node.goto ? 'button' : undefined, 'aria-label': node.goto ? `${node.text}. Go to it in the note` : undefined });
    const words = shape('text', { 'font-size': size, 'font-weight': weight });
    rows.forEach((row, n) => { const line = shape('tspan', { x: across, y: down + size * 1.02 + n * size * 1.32 }); line.append(row); words.append(line); });
    group.append(shape('rect', { rx: node === tree ? 13 : node.point ? 7 : 10 }), words);
    const go = () => { page.away(); reach(node.goto); };
    if (node.goto) { group.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target === group) { event.preventDefault(); go(); } }); group.go = go; }
    if (node.kids.length && node !== tree) {
      const fold = shape('g', { class: 'mind-fold', tabindex: 0, role: 'button' }, shape('circle', { r: 9.5 }), shape('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 11, 'font-weight': 700 }));
      fold.act = () => { shut.has(node.id) ? shut.delete(node.id) : shut.add(node.id); show(true, node.id); };
      fold.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); fold.act(); } });
      group.append(fold);
    }
    return group;
  }
  function show(gentle, kept) {
    const last = goal, places = lay(tree, sizeOf, { shut }), anchor = kept && last.get(kept), fresh = kept && places.get(kept);
    if (anchor && fresh) { const x = anchor.x - fresh.x, y = anchor.y - fresh.y; view.set({ ...view.see, x: view.see.x, y: view.see.y }); for (const place of places.values()) { place.x += x; place.y += y; } }
    goal = places;
    const all = inner(), open = all.some(node => !shut.has(node.id));
    folds.hidden = !all.length;
    write(folds.lastElementChild, open ? 'Fold all' : 'Open all');
    const near = id => { for (let one = up.get(id); one; one = up.get(one)) if (last.has(one) || places.has(one)) return one; return 'root'; };
    const from = new Map(now), to = new Map();
    for (const [id, place] of places) {
      to.set(id, { ...place, seen: 1 });
      if (!from.has(id)) { const start = from.get(near(id)) ?? places.get(near(id)); from.set(id, { ...place, x: start.x + (start.w - place.w) / 2, y: start.y + (start.h - place.h) / 2, seen: 0 }); }
      const old = drawn.get(id);
      if (old && old.node !== place.node) { old.group.remove(); old.line?.remove(); drawn.delete(id); }
      if (!drawn.has(id)) {
        const group = build(place), line = id === 'root' ? undefined : shape('path', { class: 'mind-line', style: `--book:${SHADES[place.branch % SHADES.length]};stroke-width:${Math.max(1.5, 3.8 - place.depth * .8)}` });
        boxes.append(group);
        if (line) lines.append(line);
        drawn.set(id, { group, line, node: place.node });
      }
    }
    for (const [id, place] of now) if (!places.has(id)) { const end = places.get(near(id)); to.set(id, { ...place, x: end ? end.x + (end.w - place.w) / 2 : place.x, y: end ? end.y + (end.h - place.h) / 2 : place.y, seen: 0 }); }
    cancelAnimationFrame(frame);
    const begin = performance.now(), run = at => {
      const part = gentle && !calm() ? Math.min(1, Math.max(0, (at - begin) / 420)) : 1, ease = 1 - (1 - part) ** 3.4;
      now = new Map([...to].map(([id, end]) => { const start = from.get(id) ?? end; return [id, { ...end, x: start.x + (end.x - start.x) * ease, y: start.y + (end.y - start.y) * ease, seen: start.seen + (end.seen - start.seen) * ease }]; }));
      if (part === 1) for (const [id, place] of now) if (!place.seen) { now.delete(id); drawn.get(id)?.group.remove(); drawn.get(id)?.line?.remove(); drawn.delete(id); }
      paint();
      if (part < 1) frame = requestAnimationFrame(run);
    };
    run(begin);
  }
  function paint() {
    for (const [id, place] of now) {
      const { group, line } = drawn.get(id), [rect] = group.children, fold = group.querySelector('.mind-fold');
      group.setAttribute('transform', `translate(${place.x} ${place.y})`);
      group.setAttribute('opacity', place.seen);
      rect.setAttribute('width', place.w);
      rect.setAttribute('height', place.h);
      if (fold) { const off = shut.has(id), many = hidden(place.node); fold.setAttribute('transform', `translate(${place.side < 0 ? -15 : place.w + 15} ${place.h / 2})`); fold.classList.toggle('is-shut', off); write(fold.lastElementChild, off ? String(many) : '–'); fold.setAttribute('aria-label', off ? `Open ${count(many, 'branch', 'branches')}` : 'Fold this branch'); fold.setAttribute('aria-expanded', String(!off)); }
      if (!line) continue;
      const above = now.get(up.get(id));
      if (!above) { line.setAttribute('d', ''); continue; }
      const side = place.side, x1 = side < 0 ? above.x : above.x + above.w, y1 = above.y + above.h / 2, x2 = side < 0 ? place.x + place.w : place.x, y2 = place.y + place.h / 2, bend = (x2 - x1) * .55;
      line.setAttribute('d', `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`);
      line.setAttribute('opacity', place.seen);
    }
  }
  function edges() {
    const all = [...goal.values()], left = Math.min(...all.map(p => p.x)), top = Math.min(...all.map(p => p.y));
    return { x: left - 26, y: top - 10, width: Math.max(...all.map(p => p.x + p.w)) - left + 52, height: Math.max(...all.map(p => p.y + p.h)) - top + 20 };
  }
  const whole = gentle => view.fit(edges(), { pad: [76, 34, 84, 34], most: 1.25, gentle });
  function paper() {
    const all = edges(), copy = picture.cloneNode(true);
    copy.setAttribute('viewBox', `${all.x} ${all.y} ${all.width} ${all.height}`);
    Object.assign(copy.style, { width: `${all.width}px`, height: `${all.height}px` });
    copy.firstElementChild.removeAttribute('transform');
    for (const fold of copy.querySelectorAll('.mind-fold:not(.is-shut)')) fold.remove();
    print(name, { body: make('div', { class: 'mind-print' }, copy), width: all.width, height: all.height });
  }
  sky.addEventListener('pointerdown', event => {
    if (event.button) return;
    const fold = event.target.closest('.mind-fold'), group = event.target.closest('.mind-box');
    view.drag(event, { still: () => fold ? fold.act() : group?.go?.() });
  });
  root.addEventListener('keydown', event => {
    if (event.target.closest('input')) return;
    const way = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] }[event.key];
    if (way) { event.preventDefault(); view.set({ ...view.see, x: view.see.x + way[0], y: view.see.y + way[1] }, true); }
    if (event.key === '+' || event.key === '=') view.by(1.3);
    if (event.key === '-') view.by(1 / 1.3);
    if (event.key === '0') whole(true);
  });
  const page = cover(root, { leave: () => { cancelAnimationFrame(frame); sized.disconnect(); } });
  let ready = false;
  const sized = new ResizeObserver(() => ready && whole());
  grow();
  now = new Map([['root', { ...lay(tree, sizeOf, { shut }).get('root'), seen: 1 }]]);
  show(true);
  whole();
  ready = true;
  sized.observe(sky);
  root.tabIndex = -1;
  root.focus({ preventScroll: true });
}
