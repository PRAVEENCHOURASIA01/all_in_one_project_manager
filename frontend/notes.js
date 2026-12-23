import * as planner from './planner.js';
import * as backend from './backend.js';
import { editor } from './editor.js';
import { web, lineWith, rename } from './links.js';
import { readInline, plain } from './marks.js';
import { nameOf, linkName, dayTitle, short } from './names.js';
import { make, icon, round, fill, write } from './page.js';
import { glide, move, lively, smooth } from './motion.js';

const KINDS = [['#d2473d', 'pdf'], ['#3a66c8', 'doc docx odt pages txt md rtf'], ['#23885a', 'xls xlsx csv ods numbers'], ['#cd6a1a', 'ppt pptx key odp'], ['#2f82d6', 'png jpg jpeg gif webp heic svg avif bmp tiff'], ['#7c50cc', 'mp4 mov mkv webm avi'], ['#c43f85', 'mp3 wav m4a flac aac ogg'], ['#8f6f1c', 'zip rar 7z gz tar dmg']];
export const ending = name => /\.([a-z0-9]{1,6})$/i.exec(name)?.[1].toLowerCase() ?? '';
export function paperOf(file) {
  const kind = ending(file.name), colour = KINDS.find(([, names]) => names.split(' ').includes(kind))?.[0];
  return make('i', { class: `paper${file.folder ? ' folder' : ''}`, style: colour && !file.folder ? `--kind:${colour}` : undefined }, file.folder ? '' : kind.slice(0, 4).toUpperCase());
}
export const placeOf = file => file.path.split(/[\\/]/).slice(-3, -1).join(' › ');

export function chipRow(row, before) {
  const latest = new Map();
  return list => fill(row, list, act => `${act.key}${act.colour ? ' spot' : ''}`, act => make('button', { type: 'button', class: `act act-${act.key}`, onclick: event => { before(); latest.get(act.key)(event.currentTarget); } }, act.colour ? make('i', { class: 'spot' }) : icon(act.icon), make('span')), (button, act) => {
    latest.set(act.key, act.act);
    write(button.querySelector('span'), act.name);
    button.title = act.title ?? act.name;
    button.setAttribute('aria-label', act.title ?? act.name);
    button.classList.toggle('on', !!act.on);
    if (act.colour) button.style.setProperty('--book', act.colour);
  });
}

export function noteView({ id, toast, openNote, openTag, removed, redraw, side, acts = () => [], more, starts, drawing }) {
  const problem = error => toast(error.message);
  const title = make('input', { class: 'title', placeholder: 'Title', 'aria-label': 'Title', spellcheck: false });
  const words = editor({
    changed: () => later(), toast, openNote, openTag, drawing,
    openWeb: address => backend.openWeb(address).catch(problem),
    notes: () => planner.allNotes().filter(note => note.id !== shown).map(note => ({ name: nameOf(note), about: planner.book(note.book)?.name, to: note.day })),
    has: name => !!planner.named(name),
    source: backend.picture,
    keepPicture: async file => typeof file === 'string' ? backend.keepPicture('', file) : backend.keepPicture(file.name ?? '', await readFile(file)),
    choosePicture: backend.choosePicture,
  });
  const chips = make('div', { class: 'note-acts' }), drawChips = chipRow(chips, () => save()), begin = make('div', { class: 'starts', hidden: true });
  const linked = make('section', { class: 'linked', hidden: true }, make('h2', {}, 'Linked from'), make('div'));
  const files = make('div', { class: 'files' });
  const drop = make('div', { class: 'drop' }, icon('link'), make('p', {}, 'Drop files here to link them. They stay where they are on your computer.'),
    make('button', { class: 'soft', type: 'button', onclick: () => backend.chooseFiles().then(link).catch(problem) }, 'Choose files'));
  const bin = round('bin', 'Delete this note', () => { save(); removed(shown); });
  const dots = more && round('more', 'Print, save, older versions and more', () => { save(); more(dots, planner.note(shown), { save, words }); });
  const root = make('div', { class: `note-page${side ? ' aside-note' : ''}` }, make('header', { class: 'top' }, title, dots, !side && bin), chips, words.bar, words.area, begin, linked, files, !side && drop);
  let shown = '', timer, kept = '', known = '', names = '', lost = new Set();

  function save() {
    clearTimeout(timer);
    timer = undefined;
    const note = planner.note(shown);
    if (!note) return;
    const text = words.text(), name = title.readOnly ? note.title : title.value;
    if (note.title === name && note.text === text) return;
    kept = text;
    planner.editNote(shown, { title: name, text });
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(save, 150); };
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
  words.sheet.addEventListener('blur', settle);
  addEventListener('pagehide', settle);
  title.addEventListener('keydown', event => { if (event.isComposing) return; if (event.key === 'Enter' || event.key === 'ArrowDown') { event.preventDefault(); words.focus(); } });

  async function lookFor() {
    const note = planner.note(shown);
    if (!note?.files.length) return;
    const missing = new Set(await backend.missingFiles(note.files.map(file => file.path)));
    if ([...missing].join() === [...lost].join()) return;
    lost = missing;
    if (root.isConnected) redraw();
  }
  addEventListener('focus', () => root.isConnected && lookFor());

  function update() {
    const note = planner.note(id());
    if (shown !== note.id) {
      if (shown) settle();
      shown = note.id;
      lost = new Set();
      title.value = note.day ? dayTitle(note.day) : note.title;
      title.readOnly = !!note.day;
      words.load(note.text);
      kept = note.text;
      known = linkName(nameOf(note));
      if (!side) queueMicrotask(() => { if (planner.emptyNote(note)) note.day ? words.focus() : title.focus({ preventScroll: true }); });
      lookFor();
    } else if (note.text !== kept && !timer) { kept = note.text; words.load(note.text, true); }
    if (document.activeElement !== title && !note.day && title.value !== note.title && !timer) title.value = note.title;
    const all = planner.allNotes(), told = all.map(nameOf).join('\n');
    if (told !== names) { if (names) words.refresh(); names = told; }
    drawChips(acts(note, { save, words }));
    drawLinks(note, all);
    begin.hidden = !starts || !planner.emptyNote(note) || !!note.kind || side;
    if (!begin.hidden) starts(begin, note);
    fill(files, note.files, file => `f:${file.path}`, file => make('div', { class: 'file' },
      make('button', { type: 'button', onclick: event => event.currentTarget.parentElement.classList.contains('lost') ? find(file) : backend.openFile(file.path).catch(error => { problem(error); lookFor(); }) }, paperOf(file), make('span', {}, make('b', { title: file.path }, file.name), make('small'))),
      make('div', { class: 'tools' }, round('folder', 'Show in its folder', () => backend.revealFile(file.path).catch(problem)), round('close', 'Unlink (the file stays)', () => unlink(file)))), (card, file) => {
      card.classList.toggle('lost', lost.has(file.path));
      write(card.querySelector('small'), lost.has(file.path) ? 'Moved or deleted. Click to find it' : placeOf(file));
    });
  }

  function drawLinks(note, all) {
    const from = (web(all, nameOf).into.get(note.id) ?? []).map(planner.note);
    linked.hidden = !from.length;
    fill(linked.lastElementChild, from, other => `l:${other.id}`, other => make('button', { type: 'button', class: 'linked-note', onclick: () => openNote(nameOf(other), '', other.id) }, make('i', { class: 'sheet' }), make('b'), make('small')), (row, other) => {
      write(row.querySelector('b'), nameOf(other));
      write(row.querySelector('small'), short(plain(readInline(lineWith(other, [nameOf(note), note.day || nameOf(note)]).replace(/^\s*(?:#{1,6}|>|[-*+](?: \[[ xX]\])?|\d+[.)])\s+/, ''))), 120));
    });
  }

  function link(added) {
    if (!added?.length) return;
    const have = planner.note(shown).files, fresh = added.filter(file => !have.some(old => old.path === file.path));
    if (!fresh.length) return toast('Already linked to this note');
    save();
    planner.editNote(shown, { files: [...have, ...fresh] });
    for (const file of fresh) { const card = files.querySelector(`[data-key="${CSS.escape(`f:${file.path}`)}"]`); if (card) move(card, [{ opacity: 0, transform: 'scale(.8) translateY(16px)' }, { opacity: 1, transform: 'none' }], lively); }
  }
  function unlink(file) {
    const before = planner.note(shown).files, from = shown;
    glide(files, () => planner.editNote(from, { files: before.filter(old => old.path !== file.path) }));
    toast(`Unlinked “${short(file.name, 24)}”. The file is still on your computer.`, 'Undo', () => planner.note(from) && planner.editNote(from, { files: before }));
  }
  async function find(file) {
    const [found] = await backend.findFile(file.name).catch(error => (problem(error), []));
    if (!found) return;
    lost.delete(file.path);
    planner.editNote(shown, { files: planner.note(shown).files.map(old => old.path === file.path ? found : old) });
    lookFor();
  }
  return { root, update, link, save, words, title };
}

const readFile = file => new Promise((done, failed) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result);
  reader.onerror = () => failed(new Error('This picture could not be read.'));
  reader.readAsDataURL(file);
});

export function besideView({ day, keep, openNote, openTag, openBig, toast, removed, redraw, acts, more, choose, drawing }) {
  const shown = () => (planner.note(planner.settings.beside) ?? planner.dayPage(day())).id;
  const view = noteView({ id: shown, side: true, toast, removed, redraw, acts, more, openNote, openTag, drawing });
  const name = make('button', { class: 'beside-name', type: 'button', title: 'Show another note here', onclick: () => choose(name, note => { view.save(); keep({ beside: note ?? '' }); update(); turn(); }) }, make('span'), icon('down'));
  const root = make('div', { class: 'side-note', hidden: true }, make('header', {}, name, round('grow', 'Open it big', () => { view.save(); openBig(shown()); })), view.root);
  const turn = () => { root.scrollTop = 0; move(view.root, [{ opacity: 0, transform: 'translateX(22px)' }, { opacity: 1, transform: 'none' }], smooth); };
  function update() {
    const note = planner.note(shown());
    write(name.firstElementChild, planner.note(planner.settings.beside) ? nameOf(note) : 'Page of the day');
    view.update();
  }
  return { root, update, view, turn, shown };
}
