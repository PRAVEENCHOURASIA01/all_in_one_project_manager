import * as planner from './planner.js';
import { web, unwritten } from './links.js';
import { field } from './forces.js';
import { lens } from './lens.js';
import { cover } from './cover.js';
import { make, icon, round, fill, write } from './page.js';
import { move, calm, smooth, quick } from './motion.js';
import { nameOf, count, short } from './names.js';
import { plainText } from './plain.js';
import { gist } from './marks.js';

let places = new Map(), alone = true;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function box(brush, x, y, width, height, corner) {
  brush.beginPath();
  brush.moveTo(x + corner, y);
  brush.arcTo(x + width, y, x + width, y + height, corner);
  brush.arcTo(x + width, y + height, x, y + height, corner);
  brush.arcTo(x, y + height, x, y, corner);
  brush.arcTo(x, y, x + width, y, corner);
  brush.closePath();
}

export function openMap({ openNote, follow }) {
  const canvas = make('canvas', { role: 'img' }), brush = canvas.getContext('2d'), sky = make('div', { class: 'map-sky' }, canvas);
  const told = make('small'), seek = make('input', { class: 'line-input', placeholder: 'Find a note', 'aria-label': 'Find a note on the map', spellcheck: false, autocomplete: 'off' }), found = make('div', { class: 'map-found', hidden: true });
  const legend = make('div', { class: 'map-legend', role: 'group', 'aria-label': 'Notebooks' }), tip = make('div', { class: 'map-tip', hidden: true }, make('b'), make('small'), make('p'));
  const hint = make('p', { class: 'map-hint', hidden: true });
  const root = make('div', { class: 'room map-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Map of your notes' }, sky, make('header', { class: 'map-head' }, make('div', {}, make('b', {}, 'Map of your notes'), told), make('div', { class: 'map-seek' }, seek, found)), hint, tip,
    make('footer', { class: 'map-foot' }, legend, make('div', { class: 'wall-side' }, round('less', 'Smaller', () => view.by(1 / 1.35)), round('plus', 'Bigger', () => view.by(1.35)), round('fit', 'Show everything', () => { held = false; whole(true); }))),
    round('close', 'Close', () => page.away()));
  const view = lens(sky, { look: () => wake(), low: .12, high: 3.2, zooms: true });

  const colours = { text: css('--text'), soft: css('--soft'), accent: css('--accent'), back: css('--bg'), note: css('--note'), float: css('--float') }, font = getComputedStyle(document.body).fontFamily;
  let nodes = [], links = [], map, near = [], glow, hover = -1, only = '', words = [], frame = 0, held = false, size = [0, 0], shades = new Map(), boxes = [];
  const wide = node => node.board ? node.size * 1.35 : node.size;

  function gather() {
    const notes = planner.allNotes(), { out, byName } = web(notes, nameOf), at = new Map(), pairs = new Set();
    nodes = notes.map(note => ({ id: note.id, note, name: nameOf(note), book: planner.book(note.book), board: note.kind === 'board', day: !!note.day }));
    for (const [key, { name, from }] of unwritten(notes, byName)) nodes.push({ id: `?${key}`, name, missing: true, from });
    const joined = new Set(nodes.flatMap(node => node.missing ? [node.id, ...node.from] : out.get(node.id).size ? [node.id, ...out.get(node.id)] : []));
    const lonely = nodes.length - joined.size;
    if (!alone) nodes = nodes.filter(node => joined.has(node.id));
    nodes.forEach((node, n) => at.set(node.id, n));
    for (const node of nodes) for (const to of node.missing ? node.from : out.get(node.id)) { const pair = [at.get(node.id), at.get(to)].sort((a, b) => a - b).join(); if (at.has(to)) pairs.add(pair); }
    links = [...pairs].map(pair => pair.split(',').map(Number));
    near = nodes.map(() => new Set());
    for (const [a, b] of links) { near[a].add(b); near[b].add(a); }
    nodes.forEach((node, n) => { node.size = 9 + Math.min(13, 3.4 * Math.sqrt(near[n].size)); node.key = plainText(node.name); });
    if (map) places = new Map([...places, ...map.places()]);
    map = field(nodes, links, places);
    glow = new Float32Array(nodes.length).fill(1);
    hover = -1;
    const known = notes.length;
    write(told, `${count(known, 'note')}, ${count(links.length, 'link')}`);
    canvas.setAttribute('aria-label', `${count(known, 'note')} and ${count(links.length, 'link')} between them`);
    hint.hidden = links.length > 0;
    write(hint, !known ? 'Your notes show up here, with lines between the ones that belong together.' : 'No notes are linked yet. Type [[ in a note and choose another one. The line between them shows up here.');
    const books = planner.allBooks().filter(book => nodes.some(node => node.book === book)), loose = nodes.some(node => node.note && !node.book);
    fill(legend, [...books.length ? [...books, ...loose ? [{ id: '-', name: 'No notebook', colour: '' }] : []] : [], ...nodes.some(node => node.missing) ? [{ id: '?', name: 'Not written yet', colour: '' }] : [], ...lonely ? [{ id: 'alone' }] : []], book => book.id, book => make('button', { type: 'button', class: 'pill', onclick: () => { if (book.id === 'alone') { alone = !alone; return again(); } only = only === book.id ? '' : book.id; for (const pill of legend.children) if (pill.dataset.key !== 'alone') pill.setAttribute('aria-pressed', String(pill.dataset.key === only)); wake(); } }, book.id === 'alone' ? icon('tick') : make('i', { class: `spot${book.id === '?' ? ' hollow' : ''}`, style: book.colour ? `--book:${book.colour}` : book.id === '-' ? '--book:var(--note)' : undefined }), make('span')), (pill, book) => {
      write(pill.lastElementChild, book.id === 'alone' ? 'Notes without links' : book.name);
      pill.setAttribute('aria-pressed', String(book.id === 'alone' ? alone : only === book.id));
    });
    if (calm()) { map.warm(1); map.rest(); }
  }
  function again() { gather(); held = false; if (calm()) whole(); else map.warm(.5); wake(); }

  const mine = node => only === '?' ? node.missing : only === '-' ? node.note && !node.book : node.book?.id === only;
  const fits = node => words.every(word => node.key.includes(word));
  function bright(n) {
    if (hover >= 0) return n === hover || near[hover].has(n);
    return (!only || mine(nodes[n])) && (!words.length || fits(nodes[n]));
  }
  function edges() {
    if (!nodes.length) return;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    nodes.forEach((node, n) => { left = Math.min(left, map.x[n]); right = Math.max(right, map.x[n]); top = Math.min(top, map.y[n]); bottom = Math.max(bottom, map.y[n]); });
    return { x: left - 50, y: top - 30, width: right - left + 100, height: bottom - top + 74 };
  }
  const whole = gentle => view.fit(edges(), { pad: [84, 40, 84, 40], most: 1.5, gentle });

  function draw() {
    const { width, height } = sky.getBoundingClientRect(), sharp = Math.min(2, devicePixelRatio || 1), { x, y, zoom } = view.see;
    if (size[0] !== width || size[1] !== height) { size = [width, height]; canvas.width = width * sharp; canvas.height = height * sharp; }
    brush.setTransform(sharp, 0, 0, sharp, 0, 0);
    brush.clearRect(0, 0, width, height);
    const sx = n => map.x[n] * zoom + x, sy = n => map.y[n] * zoom + y;
    for (const [a, b] of links) {
      const lit = hover === a || hover === b, dim = Math.min(glow[a], glow[b]);
      brush.globalAlpha = lit ? 1 : .5 * dim;
      brush.strokeStyle = lit ? colours.accent : colours.soft;
      brush.lineWidth = lit ? 2.4 : 1.5;
      brush.setLineDash(nodes[a].missing || nodes[b].missing ? [2, 5] : []);
      brush.beginPath();
      brush.moveTo(sx(a), sy(a));
      brush.lineTo(sx(b), sy(b));
      brush.stroke();
    }
    brush.setLineDash([]);
    const grown = Math.max(.42, Math.min(1.7, zoom ** .8));
    for (const [n, node] of nodes.entries()) {
      const cx = sx(n), cy = sy(n), half = node.size * grown, across = wide(node) * grown;
      if (cx < -80 || cy < -60 || cx > width + 80 || cy > height + 60) continue;
      brush.globalAlpha = glow[n];
      box(brush, cx - across, cy - half, across * 2, half * 2, half * (node.day ? .95 : .52));
      if (node.missing) { brush.fillStyle = colours.float; brush.fill(); brush.setLineDash([3, 3]); brush.lineWidth = 1.8; brush.strokeStyle = colours.soft; brush.stroke(); brush.setLineDash([]); continue; }
      if (nodes.length < 260) { brush.shadowColor = 'rgb(0 0 0 / .22)'; brush.shadowBlur = 9 * grown; brush.shadowOffsetY = 3 * grown; }
      brush.fillStyle = node.book?.colour ?? colours.note;
      brush.fill();
      brush.shadowColor = 'transparent';
      brush.save();
      brush.clip();
      brush.fillStyle = 'rgb(255 255 255 / .22)';
      brush.fillRect(cx - across, cy - half, across * 2, half * .86);
      brush.restore();
      if (n === hover) { brush.lineWidth = 2.6; brush.strokeStyle = colours.accent; box(brush, cx - across - 4, cy - half - 4, across * 2 + 8, half * 2 + 8, half * .52 + 4); brush.stroke(); }
      if (node.board) { brush.fillStyle = 'rgb(255 255 255 / .85)'; box(brush, cx - across * .55, cy - half * .4, across * .42, half * .5, 2); brush.fill(); box(brush, cx + across * .1, cy, across * .42, half * .5, 2); brush.fill(); }
    }
    labels(sx, sy, grown, zoom);
    brush.globalAlpha = 1;
  }
  function labels(sx, sy, grown, zoom) {
    boxes = [];
    brush.font = `600 12.5px ${font}`;
    brush.textAlign = 'center';
    brush.textBaseline = 'top';
    brush.lineJoin = 'round';
    const order = nodes.map((node, n) => n).sort((a, b) => (b === hover) - (a === hover) || glow[b] - glow[a] || near[b].size - near[a].size || a - b);
    for (const n of order) {
      const node = nodes[n], cx = sx(n), top = sy(n) + node.size * grown + 5, most = hover === n || zoom > 1.3 ? 44 : 24, name = short(node.name, most);
      if (glow[n] < .5 && hover !== n || cx < -40 || cx > size[0] + 40 || top > size[1] || top < 0) continue;
      if (zoom < .5 && hover !== n && near[n].size < 3 && !words.length) continue;
      const half = (node.across ??= new Map()).get(name) ?? brush.measureText(name).width / 2, mine_ = [cx - half - 3, top - 1, cx + half + 3, top + 16];
      node.across.set(name, half);
      if (hover !== n && boxes.some(other => other[0] < mine_[2] && mine_[0] < other[2] && other[1] < mine_[3] && mine_[1] < other[3])) continue;
      boxes.push(mine_);
      brush.globalAlpha = Math.min(1, glow[n]);
      brush.lineWidth = 4;
      brush.strokeStyle = colours.back;
      brush.strokeText(name, cx, top);
      brush.fillStyle = node.missing ? colours.soft : colours.text;
      brush.fillText(name, cx, top);
    }
  }
  function tick() {
    frame = 0;
    let busy = false;
    if (map.heat > .012) { map.step(); if (nodes.length < 400) map.step(); busy = true; if (!held) follow_(); }
    for (let n = 0; n < glow.length; n++) {
      const to = bright(n) ? 1 : .16, off = to - glow[n];
      if (Math.abs(off) > .01) { glow[n] = calm() ? to : glow[n] + off * .2; busy = true; } else glow[n] = to;
    }
    draw();
    if (hover >= 0) sit();
    if (busy) wake();
  }
  function follow_() {
    const { width, height } = sky.getBoundingClientRect(), all = edges();
    if (!all || !width) return;
    const zoom = Math.max(.12, Math.min(1.5, (width - 80) / all.width, (height - 168) / all.height)), to = { zoom, x: width / 2 - (all.x + all.width / 2) * zoom, y: height / 2 - (all.y + all.height / 2) * zoom }, share = view.see.ready ? .12 : 1;
    for (const name of ['x', 'y', 'zoom']) view.see[name] += (to[name] - view.see[name]) * share;
    view.see.ready = true;
  }
  const wake = () => { frame ||= requestAnimationFrame(tick); };

  function over(event) {
    const [x, y] = view.at(event), reach = 7 / view.see.zoom;
    let best = -1, least = Infinity;
    nodes.forEach((node, n) => { const grown = Math.max(.42, Math.min(1.7, view.see.zoom ** .8)) / view.see.zoom, dx = Math.abs(x - map.x[n]) - wide(node) * grown, dy = Math.abs(y - map.y[n]) - node.size * grown, far = Math.max(dx, dy); if (far < reach && far < least) { least = far; best = n; } });
    return best;
  }
  function sit() {
    const node = nodes[hover], { x, y, zoom } = view.see, left = map.x[hover] * zoom + x, top = map.y[hover] * zoom + y, room = sky.getBoundingClientRect(), aside = left + 40 + tip.offsetWidth > room.width - 10;
    tip.style.left = `${Math.max(10, aside ? left - tip.offsetWidth - 34 : left + 34)}px`;
    tip.style.top = `${Math.max(66, Math.min(room.height - tip.offsetHeight - 60, top - 22))}px`;
  }
  function point(n) {
    if (n === hover) return;
    hover = n;
    sky.classList.toggle('on-note', n >= 0);
    tip.hidden = n < 0;
    if (n >= 0) {
      const node = nodes[n], about = node.missing ? 'Click to start writing it' : node.board ? '' : short(gist(node.note.text, 120), 110);
      write(tip.children[0], node.name);
      write(tip.children[1], [node.missing ? 'Not written yet' : node.book?.name ?? (node.day ? 'Daily page' : ''), node.board && 'Whiteboard', near[n].size ? count(near[n].size, 'link') : 'No links'].filter(Boolean).join(' · '));
      write(tip.children[2], about === node.name ? '' : about);
      move(tip, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], quick);
      sit();
    }
    wake();
  }
  const open = node => { page.away(); node.missing ? follow(node.name) : openNote(node.id); };
  sky.addEventListener('pointermove', event => event.buttons || point(over(event)));
  sky.addEventListener('pointerleave', event => event.buttons || point(-1));
  sky.addEventListener('pointerdown', event => {
    if (event.button) return;
    seek.blur();
    const n = over(event);
    held = true;
    if (n < 0) return view.drag(event);
    point(n);
    view.drag(event, {
      moved: now => { const [x, y] = view.at(now); map.hold(n, x, y); map.warm(.28); wake(); },
      ended: () => { map.free(n); },
      still: () => open(nodes[n]),
    });
  });
  function look() {
    words = plainText(seek.value).split(/\s+/).filter(Boolean);
    const list = words.length ? nodes.filter(fits).slice(0, 6) : [];
    found.hidden = !words.length;
    fill(found, list.length ? list : [{ id: 'none' }], node => node.id, node => node.id === 'none' ? make('p', { class: 'hint' }, 'No note has that name') : make('button', { type: 'button', onclick: () => open(node), onpointerenter: () => point(nodes.indexOf(node)), onpointerleave: () => point(-1) }, make('i', { class: 'spot', style: node.book ? `--book:${node.book.colour}` : '--book:var(--note)' }), make('span', {}, node.name)));
    if (words.length && list.length) { held = true; const ns = list.map(node => nodes.indexOf(node)), xs = ns.map(n => map.x[n]), ys = ns.map(n => map.y[n]); view.fit({ x: Math.min(...xs) - 120, y: Math.min(...ys) - 90, width: Math.max(...xs) - Math.min(...xs) + 240, height: Math.max(...ys) - Math.min(...ys) + 180 }, { pad: [84, 40, 84, 40], most: 1.5, gentle: true }); }
    else if (!words.length) { held = false; whole(true); }
    wake();
  }
  seek.addEventListener('input', look);
  root.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && seek.value) { event.preventDefault(); event.stopPropagation(); seek.value = ''; return look(); }
    if (event.key === 'Enter' && event.target === seek && words.length) { const first = nodes.find(fits); if (first) { event.preventDefault(); open(first); } return; }
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey && event.key !== ' ' && event.target !== seek) seek.focus();
  });
  const sized = new ResizeObserver(() => { if (!held) whole(); wake(); });
  const page = cover(root, { leave: () => { places = new Map([...places, ...map.places()]); cancelAnimationFrame(frame); frame = -1; sized.disconnect(); } });
  gather();
  whole();
  sized.observe(sky);
  root.tabIndex = -1;
  root.focus({ preventScroll: true });
  move(canvas, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], smooth);
  wake();
}
