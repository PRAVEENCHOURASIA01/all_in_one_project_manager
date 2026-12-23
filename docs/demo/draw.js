import * as backend from './backend.js';
import { cover } from './cover.js';
import { make, icon, round, shape, write } from './page.js';
import { move, quick, smooth, lively } from './motion.js';
import { PAGE, WIDTHS, LETTERS, COLOURS, PAPERS, FONT, thin, look, around, touching, boxOf, hit, find, shift, stretch, rules, clean, svgOf, readInk } from './ink.js';

const TOOLS = [['pen', 'Pen', 'pen', 'p'], ['marker', 'Marker', 'marker', 'm'], ['rub', 'Eraser', 'rub', 'e'], ['line', 'Line', 'stroke', 'l'], ['arrow', 'Arrow', 'arrow', 'a'], ['box', 'Box', 'square', 'b'], ['oval', 'Circle', 'oval', 'o'], ['text', 'Text', 'text', 't'], ['pick', 'Move', 'pick', 'v']];
const kit = { tool: 'pen', colour: '#1d1f27', shade: '#f3bd13', size: 1, wide: 1, letters: 1, paper: 'plain' }, WHOLE = { x: 0, y: 0, width: PAGE[0], height: PAGE[1] };
const same = (a, b) => a.length === b.length && a.every((item, n) => item === b[n]);

export async function openDrawing(path, { toast = () => {} } = {}) {
  let made = { items: [], paper: kit.paper };
  if (path) {
    const text = await backend.readDrawing(path);
    made = readInk(text);
    if (!made) throw new Error('This picture was changed in another app, so it can only be shown here.');
  }
  return new Promise(done => room(path, made, { toast, done }));
}

function room(path, made, { toast, done }) {
  let items = made.items, paper = made.paper, steps = [], ahead = [], chosen = new Set(), busy, words, penSeen = false, ended = false, unsure = 0;
  const start = { items, paper }, cards = new Map();
  const lined = shape('path', { fill: 'none', stroke: '#d3dbe8', 'stroke-width': 1 }), under = shape('g'), over = shape('g'), ring = shape('circle', { class: 'draw-ring', r: 12 }), marks = shape('g', { class: 'draw-marks' }, ring);
  const sheet = shape('svg', { viewBox: `0 0 ${PAGE.join(' ')}`, role: 'img', 'aria-label': 'Drawing' }, lined, under, over, marks), page = make('div', { class: 'draw-paper' }, sheet);
  const hint = make('p', { class: 'draw-hint' }, 'Draw here with the mouse, your finger or a pen');
  const tools = make('div', { class: 'draw-tools', role: 'radiogroup', 'aria-label': 'Tools' }, TOOLS.map(([name, label, sign, key]) => make('button', { type: 'button', role: 'radio', value: name, title: `${label} (${key.toUpperCase()})`, onclick: () => take(name) }, icon(sign), make('span', {}, label))));
  const dots = make('div', { class: 'draw-dots', role: 'radiogroup', 'aria-label': 'Colour' }, Object.entries(COLOURS).map(([colour, name]) => make('button', { type: 'button', role: 'radio', value: colour, title: name, 'aria-label': name, style: `--ink:${colour}`, onclick: () => tint(colour) })));
  const sizes = make('div', { class: 'draw-sizes', role: 'radiogroup', 'aria-label': 'Thickness' }, ['Thin', 'Medium', 'Thick'].map((name, n) => make('button', { type: 'button', role: 'radio', value: String(n), title: name, 'aria-label': name, onclick: () => resize(n) }, make('i'))));
  const papers = make('div', { class: 'draw-papers', role: 'radiogroup', 'aria-label': 'Paper' }, Object.entries(PAPERS).map(([kind, name]) => make('button', { type: 'button', role: 'radio', value: kind, onclick: () => { if (kind === paper) return; keep(); paper = kind; draw(); } }, make('i', { class: `is-${kind}` }), make('span', {}, name))));
  const back = round('back', 'Undo', () => undo()), forth = round('forth', 'Redo', () => redo()), empty = round('bin', 'Clear the paper', () => { if (items.length) { keep(); wipe(items); items = []; chosen.clear(); draw(); } });
  const drop = make('button', { type: 'button', class: 'soft', onclick: () => {
    if (!unsure) { write(drop, 'Throw it away?'); drop.classList.add('sure'); unsure = setTimeout(calmDown, 3200); return; }
    close('');
  } }, path ? 'Undo my changes' : 'Don’t save'), ready = make('button', { type: 'button', class: 'soft main', onclick: () => finish() }, 'Done');
  const element = make('div', { class: 'room draw-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Drawing', tabIndex: -1 }, make('header', { class: 'draw-head' }, make('b', {}, 'Drawing'), make('div', { class: 'draw-acts' }, back, forth, empty), make('div', { class: 'draw-end' }, drop, ready)), tools, make('div', { class: 'draw-desk' }, page, hint), make('div', { class: 'draw-side' }, dots, sizes, papers));
  const cover_ = cover(element, { leave: () => { sized.disconnect(); if (!ended) finish(true); } });

  function calmDown() { clearTimeout(unsure); unsure = 0; drop.classList.remove('sure'); write(drop, path ? 'Undo my changes' : 'Don’t save'); }
  const changed = () => !same(items, start.items) || items.length > 0 && paper !== start.paper;
  function close(result) { ended = true; clearTimeout(unsure); cover_.away(); done(result); }
  async function finish(gone) {
    settle();
    if (ended) return;
    if (!changed() || !items.length && !path) { if (gone) { ended = true; return done(''); } return close(''); }
    kit.paper = paper;
    ended = true;
    ready.disabled = true;
    try {
      const saved = await backend.keepDrawing(path, svgOf(items, paper));
      if (!gone) cover_.away();
      done(saved);
    } catch (error) {
      toast(error.message);
      if (gone) return room(path, { items, paper }, { toast, done });
      ended = false;
      ready.disabled = false;
    }
  }

  function keep() { steps.push([items, paper]); if (steps.length > 300) steps.shift(); ahead = []; }
  function swap(from, to) { settle(); if (!from.length) return; to.push([items, paper]); [items, paper] = from.pop(); chosen.clear(); draw(); }
  const undo = () => swap(steps, ahead), redo = () => swap(ahead, steps);

  const sizeNow = () => kit.tool === 'marker' ? 'wide' : kit.tool === 'text' ? 'letters' : 'size', colourNow = () => kit.tool === 'marker' ? 'shade' : 'colour';
  function take(name) { settle(); kit.tool = name; if (name !== 'pick') chosen.clear(); draw(); }
  function recast(change) { keep(); items = items.map(item => { if (!chosen.has(item)) return item; const next = change(item); chosen.delete(item); chosen.add(next); return next; }); }
  function tint(colour) { kit[colourNow()] = colour; if (words) { words.item = { ...words.item, colour }; words.area.style.color = colour; } if (chosen.size) recast(item => ({ ...item, colour })); if (['rub'].includes(kit.tool)) kit.tool = 'pen'; draw(); words?.area.focus(); }
  function resize(n) {
    kit[sizeNow()] = n;
    if (words) { words.item = { ...words.item, width: LETTERS[n] }; words.fit(); }
    if (chosen.size) recast(item => item.kind === 'text' ? measured({ ...item, width: LETTERS[n] }) : { ...item, width: WIDTHS[n] });
    draw();
    words?.area.focus();
  }

  const brush = make('canvas').getContext('2d');
  function measured(item) { brush.font = `500 100px ${FONT}`; return { ...item, wide: Math.max(...item.text.split('\n').map(row => brush.measureText(row).width)) * item.width / 100 }; }

  function dress(node, item) {
    const { attrs, rows } = look(item);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (rows) node.replaceChildren(...rows.map(row => { const line = shape('tspan', { x: row.x, y: row.y }); line.append(row.text); return line; }));
    return node;
  }
  const drawn = item => dress(shape(look(item).tag), item);
  function place(list, group) {
    let spot = group.firstChild;
    for (const item of list) {
      let node = cards.get(item);
      if (!node) cards.set(item, node = drawn(item));
      if (node === spot) spot = spot.nextSibling; else group.insertBefore(node, spot);
    }
  }
  function draw() {
    const have = new Set(items);
    for (const [item, node] of cards) if (!have.has(item)) { node.remove(); cards.delete(item); }
    place(items.filter(item => item.kind === 'marker'), under);
    place(items.filter(item => item.kind !== 'marker'), over);
    lined.setAttribute('d', rules(paper, WHOLE));
    frame();
    for (const button of tools.children) button.setAttribute('aria-checked', String(button.value === kit.tool));
    const one = chosen.size ? [...chosen][0] : undefined, colour = one?.colour ?? kit[colourNow()], size = one ? (one.kind === 'text' ? LETTERS : WIDTHS).indexOf(one.width) : kit[sizeNow()];
    for (const button of dots.children) button.setAttribute('aria-checked', String(button.value === colour));
    for (const button of sizes.children) button.setAttribute('aria-checked', String(Number(button.value) === size));
    for (const button of papers.children) button.setAttribute('aria-checked', String(button.value === paper));
    sizes.style.setProperty('--ink', colour);
    sizes.dataset.for = one?.kind === 'text' || !one && kit.tool === 'text' ? 'text' : one?.kind === 'marker' || !one && kit.tool === 'marker' ? 'marker' : 'pen';
    page.dataset.tool = kit.tool;
    back.disabled = !steps.length;
    forth.disabled = !ahead.length;
    empty.disabled = !items.length;
    drop.hidden = !changed();
    hint.hidden = items.length > 0 || !!busy || !!words;
    ring.style.display = 'none';
  }
  let border, corner;
  function frame() {
    border?.remove();
    corner?.remove();
    border = corner = undefined;
    const box = around([...chosen]);
    if (!box) return;
    border = shape('rect', { class: 'draw-chosen', x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16, rx: 6 });
    corner = shape('rect', { class: 'draw-corner', x: box.x + box.width + 1, y: box.y + box.height + 1, width: 15, height: 15, rx: 4 });
    marks.append(border, corner);
  }
  function wipe(list) {
    for (const item of list) {
      const ghost = cards.get(item)?.cloneNode(true);
      if (!ghost) continue;
      marks.append(ghost);
      move(ghost, [{ opacity: 1 }, { opacity: 0 }], quick, { fill: 'forwards' }).finished.finally(() => ghost.remove());
    }
  }

  const at = event => { const box = sheet.getBoundingClientRect(); return [(event.clientX - box.left) * PAGE[0] / box.width, (event.clientY - box.top) * PAGE[1] / box.height]; };
  const reach = () => 9 * PAGE[0] / (sheet.getBoundingClientRect().width || PAGE[0]);
  function add(item) { keep(); items = [...items, item]; }

  function stroke(event, kind) {
    const firm = event.pointerType === 'pen' && kind === 'pen', point = now => { const [x, y] = at(now); return firm ? [x, y, now.pressure || .5] : [x, y]; }, points = [point(event)], item = { kind, colour: kit[colourNow()], width: WIDTHS[kit[sizeNow()]], points };
    const node = drawn(item);
    (kind === 'marker' ? under : over).append(node);
    let frame_ = 0;
    const show = () => { frame_ = 0; dress(node, { ...item, points }); };
    return {
      go(now) {
        const all = now.getCoalescedEvents?.() ?? [];
        for (const next of all.length ? all : [now]) { const [x, y, ...more] = point(next), last = points.at(-1), sx = last[0] + (x - last[0]) * .62, sy = last[1] + (y - last[1]) * .62; if (Math.hypot(sx - last[0], sy - last[1]) > .6) points.push([sx, sy, ...more]); }
        frame_ ||= requestAnimationFrame(show);
      },
      end(now, lost) {
        cancelAnimationFrame(frame_);
        node.remove();
        if (lost && points.length < 3) return;
        if (!lost) { const last = point(now); if (points.length > 1 && Math.hypot(last[0] - points.at(-1)[0], last[1] - points.at(-1)[1]) > .6) points.push(firm ? [last[0], last[1], points.at(-1)[2]] : last); }
        add({ ...item, points: thin(points) });
      },
    };
  }
  function straight(event, kind) {
    const from = at(event), item = { kind, colour: kit.colour, width: WIDTHS[kit.size], points: [from, from] }, node = drawn(item);
    let to = from;
    over.append(node);
    const aim = now => {
      let [x, y] = at(now);
      const dx = x - from[0], dy = y - from[1];
      if (now.shiftKey) {
        if (kind === 'line' || kind === 'arrow') { const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, far = Math.hypot(dx, dy); [x, y] = [from[0] + Math.cos(turn) * far, from[1] + Math.sin(turn) * far]; }
        else { const far = Math.max(Math.abs(dx), Math.abs(dy)); [x, y] = [from[0] + Math.sign(dx || 1) * far, from[1] + Math.sign(dy || 1) * far]; }
      }
      to = [x, y];
    };
    return {
      go(now) { aim(now); dress(node, { ...item, points: [from, to] }); },
      end(now, lost) { if (!lost) aim(now); node.remove(); if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 6) add({ ...item, points: [from, to] }); },
    };
  }
  function rub(event) {
    let last = at(event), kept = false;
    const clear = now => {
      const next = at(now), far = Math.hypot(next[0] - last[0], next[1] - last[1]), parts = Math.max(1, Math.ceil(far / 6)), gone = new Set();
      for (let n = 0; n <= parts; n++) for (const item of items) if (!gone.has(item) && hit(item, last[0] + (next[0] - last[0]) * n / parts, last[1] + (next[1] - last[1]) * n / parts, 9)) gone.add(item);
      last = next;
      ring.setAttribute('cx', next[0]);
      ring.setAttribute('cy', next[1]);
      if (gone.size) { if (!kept) keep(); kept = true; wipe(gone); items = items.filter(item => !gone.has(item)); draw(); }
      ring.style.display = '';
    };
    clear(event);
    return { go: now => { for (const next of now.getCoalescedEvents?.().length ? now.getCoalescedEvents() : [now]) clear(next); }, end: () => { ring.style.display = 'none'; } };
  }
  function pick(event) {
    const from = at(event), box = around([...chosen]), onCorner = box && Math.abs(from[0] - box.x - box.width - 8) < 16 && Math.abs(from[1] - box.y - box.height - 8) < 16, item = onCorner ? undefined : find(items, ...from, reach());
    if (onCorner) return change(now => { const [x, y] = at(now), long = Math.hypot(box.width, box.height), share = Math.max(.15, Math.min(8, ((x - box.x - 8) * box.width + (y - box.y - 8) * box.height) / long / long)); return one => stretch(one, [box.x, box.y], share); });
    if (item) {
      if (event.shiftKey) { chosen.has(item) ? chosen.delete(item) : chosen.add(item); draw(); return { go() {}, end() {} }; }
      if (!chosen.has(item)) chosen = new Set([item]);
      draw();
      return change(now => { const [x, y] = at(now); return one => shift(one, x - from[0], y - from[1]); });
    }
    const before = event.shiftKey ? new Set(chosen) : new Set(), area = shape('rect', { class: 'draw-lasso' });
    chosen = new Set(before);
    draw();
    marks.append(area);
    return {
      go(now) {
        const [x, y] = at(now), found = { x: Math.min(x, from[0]), y: Math.min(y, from[1]), width: Math.abs(x - from[0]), height: Math.abs(y - from[1]) };
        for (const [name, value] of Object.entries(found)) area.setAttribute(name, value);
        chosen = new Set([...before, ...items.filter(one => touching(boxOf(one), found))]);
        frame();
      },
      end() { area.remove(); },
    };
  }
  function change(way) {
    const old = [...chosen], nodes = old.map(one => cards.get(one));
    let fresh = old, moved = false;
    return {
      go(now) { moved = true; const turn = way(now); fresh = old.map(turn); fresh.forEach((one, n) => dress(nodes[n], one)); chosen = new Set(fresh); frame(); },
      end(now, lost) {
        chosen = new Set(old);
        if (!moved || lost) { old.forEach((one, n) => dress(nodes[n], one)); return; }
        keep();
        const next = new Map(old.map((one, n) => [one, fresh[n]]));
        old.forEach((one, n) => { cards.delete(one); cards.set(fresh[n], nodes[n]); });
        items = items.map(one => next.get(one) ?? one);
        chosen = new Set(fresh);
      },
    };
  }

  function type(spot, item) {
    const area = make('textarea', { class: 'draw-words', rows: 1, 'aria-label': 'Words on the drawing', spellcheck: false, value: item?.text ?? '' });
    const now = item ?? { kind: 'text', colour: kit.colour, width: LETTERS[kit.letters], points: [[Math.min(spot[0], PAGE[0] - 60), Math.max(0, spot[1] - LETTERS[kit.letters] * .62)]], text: '', wide: 0 };
    const mine = words = { area, item: now, old: item, fit() {
      const { points: [[x, y]], width, colour } = mine.item, wide = measured({ ...mine.item, text: area.value || 'Write' }).wide;
      area.rows = area.value.split('\n').length;
      area.style.cssText = `left:${x / 12}%;top:${y / 7.5}%;width:${(wide + width) / 12}%;font-size:${width / 12}cqw;color:${colour}`;
    } };
    area.placeholder = 'Write';
    area.addEventListener('input', mine.fit);
    area.addEventListener('pointerdown', event => event.stopPropagation());
    area.addEventListener('keydown', event => { event.stopPropagation(); if (event.isComposing) return; if (event.key === 'Escape' || event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); settle(); draw(); element.focus({ preventScroll: true }); } });
    area.addEventListener('blur', () => setTimeout(() => { if (words === mine && !element.contains(document.activeElement) && document.hasFocus()) { settle(); draw(); } }));
    page.append(area);
    mine.fit();
    if (item) cards.get(item)?.setAttribute('visibility', 'hidden');
    draw();
    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
  }
  function settle() {
    if (!words) return;
    const { area, item, old } = words, text = clean(area.value).replace(/\s+$/, '');
    words = undefined;
    area.remove();
    cards.get(old)?.removeAttribute('visibility');
    if (old && text === old.text && item.colour === old.colour && item.width === old.width || !old && !text.trim()) return;
    keep();
    const next = text.trim() ? [measured({ ...item, text })] : [];
    items = old ? items.flatMap(one => one === old ? next : [one]) : [...items, ...next];
  }

  sheet.addEventListener('pointerdown', event => {
    const flipped = event.pointerType === 'pen' && event.buttons & 32;
    if (busy || event.button && !flipped || event.pointerType === 'touch' && penSeen) return;
    event.preventDefault();
    penSeen ||= event.pointerType === 'pen';
    if (words) { settle(); draw(); if (kit.tool === 'text') return element.focus({ preventScroll: true }); }
    element.focus({ preventScroll: true });
    const tool = flipped ? 'rub' : kit.tool, spot = at(event);
    if (tool === 'text') { const old = find(items.filter(item => item.kind === 'text'), ...spot, 2); return type(spot, old); }
    try { sheet.setPointerCapture(event.pointerId); } catch {}
    busy = { id: event.pointerId, ...tool === 'rub' ? rub(event) : tool === 'pick' ? pick(event) : ['pen', 'marker'].includes(tool) ? stroke(event, tool) : straight(event, tool) };
    hint.hidden = true;
    page.classList.add('busy');
  });
  sheet.addEventListener('pointermove', event => {
    if (busy?.id === event.pointerId) return busy.go(event);
    if (!busy && kit.tool === 'rub' && event.pointerType !== 'touch') { const [x, y] = at(event); ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.style.display = ''; }
    if (!busy && kit.tool === 'pick') { const spot = at(event), box = around([...chosen]); page.classList.toggle('on-corner', !!box && Math.abs(spot[0] - box.x - box.width - 8) < 16 && Math.abs(spot[1] - box.y - box.height - 8) < 16); page.classList.toggle('on-ink', !!find(items, ...spot, reach())); }
  });
  const end = lost => event => { if (busy?.id !== event.pointerId) return; const now = busy; busy = undefined; page.classList.remove('busy'); now.end(event, lost); draw(); };
  sheet.addEventListener('pointerup', end(false));
  sheet.addEventListener('pointercancel', end(true));
  sheet.addEventListener('pointerleave', () => { if (!busy) ring.style.display = 'none'; });
  sheet.addEventListener('dblclick', event => { if (kit.tool !== 'pick') return; const item = find(items, ...at(event), reach()); if (item?.kind === 'text') { chosen.clear(); kit.tool = 'text'; type(at(event), item); } });
  for (const bar of element.querySelectorAll('.draw-head, .draw-tools, .draw-side')) bar.addEventListener('mousedown', event => event.preventDefault());

  element.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      event.preventDefault();
      event.stopPropagation();
      if (chosen.size) { chosen.clear(); return draw(); }
      return finish();
    }
    if (event.metaKey || event.ctrlKey) {
      if (key === 'z') { event.preventDefault(); event.stopPropagation(); event.shiftKey ? redo() : undo(); }
      if (key === 'y') { event.preventDefault(); event.stopPropagation(); redo(); }
      if (key === 'a') { event.preventDefault(); settle(); kit.tool = 'pick'; chosen = new Set(items); draw(); }
      return;
    }
    if (event.altKey) return;
    if ((key === 'backspace' || key === 'delete') && chosen.size) { event.preventDefault(); keep(); wipe(chosen); items = items.filter(item => !chosen.has(item)); chosen.clear(); return draw(); }
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way && chosen.size) { event.preventDefault(); recast(item => shift(item, way[0] * (event.shiftKey ? 20 : 3), way[1] * (event.shiftKey ? 20 : 3))); return draw(); }
    const tool = TOOLS.find(([, , , letter]) => letter === key);
    if (tool) { event.preventDefault(); take(tool[0]); }
  });

  const desk = element.querySelector('.draw-desk'), fit = () => { const wide = Math.min(desk.clientWidth, desk.clientHeight * PAGE[0] / PAGE[1]); page.style.width = `${Math.floor(wide)}px`; page.style.height = `${Math.floor(wide * PAGE[1] / PAGE[0])}px`; }, sized = new ResizeObserver(fit);
  if (path && kit.tool === 'rub') kit.tool = 'pen';
  fit();
  sized.observe(desk);
  draw();
  element.focus({ preventScroll: true });
  move(page, [{ opacity: 0, transform: 'translateY(24px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
  [...tools.children].forEach((button, n) => move(button, [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], lively, { delay: 60 + n * 22 }));
}
