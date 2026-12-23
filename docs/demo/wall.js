import * as planner from './planner.js';
import * as backend from './backend.js';
import { readWall, writeWall, kindOf, shadeOf, lastPart, route, around, inside, touches, freeSpot, offSpot, besides, snap, isPicture, SHADES, LEAST, GRID } from './board.js';
import { read, webIn } from './marks.js';
import { rename } from './links.js';
import { glance } from './glance.js';
import { nameOf, linkName, short } from './names.js';
import { paperOf, placeOf, chipRow } from './notes.js';
import { make, shape, icon, round, write } from './page.js';
import { move, calm, lively, smooth, quick } from './motion.js';
import { cover, covered } from './cover.js';
import { mini } from './mini.js';

const CLOSE = .15, FAR = 2.5, PICTURE_WIDE = 320;
const views = new Map();
const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
const command = event => event.metaKey || event.ctrlKey;
let copied;

export function wallView({ id, toast, openNote, removed, acts = () => [], more, drawing, pickNote }) {
  const problem = error => toast(error.message);
  const title = make('input', { class: 'title', placeholder: 'Whiteboard', 'aria-label': 'Title', spellcheck: false });
  const dots = round('more', 'Older versions and more', () => { finish(); save(); more(dots, planner.note(shown), { save, paper }); }), bin = round('bin', 'Delete this whiteboard', () => { save(); removed(shown); });
  const chips = make('div', { class: 'note-acts' }), drawChips = chipRow(chips, () => save());
  const wires = shape('svg', { class: 'wires' }), cards = make('div', { class: 'wall-cards' }), loose = shape('path', { class: 'wire loose' }), world = make('div', { class: 'wall-world' }, cards), lasso = make('i', { class: 'lasso', hidden: true });
  const bar = make('div', { class: 'wall-bar', hidden: true }), hint = make('div', { class: 'wall-hint' }, icon('wall'), make('b', {}, 'An empty whiteboard'), make('p', {}, 'Double-click anywhere to write a card. Pull a line from a card’s edge to join it to another.'));
  const tool = (name, sign, title_, act) => make('button', { type: 'button', title: title_, onclick: event => { finish(); act(event.currentTarget); } }, icon(sign), make('span', {}, name));
  const tools = make('div', { class: 'wall-tools' },
    tool('Card', 'plus', 'Write a card', () => write_()),
    tool('Note', 'page', 'Put one of your notes here', anchor => pickNote(anchor, addNote, shown)),
    tool('Picture', 'photo', 'Put a picture here', () => backend.choosePicture().then(path => path && addPicture(path)).catch(problem)),
    tool('File', 'link', 'Link a file from this computer', () => backend.chooseFiles().then(files => files?.length && link(files)).catch(problem)),
    drawing && tool('Draw', 'pen', 'Sketch something', () => sketch('').then(path => path && addPicture(path)).catch(problem)),
    tool('Frame', 'frame', 'Put a frame around cards', () => addFrame()));
  const undo_ = round('back', 'Undo', () => step(past, future)), redo_ = round('forth', 'Do it again', () => step(future, past)), size = make('button', { type: 'button', class: 'wall-zoom', title: 'Back to full size', onclick: () => zoomTo(1) });
  const big = round('grow', 'Fill the window', () => full());
  const sides = make('div', { class: 'wall-side' }, undo_, redo_, make('i'), round('less', 'Smaller', () => zoomTo(see.zoom / 1.25)), size, round('plus', 'Bigger', () => zoomTo(see.zoom * 1.25)), round('fit', 'Show everything', () => fit(true)), big);
  const area = make('div', { class: 'wall', tabIndex: 0, role: 'application', 'aria-label': 'Whiteboard' }, world, lasso, hint, bar, tools, sides);
  const root = make('div', { class: 'wall-page' }, make('header', { class: 'top' }, title, dots, bin), chips, area);
  world.prepend(wires);
  for (const part of [bar, tools, sides]) part.addEventListener('mousedown', event => event.target.closest('input') || event.preventDefault());

  let shown = '', wall = readWall(''), kept = '', known = '', timer, past = [], future = [], chosen = new Set(), wire = '', writing, see = { x: 0, y: 0, zoom: 1 }, last, held = new Set();
  const node = id_ => wall.nodes.find(one => one.id === id_), cardOf = id_ => cards.querySelector(`[data-id="${CSS.escape(id_)}"]`);
  const spot = event => { const box = area.getBoundingClientRect(); return [(event.clientX - box.left - see.x) / see.zoom, (event.clientY - box.top - see.y) / see.zoom]; };
  const centre = () => { const box = area.getBoundingClientRect(); return [(box.width / 2 - see.x) / see.zoom, ((box.height - 60) / 2 - see.y) / see.zoom]; };

  function save() {
    clearTimeout(timer);
    timer = undefined;
    const note = planner.note(shown);
    if (!note || wall.broken) return;
    const text = writeWall(wall), name = title.value, linked = wall.nodes.filter(one => kindOf(one) === 'file').map(one => note.files.find(file => file.path === one.file) ?? { path: one.file, name: lastPart(one.file) }), files = linked.filter((file, n) => linked.findIndex(other => other.path === file.path) === n);
    if (note.text === text && note.title === name && JSON.stringify(note.files) === JSON.stringify(files)) return;
    kept = text;
    planner.editNote(shown, { title: name, text, files });
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(save, 250); };
  function settle() {
    save();
    const note = planner.note(shown);
    if (!note?.updated) return;
    const name = linkName(nameOf(note));
    if (known && name !== known && !planner.named(known)) planner.editNotes(rename(planner.allNotes(), known, name));
    known = name;
  }
  title.addEventListener('input', later);
  title.addEventListener('blur', settle);
  title.addEventListener('keydown', event => { if (!event.isComposing && event.key === 'Enter') { event.preventDefault(); area.focus({ preventScroll: true }); } });
  addEventListener('pagehide', () => { finish(); settle(); });

  const image = () => JSON.stringify({ nodes: wall.nodes, edges: wall.edges });
  function remember() { const now = image(); if (past.at(-1) !== now) past = [...past.slice(-99), now]; future = []; }
  function step(from, to) {
    finish();
    if (!from.length) return;
    const before = new Map(wall.nodes.map(one => [one.id, one]));
    to.push(image());
    Object.assign(wall, JSON.parse(from.pop()));
    for (const one of [...chosen]) if (!node(one)) chosen.delete(one);
    if (!wall.edges.some(edge => edge.id === wire)) wire = '';
    draw();
    for (const one of wall.nodes) { const old = before.get(one.id); if (!old) pop(one.id); else if (old.x !== one.x || old.y !== one.y) move(cardOf(one.id), [{ transform: `translate(${old.x - one.x}px, ${old.y - one.y}px)` }, { transform: 'none' }], smooth); }
    later();
  }
  function change(work) { remember(); work(); draw(); later(); }
  const pop = id_ => cardOf(id_) && move(cardOf(id_), [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], lively);

  function look(still = true) {
    world.classList.toggle('gliding', !still && !calm());
    world.style.transform = `translate(${see.x}px, ${see.y}px) scale(${see.zoom})`;
    area.style.setProperty('--x', `${see.x}px`);
    area.style.setProperty('--y', `${see.y}px`);
    area.style.setProperty('--gap', `${GRID * 3 * see.zoom * (see.zoom < .45 ? 3 : 1)}px`);
    area.style.setProperty('--zoom', see.zoom);
    write(size, `${Math.round(see.zoom * 100)}%`);
    views.set(shown, see);
    placeBar();
  }
  function zoomAt(x, y, zoom, still = true) {
    const next = Math.max(CLOSE, Math.min(FAR, zoom)), share = next / see.zoom;
    see = { x: x - (x - see.x) * share, y: y - (y - see.y) * share, zoom: next };
    look(still);
  }
  const zoomTo = zoom => { const box = area.getBoundingClientRect(); zoomAt(box.width / 2, box.height / 2, zoom, false); };
  function fit(gentle) {
    const box = area.getBoundingClientRect(), all = around(wall.nodes);
    if (!box.width) return;
    if (!all) see = { x: box.width / 2, y: box.height / 2 - 30, zoom: 1 };
    else {
      const zoom = Math.max(CLOSE, Math.min(1, (box.width - 70) / all.width, (box.height - 150) / all.height));
      see = { zoom, x: (box.width - all.width * zoom) / 2 - all.x * zoom, y: (box.height - 60 - all.height * zoom) / 2 - all.y * zoom };
    }
    look(!gentle);
  }

  const noteOf = one => planner.note(one.note) ?? planner.named(lastPart(one.file ?? '').replace(/\.\w+$/, ''));
  const told = new WeakMap();
  function fillCard(card, one) {
    const kind = kindOf(one), body = card.firstElementChild, note = kind === 'note' && noteOf(one), sign = JSON.stringify([kind, one.text, one.label, one.file, one.url, note && [note.id, nameOf(note), note.text, note.kind], held.has(one.file)]);
    if (told.get(card) === sign || writing?.id === one.id) return;
    told.set(card, sign);
    card.className = `wall-card is-${kind}${chosen.has(one.id) ? ' chosen' : ''}`;
    if (kind === 'text') body.replaceChildren(...one.text?.trim() ? glance(read(one.text)) : []);
    else if (kind === 'note') body.replaceChildren(make('header', {}, note?.kind === 'board' ? icon('wall') : make('i', { class: 'sheet' }), make('b', {}, note ? nameOf(note) : lastPart(one.file ?? 'Note').replace(/\.\w+$/, '')), note && round('grow', 'Open this note', () => openNote(note.id))), make('div', { class: 'wall-glance' }, ...note ? note.kind === 'board' ? [mini(note.text) ?? make('p', {}, 'Empty whiteboard')] : glance(read(note.text).slice(0, 14)) : [make('p', {}, 'This note is in the trash or gone.')]));
    else if (kind === 'picture') body.replaceChildren(make('img', { src: backend.picture(one.file), alt: one.label ?? '', draggable: false }));
    else if (kind === 'file') { const file = { path: one.file, name: lastPart(one.file) }; body.replaceChildren(paperOf(file), make('span', {}, make('b', {}, file.name), make('small', {}, held.has(one.file) ? 'Moved or deleted' : placeOf(file))), round('grow', 'Open this file', () => openFile(one))); card.classList.toggle('lost', held.has(one.file)); }
    else if (kind === 'link') body.replaceChildren(icon('web'), make('span', {}, make('b', {}, one.url?.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '') ?? ''), make('small', {}, 'Web page')), round('grow', 'Open in the browser', () => backend.openWeb(one.url).catch(problem)));
    else body.replaceChildren(make('span', { class: 'wall-label' }, one.label ?? ''));
  }
  const openFile = one => backend.openFile(one.file).catch(error => { problem(error); lookFor(); });
  async function lookFor() {
    const paths = wall.nodes.filter(one => kindOf(one) === 'file').map(one => one.file);
    held = new Set(paths.length ? await backend.missingFiles(paths).catch(() => []) : []);
    draw();
  }

  const built = id_ => make('div', { class: 'wall-card', 'data-id': id_ }, make('div', { class: 'wall-body' }), ...['top', 'right', 'bottom', 'left'].map(side => make('i', { class: `joint to-${side}`, 'data-side': side, title: 'Pull a line to another card' })), make('i', { class: 'stretch', title: 'Change the size' }));
  function draw() {
    const have = new Map([...cards.children].map(card => [card.dataset.id, card])), order = [...wall.nodes].sort((a, b) => (kindOf(b) === 'group') - (kindOf(a) === 'group'));
    let spot_ = cards.firstElementChild;
    for (const one of order) {
      const card = have.get(one.id) ?? built(one.id), colour = shadeOf(one.color);
      have.delete(one.id);
      if (card === spot_) spot_ = spot_.nextElementSibling; else cards.insertBefore(card, spot_);
      Object.assign(card.style, { left: `${one.x}px`, top: `${one.y}px`, width: `${one.width}px`, height: `${one.height}px` });
      colour ? card.style.setProperty('--book', colour) : card.style.removeProperty('--book');
      fillCard(card, one);
      card.classList.toggle('tinted', !!colour);
      card.classList.toggle('chosen', chosen.has(one.id));
    }
    for (const card of have.values()) card.remove();
    drawWires();
    hint.hidden = !!wall.nodes.length;
    undo_.disabled = !past.length;
    redo_.disabled = !future.length;
    drawBar();
  }
  function drawWires() {
    const have = new Map([...wires.querySelectorAll('g')].map(group => [group.dataset.id, group]));
    for (const edge of wall.edges) {
      const from = node(edge.fromNode), to = node(edge.toNode), made = route(from, to, edge), group = have.get(edge.id) ?? shape('g', { 'data-id': edge.id }, shape('path', { class: 'reach' }), shape('path', { class: 'wire' }), shape('path', { class: 'wire-tip' }), shape('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' })), [reach, line, tip, words] = group.children, colour = shadeOf(edge.color);
      if (have.has(edge.id)) have.delete(edge.id); else wires.append(group);
      reach.setAttribute('d', made.line);
      line.setAttribute('d', made.line);
      tip.setAttribute('d', made.tips);
      words.setAttribute('x', made.middle[0]);
      words.setAttribute('y', made.middle[1]);
      write(words, edge.label ?? '');
      colour ? group.style.setProperty('--book', colour) : group.style.removeProperty('--book');
      group.classList.toggle('chosen', wire === edge.id);
    }
    for (const group of have.values()) group.remove();
    wires.append(loose);
  }

  function choose(ids, more_) {
    if (!more_) chosen = new Set();
    for (const one of ids) more_ && chosen.has(one) ? chosen.delete(one) : chosen.add(one);
    wire = '';
    for (const card of cards.children) card.classList.toggle('chosen', chosen.has(card.dataset.id));
    for (const group of wires.querySelectorAll('g')) group.classList.remove('chosen');
    drawBar();
  }
  let barFor = '';
  function drawBar() {
    const sign = writing ? '' : wire ? `w${wire}` : chosen.size ? [...chosen].join() : '';
    if (sign !== barFor || !sign) {
      barFor = sign;
      bar.hidden = !sign;
      if (!sign) return;
      const edge = wall.edges.find(one => one.id === wire), only = chosen.size === 1 ? node([...chosen][0]) : undefined, kind = only && kindOf(only);
      const paint = colour => change(() => { if (edge) edge.color = colour; else for (const one of chosen) { if (colour) node(one).color = colour; else delete node(one).color; } if (edge && !colour) delete edge.color; });
      const spots = make('div', { class: 'spots', role: 'group', 'aria-label': 'Colour' }, ...[...SHADES.map((shade, n) => [String(n + 1), shade]), ['', '']].map(([value, shade]) => make('button', { type: 'button', value, style: shade ? `--book:${shade}` : undefined, title: shade ? 'Colour it' : 'No colour', 'aria-label': shade ? `Colour ${value}` : 'No colour', onclick: () => paint(value) }, make('i', { class: 'spot' }))));
      const words = edge && make('input', { class: 'line-input', placeholder: 'Write on the line', 'aria-label': 'Write on the line', value: edge.label ?? '', maxLength: 80, onfocus: () => remember(), oninput: () => { if (words.value.trim()) edge.label = words.value; else delete edge.label; drawWires(); later(); }, onkeydown: event => { event.stopPropagation(); if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); area.focus({ preventScroll: true }); } } });
      const tips = edge && round('swap', 'Change the arrow', () => change(() => { const now = [edge.fromEnd === 'arrow', edge.toEnd !== 'none'], next = now[1] && !now[0] ? [true, true] : now[0] && now[1] ? [false, false] : [false, true]; edge.fromEnd = next[0] ? 'arrow' : 'none'; edge.toEnd = next[1] ? 'arrow' : 'none'; }));
      bar.replaceChildren(...[words, spots, tips, (kind === 'text' || kind === 'group') && round('pen', kind === 'group' ? 'Name this frame' : 'Write on this card', () => edit(only)), kind === 'picture' && /(?:^|\/)drawing[^/]*\.svg$/i.test(only.file) && drawing && round('pen', 'Change the drawing', () => redraw(only)), !edge && round('copy', 'Make a copy', twice), round('bin', edge ? 'Remove this line' : 'Take it off the whiteboard', drop)].filter(Boolean));
      move(bar, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], quick);
    }
    placeBar();
  }
  function placeBar() {
    if (bar.hidden) return;
    const edge = wall.edges.find(one => one.id === wire), box = edge ? { x: route(node(edge.fromNode), node(edge.toNode), edge).middle[0], y: route(node(edge.fromNode), node(edge.toNode), edge).middle[1] - 14, width: 0, height: 28 } : around([...chosen].map(node).filter(Boolean));
    if (!box) return;
    const wide = bar.offsetWidth, room = area.getBoundingClientRect(), x = see.x + (box.x + box.width / 2) * see.zoom - wide / 2, over = see.y + box.y * see.zoom - bar.offsetHeight - 16, under = see.y + (box.y + box.height) * see.zoom + 16;
    bar.style.left = `${Math.max(8, Math.min(room.width - wide - 8, x))}px`;
    bar.style.top = `${Math.max(8, Math.min(room.height - bar.offsetHeight - 76, over < 8 ? under : over))}px`;
  }

  function add(more_, { still, from } = {}) {
    const made = { id: newId(), ...more_ };
    change(() => { wall.nodes = [...wall.nodes, made]; if (from) wall.edges = [...wall.edges, { id: newId(), fromNode: from, toNode: made.id }]; });
    choose([made.id]);
    if (!still) pop(made.id);
    return made;
  }
  const place = (width, height, at) => { const [x, y] = at ?? centre(); return (at ? offSpot : freeSpot)({ x: snap(x - width / 2), y: snap(y - height / 2), width, height }, wall.nodes.filter(one => kindOf(one) !== 'group')); };
  function write_(at, from) { edit(add({ type: 'text', text: '', ...at?.width ? at : place(240, 60, at) }, { from }), true); }
  function addNote(note, at) {
    if (wall.nodes.some(one => one.note === note.id)) { const have = wall.nodes.find(one => one.note === note.id); choose([have.id]); show(have); return toast('That note is on this whiteboard already'); }
    add({ type: 'file', file: `${nameOf(note)}.${note.kind === 'board' ? 'canvas' : 'md'}`, note: note.id, ...place(260, 160, at) });
  }
  function addPicture(path, at) {
    const image_ = make('img'), put = (width, height) => add({ type: 'file', file: path, ...place(width, height, at) });
    image_.onload = () => { const wide = Math.min(PICTURE_WIDE, image_.naturalWidth || PICTURE_WIDE); put(Math.max(60, Math.round(wide)), Math.max(40, Math.round(wide * (image_.naturalHeight || 1) / (image_.naturalWidth || 1)))); };
    image_.onerror = () => put(260, 180);
    image_.src = backend.picture(path);
  }
  async function link(files) {
    finish();
    for (const file of files) {
      if (isPicture(file.name) && !file.folder) { const path = await backend.takePicture(file.path).catch(problem); if (path) addPicture(path); }
      else if (wall.nodes.some(one => one.file === file.path)) toast(`“${short(file.name, 28)}” is on this whiteboard already`);
      else add({ type: 'file', file: file.path, ...place(250, 60) });
    }
  }
  function addFrame() {
    const mine = [...chosen].map(node).filter(one => one && kindOf(one) !== 'group'), box = around(mine), pad = 26;
    const made = add({ type: 'group', label: '', ...box ? { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 } : place(420, 280) });
    edit(made);
  }
  async function sketch(file) {
    const wide = covered()?.element.contains(area), path = await drawing(file);
    if (wide && root.isConnected && !covered()) full();
    return path;
  }
  async function redraw(one) {
    const path = await sketch(one.file).catch(problem);
    if (!path || !node(one.id)) return;
    if (path !== one.file) change(() => { one.file = path; });
    const image_ = cardOf(one.id)?.querySelector('img');
    if (image_) image_.src = /^data:/.test(backend.picture(path)) ? backend.picture(path) : `${backend.picture(path)}?${Date.now()}`;
  }
  function twice() {
    const fresh = new Map();
    change(() => {
      for (const one of [...chosen].map(node)) { const made = { ...one, id: newId(), x: one.x + 30, y: one.y + 30 }; fresh.set(one.id, made.id); wall.nodes = [...wall.nodes, made]; }
      wall.edges = [...wall.edges, ...wall.edges.filter(edge => fresh.has(edge.fromNode) && fresh.has(edge.toNode)).map(edge => ({ ...edge, id: newId(), fromNode: fresh.get(edge.fromNode), toNode: fresh.get(edge.toNode) }))];
    });
    choose([...fresh.values()]);
    fresh.forEach(pop);
  }
  function drop() {
    if (!wire && !chosen.size) return;
    const many = chosen.size;
    for (const one of chosen) { const card = cardOf(one)?.cloneNode(true); if (!card || calm()) continue; card.removeAttribute('data-id'); world.append(card); move(card, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.85)' }], quick, { fill: 'forwards' }).finished.finally(() => card.remove()); }
    change(() => {
      if (wire) wall.edges = wall.edges.filter(edge => edge.id !== wire);
      wall.nodes = wall.nodes.filter(one => !chosen.has(one.id));
      wall.edges = wall.edges.filter(edge => !chosen.has(edge.fromNode) && !chosen.has(edge.toNode));
      chosen = new Set();
      wire = '';
    });
    area.focus({ preventScroll: true });
    if (many > 1) toast(`Took ${many} cards off the whiteboard`, 'Undo', () => step(past, future));
  }

  function edit(one, fresh) {
    finish();
    const card = cardOf(one.id), group = kindOf(one) === 'group', body = card.firstElementChild, key = group ? 'label' : 'text', before = one[key] ?? '', least = fresh ? LEAST.text[1] : one.height;
    const input = make(group ? 'input' : 'textarea', { class: group ? 'wall-label' : 'wall-words', 'aria-label': group ? 'Name of the frame' : 'Write on this card', placeholder: group ? 'Name' : 'Write…', spellcheck: false });
    if (!fresh) remember();
    input.value = before;
    const grow = () => { if (group) return; input.style.height = '0px'; const tall = Math.max(least, Math.ceil((input.scrollHeight + 22) / GRID) * GRID); input.style.height = ''; if (tall !== one.height) { one.height = tall; card.style.height = `${tall}px`; drawWires(); } };
    input.addEventListener('input', () => { one[key] = input.value; grow(); later(); });
    input.addEventListener('blur', () => writing?.input === input && finish());
    input.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.isComposing) return;
      if (event.key === 'Escape' || group && event.key === 'Enter' || command(event) && event.key === 'Enter') { event.preventDefault(); finish(); area.focus({ preventScroll: true }); }
      if (event.key === 'Tab') { event.preventDefault(); finish(); if (node(one.id)) onward(one, event.shiftKey ? 'bottom' : 'right'); }
    });
    writing = { id: one.id, input, one, key, fresh };
    told.delete(card);
    card.classList.add('writing');
    body.replaceChildren(input);
    drawBar();
    grow();
    input.focus({ preventScroll: true });
    if (group) input.select();
    show(one);
  }
  function finish() {
    if (!writing) return;
    const { id: mine, one, key, fresh } = writing, card = cardOf(mine);
    writing = undefined;
    card?.classList.remove('writing');
    if (key === 'text') one.text = (one.text ?? '').trimEnd();
    if (fresh && !one.text) {
      wall.nodes = wall.nodes.filter(other => other.id !== mine);
      wall.edges = wall.edges.filter(edge => edge.fromNode !== mine && edge.toNode !== mine);
      past.pop();
      chosen.delete(mine);
    }
    draw();
    if (key === 'text' && node(mine)) fitWords(one, card);
    later();
  }
  function fitWords(one, card) {
    const body = card.firstElementChild, tall = Math.ceil((body.scrollHeight + 2) / GRID) * GRID;
    if (body.scrollHeight <= body.clientHeight + 2) return;
    one.height = tall;
    draw();
  }
  function onward(one, side) { write_(besides(one, wall.nodes.filter(other => kindOf(other) !== 'group'), side), one.id); }
  function show(one) {
    const box = area.getBoundingClientRect(), left = see.x + one.x * see.zoom, top = see.y + one.y * see.zoom, right = left + one.width * see.zoom, bottom = top + one.height * see.zoom;
    const x = left < 20 ? 20 - left : right > box.width - 20 ? Math.max(20 - left, box.width - 20 - right) : 0, y = top < 56 ? 56 - top : bottom > box.height - 90 ? Math.max(56 - top, box.height - 90 - bottom) : 0;
    if (x || y) { see = { ...see, x: see.x + x, y: see.y + y }; look(false); }
  }

  function follow(event, { moved, ended, near = 4 }) {
    const from = [event.clientX, event.clientY];
    let going = false;
    const onMove = now => { if (!going && Math.hypot(now.clientX - from[0], now.clientY - from[1]) < near) return; going = true; moved(now, (now.clientX - from[0]) / see.zoom, (now.clientY - from[1]) / see.zoom); };
    const stop = (now, off) => { removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onOff); removeEventListener('keydown', onKey, true); ended(now, going && !off, off); };
    const onUp = now => stop(now, false), onOff = now => stop(now, true), onKey = key => { if (key.key === 'Escape' && going) { key.preventDefault(); key.stopPropagation(); stop(key, true); } };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onOff);
    addEventListener('keydown', onKey, true);
  }
  function pan(event) {
    const { x, y } = see;
    area.classList.add('panning');
    follow(event, { near: 3, moved: now => { see = { ...see, x: x + now.clientX - event.clientX, y: y + now.clientY - event.clientY }; look(); }, ended: (now, went) => { area.classList.remove('panning'); if (!went && !event.shiftKey) choose([]); } });
  }
  function catchThem(event) {
    const [x, y] = spot(event), before = new Set(chosen);
    follow(event, {
      moved: now => {
        const [x2, y2] = spot(now), box = { x: Math.min(x, x2), y: Math.min(y, y2), width: Math.abs(x2 - x), height: Math.abs(y2 - y) };
        lasso.hidden = false;
        Object.assign(lasso.style, { left: `${see.x + box.x * see.zoom}px`, top: `${see.y + box.y * see.zoom}px`, width: `${box.width * see.zoom}px`, height: `${box.height * see.zoom}px` });
        chosen = new Set([...before, ...wall.nodes.filter(one => kindOf(one) === 'group' ? inside(one, box) : touches(one, box)).map(one => one.id)]);
        for (const card of cards.children) card.classList.toggle('chosen', chosen.has(card.dataset.id));
      },
      ended: () => { lasso.hidden = true; drawBar(); },
    });
  }
  function carryCards(event, card) {
    const mine = card.dataset.id, was = chosen.has(mine);
    if (event.shiftKey || command(event)) return choose([mine], true);
    if (!was) choose([mine]);
    const lifted = new Set(chosen);
    for (const one of [...lifted].map(node)) if (kindOf(one) === 'group') for (const other of wall.nodes) if (other !== one && inside(other, one)) lifted.add(other.id);
    const from = new Map([...lifted].map(one => [one, { x: node(one).x, y: node(one).y }])), before = image();
    follow(event, {
      moved: (now, x, y) => {
        area.classList.add('carrying');
        for (const [one, at] of from) { const it = node(one), box = cardOf(one); it.x = snap(at.x + x); it.y = snap(at.y + y); box.classList.add('lifted-card'); box.style.left = `${it.x}px`; box.style.top = `${it.y}px`; }
        drawWires();
        placeBar();
      },
      ended: (now, went, off) => {
        area.classList.remove('carrying');
        for (const [one, at] of from) { cardOf(one)?.classList.remove('lifted-card'); if (off) Object.assign(node(one), at); }
        if (off) return draw();
        if (!went) { if (was && chosen.size > 1) choose([mine]); return; }
        if (image() === before) return;
        past = [...past.slice(-99), before];
        future = [];
        draw();
        later();
      },
    });
  }
  function pull(event, card, side) {
    const from = node(card.dataset.id);
    let to;
    area.classList.add('joining');
    follow(event, {
      moved: now => {
        const [x, y] = spot(now), over = document.elementsFromPoint(now.clientX, now.clientY).map(element => element.closest?.('.wall-card')).find(other => other && other !== card);
        to?.classList.remove('over');
        to = over;
        to?.classList.add('over');
        const end = to ? node(to.dataset.id) : { x, y, width: 0, height: 0 };
        loose.setAttribute('d', route(from, end, to ? {} : { fromSide: side, toEnd: 'none' }).line);
      },
      ended: (now, went, off) => {
        area.classList.remove('joining');
        loose.setAttribute('d', '');
        to?.classList.remove('over');
        if (off) return;
        if (!went) return onward(from, side);
        const [x, y] = spot(now);
        if (!to) return write_({ x: snap(side === 'left' ? x - 240 : side === 'right' ? x : x - 120), y: snap(side === 'top' ? y - 60 : side === 'bottom' ? y : y - 30), width: 240, height: 60 }, from.id);
        const have = wall.edges.find(edge => edge.fromNode === from.id && edge.toNode === to.dataset.id);
        if (have) return toast('Those two are joined already');
        change(() => { wall.edges = [...wall.edges, { id: newId(), fromNode: from.id, toNode: to.dataset.id }]; });
        const line = wires.querySelector('g:last-of-type .wire'), long = line?.getTotalLength?.() ?? 0;
        if (long) move(line, [{ strokeDasharray: long, strokeDashoffset: long }, { strokeDasharray: long, strokeDashoffset: 0 }], smooth);
      },
    });
  }
  function stretch(event, card) {
    const one = node(card.dataset.id), kind = kindOf(one), from = { width: one.width, height: one.height }, before = image(), [wide, tall] = LEAST[kind];
    choose([one.id]);
    follow(event, {
      near: 1,
      moved: (now, x, y) => {
        one.width = Math.max(wide, snap(from.width + x));
        one.height = kind === 'picture' ? Math.max(tall, Math.round(one.width * from.height / from.width)) : Math.max(tall, snap(from.height + y));
        card.style.width = `${one.width}px`;
        card.style.height = `${one.height}px`;
        drawWires();
        placeBar();
      },
      ended: (now, went, off) => { if (off) Object.assign(one, from); else if (image() !== before) { past = [...past.slice(-99), before]; future = []; later(); } draw(); },
    });
  }

  area.addEventListener('pointerdown', event => {
    if (event.target.closest('.wall-tools, .wall-side, .wall-bar') || writing && event.target === writing.input) return;
    const card = event.target.closest('.wall-card'), group = event.target.closest('.wires g');
    finish();
    if (event.target.closest('.round')) return;
    area.focus({ preventScroll: true });
    if (event.button === 1 || event.button === 0 && !card && !group && !event.shiftKey) { event.preventDefault(); return pan(event); }
    if (event.button) return;
    event.preventDefault();
    if (event.target.matches('.joint')) return pull(event, card, event.target.dataset.side);
    if (event.target.matches('.stretch')) return stretch(event, card);
    if (card) return carryCards(event, card);
    if (group) { choose([]); wire = group.dataset.id; group.classList.add('chosen'); return drawBar(); }
    catchThem(event);
  });
  area.addEventListener('pointermove', event => { last = spot(event); });
  area.addEventListener('pointerleave', () => { last = undefined; });
  area.addEventListener('dblclick', event => {
    if (event.target.closest('.wall-tools, .wall-side, .wall-bar, .round, .wall-words, .joint, .stretch')) return;
    const card = event.target.closest('.wall-card'), one = card && node(card.dataset.id);
    if (event.target.closest('.wires g')) return bar.querySelector('input')?.focus();
    if (!one || kindOf(one) === 'group' && !event.target.closest('.wall-label')) return write_(spot(event));
    openIt(one);
  });
  function openIt(one) {
    const kind = kindOf(one), note = kind === 'note' && noteOf(one);
    if (kind === 'text' || kind === 'group') return edit(one);
    if (note) return openNote(note.id);
    if (kind === 'file') return openFile(one);
    if (kind === 'link') return backend.openWeb(one.url).catch(problem);
    if (kind === 'picture' && drawing && /(?:^|\/)drawing[^/]*\.svg$/i.test(one.file)) redraw(one);
  }
  area.addEventListener('wheel', event => {
    if (writing && event.target === writing.input && writing.input.scrollHeight > writing.input.clientHeight + 2) return;
    event.preventDefault();
    if (command(event)) { const box = area.getBoundingClientRect(); return zoomAt(event.clientX - box.left, event.clientY - box.top, see.zoom * Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * (event.deltaMode ? .05 : .008))); }
    const step_ = event.deltaMode ? 18 : 1, [x, y] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
    see = { ...see, x: see.x - x * step_, y: see.y - y * step_ };
    look();
  }, { passive: false });
  let pinch;
  area.addEventListener('gesturestart', event => { event.preventDefault(); pinch = see.zoom; });
  area.addEventListener('gesturechange', event => { event.preventDefault(); const box = area.getBoundingClientRect(); zoomAt(event.clientX - box.left, event.clientY - box.top, pinch * event.scale); });
  area.addEventListener('gestureend', event => event.preventDefault());

  const nudge = (x, y) => change(() => { for (const one of [...chosen].map(node)) { one.x += x; one.y += y; } });
  area.addEventListener('keydown', event => {
    if (event.target !== area || event.isComposing) return;
    const key = event.key.toLowerCase(), only = chosen.size === 1 && node([...chosen][0]), arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    const done = work => { event.preventDefault(); event.stopPropagation(); work(); };
    if (command(event)) {
      if (key === 'z') return done(() => event.shiftKey ? step(future, past) : step(past, future));
      if (key === 'y') return done(() => step(future, past));
      if (key === 'a') return done(() => choose(wall.nodes.map(one => one.id)));
      if (key === 'd') return done(() => chosen.size && twice());
      return;
    }
    if (key === 'escape' && (chosen.size || wire)) return done(() => choose([]));
    if (key === 'backspace' || key === 'delete') return done(drop);
    if (arrow) return done(() => { const by = event.shiftKey ? GRID * 5 : GRID; if (chosen.size) nudge(arrow[0] * by, arrow[1] * by); else { see = { ...see, x: see.x - arrow[0] * 60, y: see.y - arrow[1] * 60 }; look(false); } });
    if (key === 'enter') return done(() => only ? openIt(only) : !chosen.size && write_());
    if (key === 'tab' && only && kindOf(only) !== 'group') return done(() => onward(only, event.shiftKey ? 'bottom' : 'right'));
    if (event.altKey) return;
    if (key === '+' || key === '=') return done(() => zoomTo(see.zoom * 1.25));
    if (key === '-') return done(() => zoomTo(see.zoom / 1.25));
    if (key === '0') return done(() => zoomTo(1));
    if (key === '1') return done(() => fit(true));
  });
  area.addEventListener('copy', event => {
    if (event.target !== area || !chosen.size) return;
    event.preventDefault();
    const mine = [...chosen].map(node), text = mine.map(one => one.text ?? one.url ?? one.label ?? (kindOf(one) === 'note' && noteOf(one) ? nameOf(noteOf(one)) : lastPart(one.file ?? ''))).filter(Boolean).join('\n\n');
    copied = { text, nodes: structuredClone(mine), edges: structuredClone(wall.edges.filter(edge => chosen.has(edge.fromNode) && chosen.has(edge.toNode))) };
    event.clipboardData.setData('text/plain', text);
  });
  area.addEventListener('paste', event => {
    if (event.target !== area) return;
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain').trim(), [file] = [...event.clipboardData.files].filter(one => /^image\//.test(one.type)), at = last;
    if (copied && text === copied.text.trim()) return again(at ?? centre());
    if (file) { const reader = new FileReader(); reader.onload = () => backend.keepPicture(file.name ?? '', reader.result).then(path => addPicture(path, at)).catch(problem); return reader.readAsDataURL(file); }
    if (!text) return;
    if (webIn(text) === text) return void add({ type: 'link', url: text, ...place(270, 60, at) });
    const made = add({ type: 'text', text, ...place(280, 80, at) });
    fitWords(made, cardOf(made.id));
  });
  function again(at) {
    const box = around(copied.nodes), fresh = new Map(copied.nodes.map(one => [one.id, newId()])), x = snap(at[0] - box.width / 2 - box.x), y = snap(at[1] - box.height / 2 - box.y);
    change(() => {
      wall.nodes = [...wall.nodes, ...structuredClone(copied.nodes).map(one => ({ ...one, id: fresh.get(one.id), x: one.x + x, y: one.y + y }))];
      wall.edges = [...wall.edges, ...copied.edges.map(edge => ({ ...edge, id: newId(), fromNode: fresh.get(edge.fromNode), toNode: fresh.get(edge.toNode) }))];
    });
    choose([...fresh.values()]);
    fresh.forEach(pop);
  }

  function paper() {
    const box = around(wall.nodes);
    if (!box) return;
    const copy = world.cloneNode(true), pad = 40;
    for (const part of copy.querySelectorAll('.joint, .stretch, .round, .loose, .reach')) part.remove();
    for (const part of copy.querySelectorAll('.chosen')) part.classList.remove('chosen');
    copy.style.transform = `translate(${pad - box.x}px, ${pad - box.y}px)`;
    return { body: make('div', { class: 'wall-print' }, copy), width: box.width + pad * 2, height: box.height + pad * 2 };
  }
  function full() {
    if (covered()?.element.contains(area)) return covered().away();
    const from = area.getBoundingClientRect(), mark = make('i', { hidden: true }), room = make('div', { class: 'wall-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Whiteboard' });
    area.replaceWith(mark);
    room.append(area);
    big.replaceChildren(icon('shrink'));
    big.title = 'Back to the window';
    see = { ...see, x: see.x + from.left, y: see.y + from.top };
    const back = () => { const now = area.getBoundingClientRect(); mark.replaceWith(area); big.replaceChildren(icon('grow')); big.title = 'Fill the window'; const then = area.getBoundingClientRect(); see = { ...see, x: see.x + now.left - then.left, y: see.y + now.top - then.top }; look(); requestAnimationFrame(() => root.isConnected && area.focus({ preventScroll: true })); };
    cover(room, { leave: back });
    look();
    area.focus({ preventScroll: true });
  }

  new ResizeObserver(() => { if (!area.offsetWidth) return; if (!views.has(shown)) fit(); else placeBar(); }).observe(area);
  function load(note) {
    finish();
    shown = note.id;
    kept = note.text;
    wall = readWall(note.text);
    past = [];
    future = [];
    chosen = new Set();
    wire = '';
    area.classList.toggle('broken', wall.broken);
    write(hint.querySelector('b'), wall.broken ? 'This whiteboard can’t be read' : 'An empty whiteboard');
    write(hint.querySelector('p'), wall.broken ? 'Its file is damaged. Press the three dots above and look at older versions.' : 'Double-click anywhere to write a card. Pull a line from a card’s edge to join it to another.');
    draw();
    if (views.has(shown)) { see = views.get(shown); look(); } else requestAnimationFrame(() => fit());
    lookFor();
  }
  function update() {
    const note = planner.note(id());
    if (shown !== note.id) { if (shown) { finish(); settle(); } title.value = note.title; known = linkName(nameOf(note)); load(note); if (!note.title && !note.text) queueMicrotask(() => title.focus({ preventScroll: true })); }
    else if (note.text !== kept && !timer) { load(note); }
    else for (const one of wall.nodes) { const card = cardOf(one.id); if (card && kindOf(one) === 'note') fillCard(card, one); }
    if (document.activeElement !== title && title.value !== note.title && !timer) title.value = note.title;
    drawChips(acts(note, { save }));
  }
  const over = (x, y) => { const box = area.getBoundingClientRect(); return area.isConnected && x > box.left && x < box.right && y > box.top && y < box.bottom ? area : undefined; };
  return { root, update, link, save, over, takeNote: (note, x, y) => { addNote(note, spot({ clientX: x, clientY: y })); } };
}
