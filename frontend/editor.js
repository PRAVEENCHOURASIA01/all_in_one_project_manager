import * as m from './marks.js';
import * as edits from './edits.js';
import { paint, readDom, measure, seek, atomAt } from './inline.js';
import { fromHtml, toHtml, toPlain } from './html.js';
import { drawMaths } from './maths.js';
import { mathsPad } from './mathspad.js';
import { colour, LANGUAGES } from './codes.js';
import { tableView, TABLES } from './tables.js';
import { menu, menuOpen } from './menu.js';
import { make, icon, round, write } from './page.js';
import { linkName } from './names.js';
import { glide, move, bump, smooth, lively, wait, calm } from './motion.js';

const { BOLD, ITALIC, UNDER, STRIKE, MARK, CODE } = m;
const mac = /Mac/.test(navigator.platform), command = event => mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
const keys = (letter, shift) => mac ? `${shift ? '⇧' : ''}⌘${letter}` : `Ctrl+${shift ? 'Shift+' : ''}${letter}`;
const KINDS = [
  { name: 'Text', icon: 'text', type: 'p', words: 'text plain normal paragraph' },
  { name: 'Big heading', sign: 'H1', type: 'head', more: { level: 1 }, keys: '#', words: 'heading title big h1' },
  { name: 'Heading', sign: 'H2', type: 'head', more: { level: 2 }, keys: '##', words: 'heading h2 medium' },
  { name: 'Small heading', sign: 'H3', type: 'head', more: { level: 3 }, keys: '###', words: 'heading h3 small' },
  { name: 'List', icon: 'bullets', type: 'bullet', keys: '-', words: 'list bullets points' },
  { name: 'Numbered list', icon: 'numbers', type: 'number', keys: '1.', words: 'list numbers numbered steps' },
  { name: 'Checklist', icon: 'list', type: 'check', keys: '[]', words: 'checklist todo tasks tick checkbox' },
  { name: 'Quote', icon: 'quote', type: 'quote', keys: '>', words: 'quote said' },
  { name: 'Code', icon: 'code', type: 'code', keys: '```', words: 'code program' },
];
const FORMATS = [['B', BOLD, 'Bold', 'B'], ['I', ITALIC, 'Italic', 'I'], ['U', UNDER, 'Underline', 'U'], ['S', STRIKE, 'Cross out', 'X', true]];

export function editor({ changed, notes = () => [], has = () => true, openNote, openWeb, openTag, source = path => path, keepPicture, choosePicture, drawing, toast = () => {}, label = 'Note', hint = 'Write anything, or press / to add something' }) {
  const env = { has, source };
  const sheet = make('div', { class: 'sheet-of-words', contentEditable: 'true', spellcheck: true, role: 'textbox', 'aria-multiline': 'true', 'aria-label': label });
  const grip = make('button', { class: 'grip', type: 'button', tabIndex: -1, title: 'Drag to move. Click for more.', 'aria-label': 'Move this line' }, icon('grip'));
  const mark = make('i', { class: 'drop-line', hidden: true });
  const area = make('div', { class: 'words-area' }, sheet, grip, mark);
  let blocks = [m.block()], views = new Map(), past = [], future = [], lastKind = '', lastTime = 0, pending, pendingAt, held, asking, touched, busy = false;

  const at = id => blocks.findIndex(part => part.id === id);
  const viewOf = b => views.get(blocks[b].id);
  const swap = (b, part) => { blocks = blocks.map((old, n) => n === b ? part : old); return blocks; };
  const told = () => { changed(); };

  function textView(id) {
    const host = make('div', { class: 'text' }), element = make('div', { class: 'part', 'data-id': id, 'data-key': `b:${id}` }, host);
    let side, bar;
    return { id, kind: 'text', element, host, update(part) {
      element.dataset.type = part.type === 'head' ? `h${Math.min(part.level, 4)}` : part.type;
      element.style.setProperty('--depth', String(part.depth || 0));
      if (part.type === 'check') {
        side ??= element.insertBefore(make('button', { class: 'check', type: 'button', role: 'checkbox', contentEditable: 'false', tabIndex: -1, onpointerdown: event => event.preventDefault(), onclick: () => tick(id) }, make('i', {}, icon('tick'))), host);
        side.setAttribute('aria-checked', String(!!part.done));
        side.setAttribute('aria-label', m.plain(part.inline) || 'Empty');
      } else { side?.remove(); side = undefined; }
      element.classList.toggle('done', part.type === 'check' && !!part.done);
      if (part.type === 'code') {
        bar ??= element.appendChild(codeBar(id));
        bar.firstChild.value = LANGUAGES.includes(part.lang) ? part.lang : '';
      } else { bar?.remove(); bar = undefined; }
      this.draw(part);
    }, draw(part) {
      if (part.type === 'code') {
        const text = m.plain(part.inline), parts = colour(text, part.lang).map(([word, kind]) => kind ? make('span', { class: `c-${kind}` }, word) : word);
        host.replaceChildren(...parts, ...!text || text.endsWith('\n') ? [make('br')] : []);
      } else paint(host, part.inline, env);
      element.classList.toggle('empty', !part.inline.length);
    } };
  }

  function codeBar(id) {
    const choose = make('select', { 'aria-label': 'Language', onchange: event => { remember(); swap(at(id), m.change(blocks[at(id)], { lang: event.target.value })); draw(); told(); } }, LANGUAGES.map(name => make('option', { value: name }, { '': 'Any code', cpp: 'C++', html: 'HTML', css: 'CSS', sql: 'SQL', javascript: 'JavaScript' }[name] ?? name[0].toUpperCase() + name.slice(1))));
    return make('div', { class: 'code-bar', contentEditable: 'false' }, choose, round('copy', 'Copy the code', () => navigator.clipboard.writeText(m.plain(blocks[at(id)].inline)).then(() => toast('Copied'), () => toast('This could not be copied'))));
  }

  const solid = (id, type, ...inside) => make(type === 'picture' ? 'figure' : 'div', { class: 'part solid', contentEditable: 'false', 'data-type': type, 'data-id': id, 'data-key': `b:${id}` }, ...inside);
  const keep = (id, part) => { swap(at(id), part); views.get(id).part = part; told(); };
  const edit = (id, what, kind = '') => { remember(kind); swap(at(id), m.change(blocks[at(id)], what)); draw(); told(); };
  const drop = id => { const b = at(id); apply({ ...edits.erase(blocks, { b, at: 0 }, { b, at: 1 }) }); };

  function pictureView(id) {
    const image = make('img', { draggable: false }), caption = make('input', { class: 'caption', placeholder: 'Add a few words', 'aria-label': 'About this picture' });
    const sizes = make('div', { class: 'choice' }, [[240, 'Small'], [440, 'Medium'], [0, 'Full']].map(([width, name]) => make('button', { type: 'button', value: String(width), onclick: () => edit(id, { width }) }, name)));
    const pen = round('pen', 'Change the drawing', () => redraw(id)), frame = make('div', { class: 'frame' }, image, make('div', { class: 'picture-tools' }, sizes, pen, round('bin', 'Remove from the note', () => drop(id))));
    const element = solid(id, 'picture', frame, caption);
    let version = 0;
    image.addEventListener('error', () => element.classList.add('lost'));
    image.addEventListener('load', () => element.classList.remove('lost'));
    image.addEventListener('dblclick', () => element.classList.contains('drawn') && redraw(id));
    caption.addEventListener('input', () => { remember('caption'); keep(id, m.change(blocks[at(id)], { alt: caption.value.replace(/[[\]|]/g, '') })); });
    caption.addEventListener('keydown', event => { event.stopPropagation(); if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); leave(id, 1); } });
    return { id, kind: 'picture', element, fresh: () => { version++; image.src = `${source(blocks[at(id)].src)}${/^data:/.test(source(blocks[at(id)].src)) ? '' : `?${version}`}`; }, update(part) {
      const src = `${source(part.src)}${version && !/^data:/.test(source(part.src)) ? `?${version}` : ''}`, drawn = /(?:^|\/)drawing[^/]*\.svg$/i.test(part.src);
      if (image.getAttribute('src') !== src) image.src = src;
      image.alt = part.alt || (drawn ? 'Drawing' : 'Picture');
      element.classList.toggle('drawn', drawn);
      pen.hidden = !drawn || !drawing;
      element.style.setProperty('--wide', part.width ? `${part.width}px` : '100%');
      for (const button of sizes.children) button.setAttribute('aria-checked', String(Number(button.value) === (part.width === 240 || part.width === 440 ? part.width : 0)));
      if (document.activeElement !== caption) caption.value = part.alt;
      element.classList.toggle('told', !!part.alt);
    } };
  }
  async function redraw(id) {
    const part = blocks[at(id)], path = await drawing?.(part.src).catch(error => toast(error.message));
    if (path && at(id) >= 0) { if (path !== part.src) edit(id, { src: path }); views.get(id).fresh(); told(); }
  }

  function mathsView(id) {
    const shown = make('div', { class: 'sum-shown', role: 'button', tabIndex: 0, title: 'Click to change', onclick: () => open(), onkeydown: event => { if (event.key === 'Enter') { event.preventDefault(); open(); } } }), element = solid(id, 'maths', shown);
    let pad;
    function open() {
      if (pad) return;
      remember();
      pad = mathsPad({ tex: blocks[at(id)].tex, big: true, change: tex => { keep(id, m.change(blocks[at(id)], { tex })); view(tex); }, done: () => { shut(); leave(id, 1); } });
      element.append(pad.root);
      element.classList.add('open');
      move(pad.root, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], smooth);
      pad.focus();
    }
    function shut() { pad?.root.remove(); pad = undefined; element.classList.remove('open'); if (at(id) >= 0 && !blocks[at(id)].tex) drop(id); }
    const view = tex => shown.replaceChildren(tex ? drawMaths(tex, true) : make('small', {}, 'Type the maths below, or press the buttons'));
    element.addEventListener('focusout', () => setTimeout(() => pad && !element.contains(document.activeElement) && document.hasFocus() && shut(), 80));
    return { id, kind: 'maths', element, enter: open, update: part => view(part.tex) };
  }

  function create(part) {
    if (m.isText(part)) return textView(part.id);
    if (part.type === 'table') {
      const view = tableView({ changed: next => keep(part.id, next), leave: way => leave(part.id, way), env, remember });
      view.element.dataset.id = part.id;
      view.element.dataset.key = `b:${part.id}`;
      return Object.assign(view, { id: part.id, kind: 'table' });
    }
    if (part.type === 'picture') return pictureView(part.id);
    if (part.type === 'maths') return mathsView(part.id);
    return { id: part.id, kind: 'line', element: solid(part.id, 'line', make('hr')), update() {} };
  }

  const kindOf = part => m.isText(part) ? 'text' : part.type;
  function draw() {
    const numbers = m.count(blocks), left = new Set(views.keys());
    let spot = sheet.firstChild;
    for (const part of blocks) {
      let view = views.get(part.id);
      if (view && view.kind !== kindOf(part)) { if (spot === view.element) spot = spot.nextSibling; view.element.remove(); view = undefined; }
      if (!view) { view = create(part); views.set(part.id, view); }
      left.delete(part.id);
      if (view.part !== part) { view.part = part; view.update(part); }
      const n = numbers.get(part.id);
      if (n !== undefined) view.element.dataset.n = `${n}.`;
      if (view.element === spot) spot = spot.nextSibling;
      else sheet.insertBefore(view.element, spot);
    }
    for (const id of left) { views.get(id).element.remove(); views.delete(id); }
    while (spot) { const next = spot.nextSibling; spot.remove(); spot = next; }
    sheet.classList.toggle('blank', blocks.length === 1 && blocks[0].type === 'p' && !blocks[0].inline.length);
    sheet.dataset.hint = hint;
  }

  function spotOf(node, offset) {
    if (node === sheet || node === area) { const child = node === sheet ? sheet.children[offset] : undefined, b = child ? at(child.dataset.id) : blocks.length - 1; return b < 0 ? undefined : { b, at: child ? 0 : edits.sizeOf(blocks[b]) }; }
    const element = (node.nodeType === 1 ? node : node.parentElement)?.closest('.part'), b = element ? at(element.dataset.id) : -1;
    if (b < 0) return;
    const { host } = viewOf(b), size = edits.sizeOf(blocks[b]);
    if (!host) return { b, at: node === element && offset ? 1 : 0 };
    if (host.contains(node)) return { b, at: Math.min(measure(host, node, offset), size) };
    return { b, at: node === element ? offset > [...element.childNodes].indexOf(host) ? size : 0 : node.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_PRECEDING ? size : 0 };
  }
  function chosen() {
    const picked = getSelection();
    if (!picked?.rangeCount || !sheet.contains(picked.anchorNode) || !sheet.contains(picked.focusNode) || (picked.anchorNode.nodeType === 1 ? picked.anchorNode : picked.anchorNode.parentElement).closest('.cell, .code-bar')) return;
    const from = spotOf(picked.anchorNode, picked.anchorOffset), to = spotOf(picked.focusNode, picked.focusOffset);
    return from && to && { ...edits.inOrder({ from, to }), collapsed: from.b === to.b && from.at === to.at };
  }
  const nodeAt = spot => { const view = viewOf(spot.b); return view.host ? seek(view.host, spot.at) : [sheet, [...sheet.children].indexOf(view.element) + (spot.at ? 1 : 0)]; };
  const byId = range => range && { from: { id: blocks[range.from.b].id, at: range.from.at }, to: { id: blocks[range.to.b].id, at: range.to.at } };
  function recall() {
    if (held) { const from = at(held.from.id), to = at(held.to.id); if (from >= 0 && to >= 0) return { from: { b: from, at: Math.min(held.from.at, edits.sizeOf(blocks[from])) }, to: { b: to, at: Math.min(held.to.at, edits.sizeOf(blocks[to])) }, collapsed: held.from.id === held.to.id && held.from.at === held.to.at }; }
    const b = blocks.length - 1, end = { b, at: edits.sizeOf(blocks[b]) };
    return { from: end, to: end, collapsed: true };
  }
  const where = () => chosen() ?? recall();

  function select(from, to = from) {
    if (document.activeElement !== sheet) sheet.focus({ preventScroll: true });
    getSelection().setBaseAndExtent(...nodeAt(from), ...nodeAt(to));
    held = byId({ from, to });
    follow();
  }
  function follow() {
    const box = caretBox(), roll = sheet.closest('#view, .side-note');
    if (!box || !roll) return;
    const edge = roll.getBoundingClientRect(), top = edge.top + 62, bottom = edge.bottom - 34;
    if (box.bottom > bottom) roll.scrollTop += box.bottom - bottom;
    else if (box.top < top) roll.scrollTop -= top - box.top;
  }
  function caretBox() {
    const picked = getSelection();
    if (!picked.rangeCount) return;
    const range = picked.getRangeAt(0), [box] = [...range.getClientRects()].slice(-1);
    if (box && (box.height || box.width)) return box;
    const node = picked.focusNode, element = (node?.nodeType === 1 ? node.childNodes[picked.focusOffset]?.getBoundingClientRect?.() && node.childNodes[picked.focusOffset] || node : node?.parentElement), full = element?.getBoundingClientRect();
    return full && { left: full.left, right: full.left, top: full.top, bottom: Math.min(full.bottom, full.top + 28), width: 0, height: Math.min(full.height, 28) };
  }

  function remember(kind = '') {
    const time = Date.now(), here = document.activeElement?.closest?.('.part')?.dataset.id ?? chosen()?.from.b;
    if (kind && lastKind === `${kind}${here}` && time - lastTime < 1200) { lastTime = time; return; }
    lastKind = kind && `${kind}${here}`;
    lastTime = time;
    past.push({ blocks, range: byId(chosen()) ?? held });
    if (past.length > 300) past.shift();
    future = [];
  }
  function travel(from, to) {
    const back = from.pop();
    if (!back) return;
    to.push({ blocks, range: byId(chosen()) ?? held });
    blocks = back.blocks;
    held = back.range;
    lastKind = '';
    pending = undefined;
    draw();
    const range = recall();
    select(range.from, range.to);
    told();
  }
  const undo = () => travel(past, future), redo = () => travel(future, past);

  function apply(got, kind = '', until) {
    if (!got) return;
    remember(kind);
    blocks = got.blocks.length ? got.blocks : [m.block()];
    if (!m.isText(blocks.at(-1))) blocks = [...blocks, m.block()];
    draw();
    if (got.solid) select({ b: got.caret.b, at: 0 }, { b: got.caret.b, at: 1 });
    else select(got.caret, until);
    pending = undefined;
    told();
    state();
  }

  const PLAIN = { style: 0, href: '' };
  function looks(part, spot) {
    const before = m.pieceAt(part.inline, spot), after = m.pieceAt(part.inline, spot + 1), base = before ?? after;
    if (!base || base.kind) return PLAIN;
    return before === after ? { style: base.style, href: base.href } : { style: base.style & ~CODE, href: '' };
  }
  function easy(part, spot) {
    if (pending || !m.isText(part)) return false;
    if (part.type === 'code') return true;
    const before = m.pieceAt(part.inline, spot), after = m.pieceAt(part.inline, spot + 1), tight = piece => piece && (piece.kind || piece.href || piece.style & CODE);
    return before ? before === after && !before.kind || !tight(before) : !tight(after);
  }
  function type(text, range) {
    let next = blocks, caret = range.from;
    if (!range.collapsed) ({ blocks: next, caret } = edits.erase(blocks, range.from, range.to));
    const look = pending ?? (m.isText(next[caret.b]) ? looks(next[caret.b], caret.at) : PLAIN);
    apply(edits.insert(next, caret, [m.words(text, look.style, look.href)]), 'type');
    typed(text, { ...recall().to });
  }

  function readBack(data) {
    const b = touched !== undefined && at(touched) >= 0 ? at(touched) : chosen()?.to.b;
    touched = undefined;
    if (b === undefined || sheet.children.length !== blocks.length || !viewOf(b).host || !viewOf(b).element.contains(viewOf(b).host)) { views = new Map(); sheet.replaceChildren(); draw(); const back = recall(); select(back.from, back.to); return; }
    const view = viewOf(b), inline = readDom(view.host), part = m.change(blocks[b], { inline: blocks[b].type === 'code' ? m.tidy([m.words(m.plain(inline))]) : inline });
    swap(b, part);
    view.part = part;
    const range = chosen();
    view.element.classList.toggle('empty', !inline.length);
    sheet.classList.toggle('blank', blocks.length === 1 && part.type === 'p' && !inline.length);
    held = byId(range) ?? held;
    if (part.type === 'code') { const spot = range?.to.at; view.draw(part); if (spot !== undefined) select({ b, at: spot }); }
    else if (!inline.length) { view.draw(part); select({ b, at: 0 }); }
    told();
    if (range?.collapsed) typed(data, range.to);
  }

  function typed(data, { b, at: spot }) {
    const part = blocks[b];
    if (!m.isText(part) || part.type === 'code') return;
    const flat = m.flat(part.inline).slice(0, spot);
    if (asking) return ask();
    if (data === ' ') {
      const what = edits.startsAs(part, spot - 1);
      if (what) return apply({ blocks: blocks.map((old, n) => n === b ? m.change(part, { depth: part.depth, ...what, inline: m.cut(part.inline, spot) }) : old), caret: { b, at: 0 } });
      const word = /\S+(?= $)/.exec(flat)?.[0] ?? '', url = m.webIn(word) === word ? word : /^www\.[^\s.]+\.\S+[^\s.,]$/.test(word) ? `https://${word}` : '';
      if (url && !m.pieceAt(part.inline, spot - 1)?.href) return apply({ blocks: blocks.map((old, n) => n === b ? m.change(part, { inline: m.dress(part.inline, spot - 1 - word.length, spot - 1, () => ({ href: url })) }) : old), caret: { b, at: spot } }, 'link');
    }
    if (data && '*_~=`$'.includes(data)) {
      const pair = edits.pairAt(part.inline, spot);
      if (pair?.maths) return apply({ blocks: blocks.map((old, n) => n === b ? m.change(part, { inline: m.sew(m.cut(part.inline, 0, pair.start), m.maths(pair.maths), m.cut(part.inline, spot)) }) : old), caret: { b, at: pair.start + 1 } });
      if (pair) {
        const size = pair.mark.length, inside = m.cut(part.inline, pair.start + size, spot - size).map(piece => piece.kind ? piece : m.words(piece.text, piece.style | pair.bit, piece.href));
        apply({ blocks: blocks.map((old, n) => n === b ? m.change(part, { inline: m.sew(m.cut(part.inline, 0, pair.start), inside, m.cut(part.inline, spot)) }) : old), caret: { b, at: pair.start + m.lengthOf(inside) } });
        wear({ style: 0, href: '' });
        return;
      }
    }
    if (data === '[' && flat.endsWith('[[')) return askFor('note', b, spot);
    if (data === '/' && (spot === 1 || /\s/.test(flat.at(-2)))) return askFor('add', b, spot);
    if (data && /[^\p{L}\p{N}_-]/u.test(data) && /(?:^|\s)#[\p{L}\p{N}_-]+.?$/u.test(flat)) { viewOf(b).draw(part); select({ b, at: spot }); }
  }
  const wear = look => { pending = look; pendingAt = JSON.stringify(held); state(); };

  function askFor(kind, b, spot) {
    asking = { kind, id: blocks[b].id, start: spot, box: caretBox() };
    const mine = asking;
    asking.view = menu({ at: () => mine.box ?? sheet.getBoundingClientRect(), items: choices(''), choose: item => answer(item, mine), wide: kind === 'add' });
    asking.view.left = () => { if (asking === mine) asking = undefined; };
  }
  function ask() {
    const range = chosen(), part = range && blocks[range.to.b];
    if (!range?.collapsed || part.id !== asking.id || range.to.at < asking.start) return asking?.view.away();
    const query = m.flat(part.inline).slice(asking.start, range.to.at);
    if (asking.kind === 'note' && query.endsWith(']]')) { const name = query.slice(0, -2).trim(); return name ? answer({ note: name }) : asking.view.away(); }
    if (asking.kind === 'add' && /\s\s|\s$/.test(query) && !choices(query).length) return asking.view.away();
    asking.query = query;
    asking.view.fill(choices(query));
  }
  function choices(query) {
    const typed_ = query.trim().toLowerCase(), fits = text => typed_.split(/\s+/).every(word => text.toLowerCase().includes(word));
    if (asking.kind === 'add') return adds().filter(item => fits(`${item.name} ${item.words}`));
    const list = notes().filter(note => fits(note.name)).slice(0, 8).map(note => ({ name: note.name, about: note.about, sheet: true, note: note.name, to: note.to }));
    if (typed_ && !list.some(item => item.name.toLowerCase() === typed_)) list.push({ name: `New note “${query.trim()}”`, icon: 'plus', note: query.trim(), fresh: true });
    return list.length ? list : [{ name: 'Type the name of a note', icon: 'note', note: '' }];
  }
  function answer(item, { kind, id, start } = asking) {
    const range = where(), b = at(id), end = range.to.b === b ? range.to.at : start;
    asking?.view.away();
    asking = undefined;
    if (b < 0) return;
    if (kind === 'note') { if (!item.note) return; apply({ blocks: blocks.map((old, n) => n === b ? m.change(old, { inline: m.sew(m.cut(old.inline, 0, start - 2), item.to ? m.noteLink(item.to, item.note) : m.noteLink(linkName(item.note)), m.cut(old.inline, end)) }) : old), caret: { b, at: start - 1 } }); return; }
    apply({ blocks: blocks.map((old, n) => n === b ? m.change(old, { inline: m.sew(m.cut(old.inline, 0, start - 1), m.cut(old.inline, end)) }) : old), caret: { b, at: start - 1 } });
    item.act();
  }

  async function fetchPicture(ask) {
    const spot = byId(where()), path = await ask().catch(error => toast(error.message));
    if (!path) return;
    held = spot;
    const { from, to } = recall();
    select(from, to);
    put(m.block('picture', { src: path, alt: '', width: 0 }));
  }
  function put(...fresh) {
    const range = where(), got = range.collapsed ? { blocks, caret: range.from } : edits.erase(blocks, range.from, range.to), part = got.blocks[got.caret.b];
    apply(edits.insertBlocks(got.blocks, m.isText(part) && part.type !== 'p' && got.caret.at === 0 && edits.sizeOf(part) ? { b: got.caret.b, at: edits.sizeOf(part) } : got.caret, fresh));
    const view = views.get(fresh[0].id);
    view?.pop?.();
    if (view && !view.pop) move(view.element, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], lively);
    return view;
  }
  const adds = () => [
    ...KINDS.map(kind => ({ group: 'Write', ...kind, act: () => turn(kind.type, kind.more) })),
    ...TABLES.map(table => ({ group: 'Tables', ...table, act: () => put(table.make()).enter() })),
    ...choosePicture ? [{ group: 'Add', name: 'Picture', about: 'From this computer', icon: 'photo', words: 'picture photo image', act: () => fetchPicture(choosePicture) }] : [],
    ...drawing ? [{ group: 'Add', name: 'Drawing', about: 'Sketch with the mouse or a pen', icon: 'pen', words: 'drawing sketch draw pen', act: () => fetchPicture(() => drawing('')) }] : [],
    { group: 'Add', name: 'Link to a note', icon: 'link', keys: '[[', words: 'link note connect', act: () => { const range = where(); apply(edits.insert(blocks, range.from, [m.words('[[')])); const { b, at: spot } = recall().to; askFor('note', b, spot); } },
    { group: 'Add', name: 'Maths', about: 'Fractions, roots and more', icon: 'sum', keys: '$$', words: 'maths math equation formula', act: () => put(m.block('maths', { tex: '' })).enter() },
    { group: 'Add', name: 'Line', about: 'To split the page', icon: 'rule', keys: '---', words: 'line divider separator', act: () => put(m.block('line')) },
  ];

  function turn(kind, more) {
    const range = where(), out = edits.turn(blocks, range, kind, more);
    apply({ blocks: out, caret: range.from }, '', range.to);
  }
  function tick(id) {
    const b = at(id), part = blocks[b], done = !part.done, range = document.activeElement === sheet ? chosen() : undefined;
    remember();
    swap(b, m.change(part, { done }));
    draw();
    if (done) bump(viewOf(b).element.querySelector('.check i'));
    if (range) select(range.from, range.to);
    told();
  }

  function format(bit) {
    const range = where();
    if (range.collapsed) { const part = blocks[range.from.b], look = pending ?? (m.isText(part) ? looks(part, range.from.at) : PLAIN); if (document.activeElement !== sheet) select(range.from); return wear({ style: look.style ^ bit, href: '' }); }
    const ends = b => [b === range.from.b ? range.from.at : 0, b === range.to.b ? range.to.at : edits.sizeOf(blocks[b])], inside = blocks.map((part, b) => b).filter(b => b >= range.from.b && b <= range.to.b && m.isText(blocks[b]) && blocks[b].type !== 'code');
    const on = inside.some(b => { const [from, to] = ends(b); return m.plain(m.cut(blocks[b].inline, from, to)).trim() && !m.wears(blocks[b].inline, from, to, bit); });
    apply({ blocks: blocks.map((part, b) => inside.includes(b) ? m.change(part, { inline: m.dress(part.inline, ...ends(b), piece => ({ style: on ? piece.style | bit : piece.style & ~bit })) }) : part), caret: range.from }, '', range.to);
  }

  function webLink(anchor) {
    const range = where(), part = blocks[range.from.b], old = m.isText(part) && m.pieceAt(part.inline, range.collapsed ? range.from.at : range.from.at + 1), href = old?.href ?? '';
    const input = make('input', { value: href, placeholder: 'Paste or type a web address', spellcheck: false, 'aria-label': 'Web address' }), form = make('form', { class: 'pop ask-link', onsubmit: event => { event.preventDefault(); done(input.value.trim()); } }, icon('link'), input, make('button', { class: 'soft main' }, 'Link'), href && make('button', { class: 'soft', type: 'button', onclick: () => done('') }, 'Remove'));
    const near = anchor.getBoundingClientRect();
    document.body.append(form);
    Object.assign(form.style, { left: `${Math.max(10, Math.min(innerWidth - form.offsetWidth - 10, near.left))}px`, top: `${near.bottom + form.offsetHeight + 16 < innerHeight ? near.bottom + 8 : near.top - form.offsetHeight - 8}px` });
    move(form, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], smooth);
    input.focus();
    input.select();
    const outside = event => { if (!form.contains(event.target)) shut(); };
    const shut = () => { removeEventListener('pointerdown', outside, true); form.remove(); };
    input.addEventListener('keydown', event => { event.stopPropagation(); if (event.key === 'Escape') { shut(); select(range.from, range.to); } });
    addEventListener('pointerdown', outside, true);
    function done(typed_) {
      shut();
      const url = !typed_ ? '' : /^(?:https?:\/\/|mailto:)/i.test(typed_) ? typed_ : /^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/i.test(typed_) ? `mailto:${typed_}` : `https://${typed_}`, safe = url.replace(/[\s()<>\\]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      let { from, to } = range;
      if (range.collapsed && href) { let start = 0; for (const piece of part.inline) { if (piece === old) break; start += piece.kind ? 1 : piece.text.length; } from = { b: from.b, at: start }; to = { b: from.b, at: start + old.text.length }; }
      if (from.b === to.b && from.at === to.at) return safe ? apply(edits.insert(blocks, from, [m.words(typed_, 0, safe)])) : select(from);
      apply({ blocks: blocks.map((one, b) => b < from.b || b > to.b || !m.isText(one) || one.type === 'code' ? one : m.change(one, { inline: m.dress(one.inline, b === from.b ? from.at : 0, b === to.b ? to.at : Infinity, () => ({ href: safe })) })), caret: from }, '', to);
    }
  }

  function leave(id, way) {
    const b = at(id);
    if (b < 0) return false;
    if (way < 0) { if (!b) return false; const over = blocks[b - 1]; if (m.isText(over)) select({ b: b - 1, at: edits.sizeOf(over) }); else views.get(over.id).enter?.(); return true; }
    if (!blocks[b + 1] || !m.isText(blocks[b + 1])) { remember(); blocks = [...blocks.slice(0, b + 1), m.block(), ...blocks.slice(b + 1)]; draw(); told(); }
    select({ b: b + 1, at: 0 });
    return true;
  }

  function wipe(event, range) {
    if (!range.collapsed) return apply(edits.erase(blocks, range.from, range.to));
    const { b, at: spot } = range.from, back = event.inputType.includes('Backward'), part = blocks[b], size = edits.sizeOf(part);
    if (!m.isText(part)) return apply(edits.erase(blocks, { b, at: 0 }, { b, at: 1 }));
    if (back ? !spot : spot === size) return apply((back ? edits.back : edits.forward)(blocks, range.from));
    const [target] = event.getTargetRanges?.() ?? [], from = target && spotOf(target.startContainer, target.startOffset), to = target && spotOf(target.endContainer, target.endOffset);
    let start = from?.b === b ? from.at : spot, end = to?.b === b ? to.at : spot;
    if (start >= end || start > spot || end < spot) {
      const flat = m.flat(part.inline), left = flat.slice(0, spot), right = flat.slice(spot);
      const count = /Word/.test(event.inputType) ? (back ? /\S*\s*$/.exec(left) : /^\s*\S*/.exec(right))[0].length : /Line/.test(event.inputType) ? back ? left.length - left.lastIndexOf('\n') - 1 : right.length : [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(back ? left : right)].at(back ? -1 : 0)?.segment.length ?? 1;
      [start, end] = back ? [spot - Math.max(1, count), spot] : [spot, spot + Math.max(1, count)];
    }
    apply(edits.erase(blocks, { b, at: Math.max(0, start) }, { b, at: end }), 'wipe');
    if (asking) ask();
  }

  function enter(range) {
    const got = range.collapsed ? { blocks, caret: range.from } : edits.erase(blocks, range.from, range.to), part = got.blocks[got.caret.b], text = m.isText(part) ? m.plain(part.inline) : '';
    if (part.type === 'p' && got.caret.at === text.length) {
      const code = /^```(\w*)$/.exec(text);
      if (code) return apply({ blocks: got.blocks.map((old, n) => n === got.caret.b ? m.change(part, { type: 'code', lang: code[1], inline: [] }) : old), caret: { b: got.caret.b, at: 0 } });
      if (/^(?:---|\*\*\*|___)$/.test(text)) { const line = m.block('line'), next = m.block(); return apply({ blocks: [...got.blocks.slice(0, got.caret.b), line, next, ...got.blocks.slice(got.caret.b + 1)], caret: { b: got.caret.b + 1, at: 0 } }); }
      if (text === '$$') { apply({ blocks: got.blocks.map((old, n) => n === got.caret.b ? m.change(part, { inline: [] }) : old), caret: { b: got.caret.b, at: 0 } }); return put(m.block('maths', { tex: '' })).enter(); }
    }
    apply(edits.split(got.blocks, got.caret));
  }

  sheet.addEventListener('beforeinput', event => {
    if (event.target.closest?.('.cell, .code-bar, .caption, textarea, input')) return;
    const kind = event.inputType;
    if (kind === 'insertCompositionText' || kind === 'insertFromComposition' || kind === 'deleteCompositionText' || event.isComposing) { busy = true; return; }
    const range = chosen();
    if (!range) return;
    if (kind === 'insertReplacementText') {
      const [target] = event.getTargetRanges(), text = event.dataTransfer?.getData('text/plain') || event.data, from = target && spotOf(target.startContainer, target.startOffset), to = target && spotOf(target.endContainer, target.endOffset);
      event.preventDefault();
      if (!text || !from || !to || from.b !== to.b) return;
      const look = looks(blocks[from.b], from.at + 1), next = edits.erase(blocks, from, to), end = range.to.b === from.b ? Math.max(from.at, range.to.at + text.length - (to.at - from.at)) : range.to.at;
      const got = edits.insert(next.blocks, from, [m.words(text, look.style, look.href)]);
      return apply({ blocks: got.blocks, caret: { b: range.to.b, at: end } });
    }
    if (kind === 'insertText') {
      const text = event.data ?? '';
      if (range.collapsed && text && easy(blocks[range.from.b], range.from.at)) { remember('type'); touched = blocks[range.from.b].id; return; }
      event.preventDefault();
      if (text) type(text, range);
      return;
    }
    event.preventDefault();
    if (kind === 'insertParagraph' || kind === 'insertLineBreak') enter(range);
    else if (kind.startsWith('delete') && kind !== 'deleteByCut' && kind !== 'deleteByDrag') wipe(event, range);
    else if (kind === 'formatBold') format(BOLD);
    else if (kind === 'formatItalic') format(ITALIC);
    else if (kind === 'formatUnderline') format(UNDER);
    else if (kind === 'historyUndo') undo();
    else if (kind === 'historyRedo') redo();
  });
  sheet.addEventListener('input', event => {
    if (event.target.closest?.('.cell, .code-bar, .caption, textarea, input') || event.isComposing) return;
    busy = false;
    readBack(event.data);
  });
  sheet.addEventListener('compositionstart', () => { remember('type'); const range = chosen(); touched = range && blocks[range.from.b].id; });
  sheet.addEventListener('compositionend', event => { if (event.target.closest?.('.cell')) return; busy = false; setTimeout(() => !busy && readBack(event.data)); });

  sheet.addEventListener('keydown', event => {
    if (event.target.closest?.('.cell')) { const letter = event.key.toLowerCase(); if (command(event) && (letter === 'z' || letter === 'y')) { event.preventDefault(); event.stopPropagation(); event.shiftKey || letter === 'y' ? redo() : undo(); } return; }
    if (event.isComposing || event.keyCode === 229) { const range = chosen(); if (range && !range.collapsed && !busy) apply(edits.erase(blocks, range.from, range.to)); return; }
    if (menuOpen()?.key(event)) return;
    const letter = event.key.toLowerCase(), range = chosen();
    if (!range) return;
    const stop = act => { event.preventDefault(); event.stopPropagation(); act?.(); };
    if (command(event) && !event.altKey) {
      if (letter === 'z') return stop(event.shiftKey ? redo : undo);
      if (letter === 'y' && !mac) return stop(redo);
      if (letter === 'b' && !event.shiftKey) return stop(() => format(BOLD));
      if (letter === 'i' && !event.shiftKey) return stop(() => format(ITALIC));
      if (letter === 'u' && !event.shiftKey) return stop(() => format(UNDER));
      if (letter === 'x' && event.shiftKey) return stop(() => format(STRIKE));
      if (letter === 'h' && event.shiftKey) return stop(() => format(MARK));
      if (letter === 'e' && !event.shiftKey) return stop(() => format(CODE));
      if (event.key === 'Enter') return stop(() => { const part = blocks[range.from.b]; if (part.type === 'check') tick(part.id); else if (part.type === 'code') leave(part.id, 1); else turn('check'); });
      if (letter === 'a') return stop(() => { const b = blocks.length - 1; select({ b: 0, at: 0 }, { b, at: edits.sizeOf(blocks[b]) }); });
    }
    if (event.altKey && !event.metaKey && !event.ctrlKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) return stop(() => step(range, event.key === 'ArrowUp' ? -1 : 1));
    if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) return stop(() => {
      const parts = blocks.slice(range.from.b, range.to.b + 1);
      if (parts.some(m.isList)) return apply({ blocks: edits.indent(blocks, range, event.shiftKey ? -1 : 1), caret: range.from }, '', range.to);
      if (!event.shiftKey) type(parts[0].type === 'code' ? '  ' : '    ', range);
    });
    if (event.key === 'Backspace' && range.collapsed && !range.from.b && !range.from.at && m.isText(blocks[0])) return stop(() => apply(edits.back(blocks, range.from)));
    if (event.key === 'Escape') return stop(() => { sheet.blur(); getSelection().removeAllRanges(); });
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const before = JSON.stringify(spotOf(getSelection().focusNode, getSelection().focusOffset)), way = event.key === 'ArrowLeft' ? 'left' : 'right';
      if (range.collapsed || event.shiftKey) setTimeout(() => { const now = getSelection(); if (chosen() && JSON.stringify(spotOf(now.focusNode, now.focusOffset)) === before) now.modify(event.shiftKey ? 'extend' : 'move', way, 'character'); });
    }
    if (range.collapsed && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      const way = event.key === 'ArrowDown' ? 1 : -1, next = blocks[range.from.b + way], view = next && views.get(next.id);
      if (view?.kind === 'table' && edgeLine(range.from, way)) return stop(() => view.enter());
    }
  });
  function edgeLine({ b }, way) {
    const box = caretBox(), full = viewOf(b).element.getBoundingClientRect();
    return !box || (way > 0 ? full.bottom - box.bottom < 14 : box.top - full.top < 14);
  }
  function step(range, way) {
    const got = edits.shift(blocks, range, way);
    if (!got.by) return;
    remember();
    glide(sheet, () => { blocks = got.blocks; draw(); });
    select({ b: range.from.b + got.by, at: range.from.at }, { b: range.to.b + got.by, at: range.to.at });
    told();
  }

  const piece = range => blocks.slice(range.from.b, range.to.b + 1).map((part, n, all) => {
    if (!m.isText(part)) return part;
    const from = n ? 0 : range.from.at, to = n === all.length - 1 ? range.to.at : Infinity, inline = m.cut(part.inline, from, to);
    return from || to < edits.sizeOf(part) ? all.length === 1 && part.type !== 'code' ? m.block('p', { inline }) : m.change(part, { inline }) : part;
  });
  function copy(event, cut) {
    if (event.target.closest?.('.cell, input, textarea')) return;
    const range = chosen();
    if (!range || range.collapsed) return;
    event.preventDefault();
    const some = piece(range).filter((part, n, all) => !(n === all.length - 1 && n && m.isText(part) && !part.inline.length));
    event.clipboardData.setData('text/plain', toPlain(some));
    event.clipboardData.setData('text/html', `${toHtml(some)}<!--upfront:${btoa(String.fromCharCode(...new TextEncoder().encode(m.writeOut(some))))}-->`);
    if (cut) apply(edits.erase(blocks, range.from, range.to));
  }
  sheet.addEventListener('copy', event => copy(event));
  sheet.addEventListener('cut', event => copy(event, true));
  sheet.addEventListener('dragstart', event => event.preventDefault());
  sheet.addEventListener('drop', event => { if (event.dataTransfer?.types.includes('text/plain')) event.preventDefault(); });
  sheet.addEventListener('paste', async event => {
    if (event.target.closest?.('.cell, input, textarea')) return;
    const range = chosen();
    if (!range) return;
    event.preventDefault();
    const data = event.clipboardData, html = data.getData('text/html'), text = data.getData('text/plain').replace(/\r\n?/g, '\n'), files = [...data.files].filter(file => file.type.startsWith('image/'));
    if (files.length && keepPicture && !text.trim()) { for (const file of files) await addPicture(file); return; }
    const own = /<!--upfront:([\w+/=]+)-->/.exec(html), first = blocks[range.from.b];
    if (m.isText(first) && m.webIn(text.trim()) === text.trim() && text.trim() && first.type !== 'code') {
      const url = text.trim().replace(/[()]/g, c => c === '(' ? '%28' : '%29');
      if (!range.collapsed && range.from.b === range.to.b) return apply({ blocks: blocks.map((part, b) => b === range.from.b ? m.change(part, { inline: m.dress(part.inline, range.from.at, range.to.at, () => ({ href: url })) }) : part), caret: range.to });
      return apply(edits.insert(range.collapsed ? blocks : edits.erase(blocks, range.from, range.to).blocks, range.from, [m.words(text.trim(), 0, text.trim())]));
    }
    let fresh = own ? m.read(new TextDecoder().decode(Uint8Array.from(atob(own[1]), c => c.charCodeAt(0)))) : html && first.type !== 'code' ? fromHtml(html) : m.read(text.replace(/\n+$/, ''));
    if (!own && html && !fresh.some(part => !['p'].includes(part.type) || part.inline.some(one => one.kind || one.style || one.href))) fresh = m.read(text.replace(/\n+$/, ''));
    if (keepPicture) for (const part of fresh) if (part.type === 'picture' && /^data:image\//.test(part.src)) part.src = await keepPicture(part.src).catch(() => '');
    fresh = fresh.filter(part => part.type !== 'picture' || part.src);
    if (first.type === 'code') fresh = [m.block('code', { inline: [m.words(text)] })];
    const got = range.collapsed ? { blocks, caret: range.from } : edits.erase(blocks, range.from, range.to);
    apply(edits.insertBlocks(got.blocks, got.caret, fresh.length ? fresh : [m.block('p', { inline: [m.words(text)] })]));
  });
  async function addPicture(file) {
    const path = await keepPicture(file).catch(error => toast(error.message));
    if (path) put(m.block('picture', { src: path, alt: '', width: 0 }));
  }

  sheet.addEventListener('click', event => {
    const link = event.target.closest?.('a[data-href]'), atom = atomAt(event.target), tag = event.target.closest?.('.tagged');
    if (tag && getSelection().isCollapsed) return openTag?.(tag.textContent);
    if (atom?.kind === 'note') return openNote?.(atom.to, atom.part);
    if (atom?.kind === 'maths') return changeSum(event.target.closest('.atom'), atom);
    if (link && getSelection().isCollapsed) menu({ at: link, items: [{ name: 'Open in the browser', about: link.dataset.href.slice(0, 60), icon: 'grow', act: () => openWeb?.(link.dataset.href) }, { name: 'Change the link', icon: 'pen', act: () => webLink(link) }, { name: 'Remove the link', icon: 'close', act: () => unlink(link) }], choose: item => item.act() });
  });
  function unlink(link) {
    const from = spotOf(link, 0), size = readDom(link).reduce((sum, one) => sum + (one.kind ? 1 : one.text.length), 0);
    apply({ blocks: blocks.map((part, b) => b === from.b ? m.change(part, { inline: m.dress(part.inline, from.at, from.at + size, () => ({ href: '' })) }) : part), caret: { b: from.b, at: from.at + size } });
  }
  function changeSum(element, atom) {
    const spot = spotOf(element, 0), id = blocks[spot.b].id;
    let tex = atom.tex;
    const near = element.getBoundingClientRect(), pad = mathsPad({ tex, change: next => { tex = next; }, done: () => shut(true) }), pop = make('div', { class: 'pop sum-pop' }, pad.root);
    document.body.append(pop);
    Object.assign(pop.style, { left: `${Math.max(10, Math.min(innerWidth - pop.offsetWidth - 10, near.left))}px`, top: `${near.bottom + pop.offsetHeight + 16 < innerHeight ? near.bottom + 8 : Math.max(10, near.top - pop.offsetHeight - 8)}px` });
    move(pop, [{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'none' }], smooth);
    pad.focus();
    const outside = event => { if (!pop.contains(event.target)) shut(); };
    addEventListener('pointerdown', outside, true);
    function shut(back) {
      removeEventListener('pointerdown', outside, true);
      pop.remove();
      const b = at(id);
      if (b < 0 || tex === atom.tex) return back && select({ b, at: spot.at + 1 });
      apply({ blocks: blocks.map((part, n) => n === b ? m.change(part, { inline: m.sew(m.cut(part.inline, 0, spot.at), tex ? m.maths(tex) : [], m.cut(part.inline, spot.at + 1)) }) : part), caret: { b, at: spot.at + (tex ? 1 : 0) } });
    }
  }
  area.addEventListener('pointerdown', event => {
    if (event.target !== area && event.target !== sheet || event.button) return;
    const last = viewOf(blocks.length - 1).element.getBoundingClientRect();
    if (event.clientY <= last.bottom) return;
    event.preventDefault();
    const b = blocks.length - 1;
    if (!m.isText(blocks[b])) { blocks = [...blocks, m.block()]; draw(); return select({ b: b + 1, at: 0 }); }
    select({ b, at: edits.sizeOf(blocks[b]) });
  });

  let under;
  const near = event => { const box = sheet.getBoundingClientRect(), found = document.elementsFromPoint(Math.min(box.right - 8, Math.max(box.left + 44, event.clientX)), event.clientY).map(element => element.closest?.('.part')).find(element => element && sheet.contains(element)); if (!found || found === under) return; under = found; const top = found.offsetTop + (found.classList.contains('solid') ? 2 : Math.max(0, (parseFloat(getComputedStyle(found.querySelector('.text') ?? found).lineHeight) || 26) / 2 - 13 + (parseFloat(getComputedStyle(found).paddingTop) || 0))); grip.style.transform = `translateY(${top}px)`; };
  area.addEventListener('pointermove', event => event.pointerType !== 'touch' && !grip.dataset.held && near(event));
  grip.addEventListener('pointerdown', event => {
    if (event.button || !under) return;
    event.preventDefault();
    const id = under.dataset.id, start = event.clientY;
    let to, moved = false;
    grip.setPointerCapture(event.pointerId);
    const onMove = event_ => {
      if (!moved && Math.abs(event_.clientY - start) < 5) return;
      if (!moved) { moved = true; grip.dataset.held = 'yes'; views.get(id).element.classList.add('lifting'); }
      const list = [...sheet.children], n = list.findIndex(element => { const box = element.getBoundingClientRect(); return event_.clientY < box.top + box.height / 2; });
      to = n < 0 ? list.length : n;
      const edge = n < 0 ? list.at(-1).offsetTop + list.at(-1).offsetHeight : list[n].offsetTop;
      mark.hidden = false;
      mark.style.transform = `translateY(${edge}px)`;
      grip.style.transform = `translateY(${event_.clientY - area.getBoundingClientRect().top - 13}px)`;
      const roll = sheet.closest('#view, .side-note'), box = roll?.getBoundingClientRect();
      if (roll) roll.scrollTop += event_.clientY < box.top + 50 ? -8 : event_.clientY > box.bottom - 40 ? 8 : 0;
    };
    const onUp = () => {
      grip.removeEventListener('pointermove', onMove);
      grip.removeEventListener('pointerup', onUp);
      grip.removeEventListener('pointercancel', onUp);
      mark.hidden = true;
      delete grip.dataset.held;
      views.get(id)?.element.classList.remove('lifting');
      under = undefined;
      if (!moved) return lineMenu(id);
      const next = edits.place(blocks, at(id), to);
      if (next === blocks) return;
      remember();
      glide(sheet, () => { blocks = m.isText(next.at(-1)) ? next : [...next, m.block()]; draw(); });
      told();
    };
    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', onUp);
    grip.addEventListener('pointercancel', onUp);
  });
  function lineMenu(id) {
    const b = at(id), part = blocks[b], range = { from: { b, at: 0 }, to: { b, at: edits.sizeOf(part) } }, line = (spot, more = {}) => { remember(); const fresh = m.block('p', more); blocks = [...blocks.slice(0, spot), fresh, ...blocks.slice(spot)]; draw(); select({ b: spot, at: 0 }); told(); };
    menu({ at: grip, items: [
      { name: 'Line above', icon: 'up', act: () => line(b) }, { name: 'Line below', icon: 'down', act: () => line(b + 1) },
      ...m.isText(part) ? KINDS.filter(kind => kind.type !== part.type || kind.more && kind.more.level !== part.level).map(kind => ({ group: 'Change into', name: kind.name, icon: kind.icon, sign: kind.sign, act: () => { apply({ blocks: edits.turn(blocks, { from: range.from, to: { b, at: Math.max(1, range.to.at) } }, kind.type, kind.more), caret: range.to }); } })) : [],
      { group: 'This line', name: 'Make a copy', icon: 'copy', act: () => { remember(); glide(sheet, () => { blocks = [...blocks.slice(0, b + 1), { ...m.change(part, {}), id: m.newId() }, ...blocks.slice(b + 1)]; draw(); }); told(); } },
      { group: 'This line', name: 'Delete', icon: 'bin', act: () => { remember(); glide(sheet, () => { blocks = blocks.filter(one => one.id !== id); if (!blocks.length || !m.isText(blocks.at(-1))) blocks = [...blocks, m.block()]; draw(); }); told(); } },
    ], choose: item => item.act() });
  }

  const styleName = make('span', {}, 'Text'), styles = make('button', { class: 'kind', type: 'button', title: 'Kind of text', 'aria-label': 'Kind of text', onclick: () => menu({ at: styles, items: KINDS.map(kind => ({ ...kind, on: isKind(kind), act: () => turn(kind.type, kind.more) })), choose: item => item.act() }) }, styleName, icon('down'));
  const button = (inside, name, short, act, value) => { const made = make('button', { class: 'format', type: 'button', title: short ? `${name} (${short})` : name, 'aria-label': name, onclick: act }, inside); if (value !== undefined) made.dataset.bit = String(value); return made; };
  const marks = FORMATS.map(([letter, bit, name, key, shift]) => button(make('b', { class: `look-${letter}` }, letter), name, keys(key, shift), () => format(bit), bit));
  marks.push(button(icon('marker'), 'Highlight', keys('H', true), () => format(MARK), MARK));
  const lists = ['bullet', 'number', 'check'].map(kind => { const { name, icon: sign, keys: short } = KINDS.find(one => one.type === kind), made = button(icon(sign), name, `type ${short}`, () => turn(kind)); made.dataset.kind = kind; return made; });
  const link = button(icon('link'), 'Web link', '', () => webLink(link)), add = make('button', { class: 'soft add-more', type: 'button', title: 'Add a table, picture and more', onclick: () => menu({ at: add, wide: true, items: adds().filter(item => item.group !== 'Write'), choose: item => { if (document.activeElement !== sheet) { const range = recall(); select(range.from, range.to); } item.act(); } }) }, icon('plus'), 'Add');
  const bar = make('div', { class: 'format-bar', role: 'toolbar', 'aria-label': 'Look of the words' }, styles, make('div', {}, marks), make('div', {}, lists, link), add);
  bar.addEventListener('pointerdown', event => event.preventDefault());
  const isKind = kind => { const part = blocks[where().from.b]; return part.type === kind.type && (!kind.more || kind.more.level === Math.min(3, part.level)); };

  function state() {
    const range = where(), part = blocks[range.from.b], style = pending ? pending.style : !m.isText(part) ? 0 : range.collapsed ? looks(part, range.from.at).style : range.from.b === range.to.b ? [BOLD, ITALIC, UNDER, STRIKE, MARK].reduce((sum, bit) => sum | (m.wears(part.inline, range.from.at, range.to.at, bit) ? bit : 0), 0) : 0;
    for (const one of marks) one.setAttribute('aria-pressed', String(!!(style & Number(one.dataset.bit))));
    for (const one of lists) one.setAttribute('aria-pressed', String(part.type === one.dataset.kind));
    write(styleName, KINDS.find(isKind)?.name ?? { table: 'Table', picture: 'Picture', maths: 'Maths', line: 'Line' }[part.type] ?? 'Text');
  }
  const onSelect = () => {
    if (!sheet.isConnected) return;
    const range = chosen();
    if (range) {
      held = byId(range);
      if (pending && JSON.stringify(held) !== pendingAt) pending = undefined;
      if (asking && !busy) ask();
      for (const [n, part] of blocks.entries()) if (!m.isText(part)) views.get(part.id)?.element.classList.toggle('picked', !range.collapsed && n >= range.from.b && (n < range.to.b || n === range.to.b && range.to.at > 0));
    } else for (const element of sheet.querySelectorAll('.picked')) element.classList.remove('picked');
    if (range || document.activeElement === sheet) state();
  };
  document.addEventListener('selectionchange', onSelect);

  draw();
  state();
  return {
    bar, area, sheet,
    load(text, still) {
      if (still && text === m.writeOut(blocks)) return;
      blocks = m.read(text);
      if (!m.isText(blocks.at(-1))) blocks = [...blocks, m.block()];
      past = [];
      future = [];
      held = pending = asking = undefined;
      lastKind = '';
      draw();
      state();
    },
    text: () => m.writeOut(blocks),
    blocks: () => blocks,
    refresh() { for (const view of views.values()) if (view.host && view.part.inline?.some?.(one => one.kind === 'note')) { const range = document.activeElement === sheet ? chosen() : undefined; view.draw(view.part); if (range) select(range.from, range.to); } },
    focus(end) { const b = end ? blocks.length - 1 : 0; select({ b, at: end ? edits.sizeOf(blocks[b]) : 0 }); },
    put, addPicture,
    insert: text => apply(edits.insertBlocks(blocks, where().from, m.read(text))),
    reach(text) { const b = blocks.findIndex(part => m.isText(part) && m.plain(part.inline).trim().toLowerCase() === text.trim().toLowerCase()), found = b >= 0 && viewOf(b).element; if (!found) return; found.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); found.classList.add('found'); wait(1800).then(() => found.classList.remove('found')); },
    away: () => document.removeEventListener('selectionchange', onSelect),
  };
}
