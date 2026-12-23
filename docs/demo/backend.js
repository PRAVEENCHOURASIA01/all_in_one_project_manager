import { today, addDays } from './dates.js';

const now = today(), on_ = count => addDays(now, count);
const task = (id, text, count, time = '', done = '') => ({ id, text, day: on_(count), time, done, order: Number(id.slice(1)) });
const file = (folder, name) => ({ path: `/Asha/${folder}/${name}`, name });

const long = (length, item, ...steps) => ({ ...item, length, steps: steps.map((text, n) => ({ id: `${item.id}-${n}`, text: text.replace(/^x /, ''), done: text.startsWith('x ') })) });
const items = [
  task('t1', 'Return the library book', -1),
  long(90, task('t2', 'Finish the physics report', 0, '16:00'), 'x Write the method', 'Draw the graph', 'Check the results'),
  task('t3', 'Call the dentist', 0),
  task('t4', 'Buy milk and bread', 0),
  long(45, task('t5', 'Morning run', 0, '07:00', now)),
  long(60, task('t6', 'Lunch with Meera', 1, '13:00')),
  task('t7', 'Pay the phone bill', 1),
  task('t8', 'Hand in the lab work', 2, '17:00'),
  long(150, task('t9', 'Movie night', 4, '20:00')),
  task('t10', 'Clean the desk', 4),
  task('t11', 'Train to Jaipur', 9, '06:10'),
  task('t12', 'Send the invoice', -3, '', on_(-3)),
  task('t13', 'Maths test', -5, '10:00', on_(-5)),
];
const again = (id, text, count, repeat, time = '') => ({ ...task(id, text, count, time), repeat });
items.push(again('t14', 'Take vitamins', 0, 'day 1'), again('t15', 'Football with Kabir', (6 - new Date().getDay() + 7) % 7 || 7, 'week 1 6', '07:00'));
let stamp = 0;
const number = (count, name, unit, amount, about = '') => ({ id: `s${++stamp}`, name, unit, amount, about, day: on_(count), at: stamp });
const numbers = [
  [-9, 260, 'Food'], [-8, 90, 'Bus'], [-6, 540, 'Books'], [-5, 180, 'Food'], [-4, 90, 'Bus'], [-3, 320, 'Food'], [-2, 150, 'Movie'], [-1, 240, 'Food'], [-1, 45, 'Bus'], [0, 120, 'Food'],
].map(([count, amount, about]) => number(count, 'Spent', 'money', amount, about)).concat([[-8, 90], [-7, 150], [-6, 60], [-4, 180], [-3, 120], [-2, 210], [-1, 90], [0, 75]].map(([count, amount], i) => number(count, 'Studied', 'min', amount, i % 2 ? 'Physics' : 'Maths')));
for (const [i, count] of [-1, -1, -2, -3, -3, -3, -5, -6, -6, -8].entries()) items.push(task(`t${20 + i}`, ['Water the plants', 'Read ten pages', 'Tidy the shelf', 'Post the parcel', 'Call Meera'][i % 5], count, '', on_(count)));
const books = [{ id: 'b1', name: 'Physics', colour: '#4a78d6', order: 1 }, { id: 'b2', name: 'Travel', colour: '#d8663f', order: 2 }];
Object.assign(items[1], { book: 'b1', level: 3, tags: ['report'] });
Object.assign(items[7], { book: 'b1', tags: ['lab'] });
Object.assign(items[10], { book: 'b2' });
const notes = [
  { id: 'n1', title: 'Trip to Jaipur', text: 'Train leaves at 6:10 in the morning.\n\nTo pack:\n- Charger\n- Water bottle\n- Camera', files: [file('Downloads', 'Train tickets.pdf'), file('Documents/Travel', 'Hotel booking.pdf'), file('Pictures/Jaipur', 'City map.jpg')], updated: 3, book: 'b2' },
  { id: 'n2', title: 'Physics lab', book: 'b1', text: 'Bring the lab coat and a calculator.\nGroup: Meera, Kabir and me.\n\nThe theory is in [[Light and lenses]].', files: [file('Documents/College', 'Lab results.xlsx')], updated: 2 },
  { id: 'n4', title: 'Light and lenses', book: 'b1', text: '# Lenses\nConvex lens - brings light together\nConcave lens - spreads light apart\nFocal length - distance from the lens to the focus\nRefraction - light bending as it enters glass or water\n\n# The lens formula\n$$\n\\frac{1}{f} = \\frac{1}{v} - \\frac{1}{u}\n$$\n\n# For the exam\n- [x] Learn the four words above\n- [ ] Draw the ray diagrams\n- [ ] Do last year\'s questions #exam', files: [], updated: 1.5 },
  { id: 'n3', title: 'Birthday ideas', text: 'Dad likes old maps and strong tea.', files: [], updated: 1 },
];
const extra = [file('Downloads', 'Museum hours.pdf'), file('Pictures', 'Ticket photo.png'), file('Documents', 'Budget.xlsx')];

const heard = {}, yes = () => Promise.resolve();
const onlyThere = what => () => Promise.reject(new Error(`In the real app, this ${what}.`));
let folder = '';
const status = () => ({ folder, problem: '', list: [0, 1, 2].map(count => ({ path: `backup-${count}`, when: new Date(Date.now() - count * 864e5).toISOString(), items: items.length - count, notes: notes.length })) });

export const load = () => Promise.resolve({ items, notes, numbers, books, cards: [], settings: { theme: 'auto', name: 'Asha', tabs: ['n1'], backupFolder: '', welcomed: true, remind: 10, stay: false, hinted: true }, system: document.documentElement.dataset.system, message: '', autostart: false, shortcut: document.documentElement.dataset.system === 'darwin' ? 'Option+Shift+Space' : 'Ctrl+Shift+Space' });
const older = new Map([['n1', [{ when: Date.now() - 26 * 36e5, text: 'Train leaves at 6:10 in the morning.\n\nAsk Meera about the hotel near the lake.\n\nTo pack:\n- Charger\n- Camera' }]]]), last = new Map(notes.map(note => [note.id, note]));
const remember = (before, always) => { const list = older.get(before.id) ?? []; if (before.text.trim() && (always || !list.length || Date.now() - list[0].when > 3e5)) older.set(before.id, [{ when: before.updated > 9e11 ? before.updated : Date.now(), text: before.text }, ...list]); };
export const put = (kind, ...values) => { if (kind === 'notes') for (const value of values.flat()) { const before = last.get(value.id); if (before && before.text !== value.text) remember(before); last.set(value.id, value); } return yes(); };
export const keepVersion = id => { if (last.has(id)) remember(last.get(id), true); return yes(); };
export const remove = yes, setTheme = yes, setName = yes, setBackground = yes, setTabs = yes, setAutostart = yes, setReminders = yes, remindAgain = yes, setChoices = yes, goBack = yes, press = yes;
export const chooseFiles = () => Promise.resolve(extra.length ? [extra.shift()] : []);
export const findFile = () => Promise.resolve([]);
export const missingFiles = () => Promise.resolve([]);
export const openFile = onlyThere('opens the file');
export const revealFile = onlyThere('shows the file in its folder');
const pictures = new Map(), pick = document.createElement('input');
pick.type = 'file';
pick.accept = 'image/*';
export const openWeb = address => { open(address, '_blank', 'noopener'); return yes(); };
export const picture = path => pictures.get(path) ?? path;
export const keepPicture = (name, data) => {
  const ending = /^data:image\/(\w+)/.exec(data)?.[1].replace('jpeg', 'jpg') ?? 'png', base = name.replace(/\.\w+$/, '') || 'Picture';
  let path = `Pictures/${base}.${ending}`;
  for (let n = 2; pictures.has(path); n++) path = `Pictures/${base} ${n}.${ending}`;
  pictures.set(path, data);
  return Promise.resolve(path);
};
export const choosePicture = () => new Promise(done => {
  pick.value = '';
  pick.onchange = () => { const [file] = pick.files, reader = new FileReader(); reader.onload = () => keepPicture(file.name, reader.result).then(done); reader.readAsDataURL(file); };
  pick.oncancel = () => done('');
  pick.click();
});
export const takePicture = path => { const name = `Pictures/${path.split('/').pop()}`; pictures.set(name, `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="#cfe3f6"/><circle cx="250" cy="52" r="24" fill="#ffd166"/><path d="M0 200 92 92l60 66 54-44 114 86Z" fill="#5b8f6a"/></svg>')}`); return Promise.resolve(name); };
export const readDrawing = async path => { const text = picture(path).split(','); return /base64/.test(text[0]) ? decodeURIComponent(escape(atob(text[1]))) : decodeURIComponent(text[1] ?? ''); };
export const keepDrawing = (path, svg) => { const name = path || `Pictures/Drawing ${now}${pictures.size ? ` ${pictures.size + 1}` : ''}.svg`; pictures.set(name, `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`); return Promise.resolve(name); };
const insides = { 'Train tickets.pdf': [['Page 1', 'Coach B3, seats 21 and 22. The train leaves at 6:10 in the morning.'], ['Page 2', 'Carry a photo identity card. Meals are not part of this ticket.']], 'Lab results.xlsx': [['Pendulum', 'Pendulum length 50 cm, period 1.42 s. Length 75 cm, period 1.74 s. Length 100 cm, period 2.01 s.']] };
export const lookInside = typed => {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean), found = [];
  if (words.join('').length > 1) for (const note of notes) for (const linked of note.files) for (const [place, line] of insides[linked.name] ?? []) if (words.every(word => line.toLowerCase().includes(word))) found.push({ path: linked.path, name: linked.name, note: note.id, place, line, more: 0 });
  return Promise.resolve({ found, reading: 0, closed: [] });
};
export const versions = id => Promise.resolve((older.get(id) ?? []).map(({ when, text }) => ({ when, size: text.length })));
export const version = (id, when) => Promise.resolve(older.get(id).find(one => one.when === when).text);
const mark = n => String(n).repeat(32), example = {
  name: 'Example', skipped: 0, files: {},
  pages: [
    { path: `Chemistry ${mark(1)}.md`, changed: Date.now() - 864e5, text: `# Chemistry\n\nStart with [Acids and bases](Chemistry%20${mark(1)}/Acids%20and%20bases%20${mark(2)}.md), then look at [Marks](Chemistry%20${mark(1)}/Marks%20${mark(3)}.csv).\n\n- [x] Read chapter 4\n- [ ] Learn the first twenty elements` },
    { path: `Chemistry ${mark(1)}/Acids and bases ${mark(2)}.md`, changed: Date.now() - 1728e5, text: '# Acids and bases\n\nAcid - gives away hydrogen ions\nBase - takes in hydrogen ions\npH - how strong an acid or a base is\n\nThe scale goes from 0 to 14. Water is 7.' },
    { path: `Chemistry ${mark(1)}/Marks ${mark(3)}.csv`, changed: Date.now() - 1728e5, text: 'Test,Marks,Out of\nUnit 1,34,40\nUnit 2,37,40' },
  ],
  pictures: {},
};
export const bringIn = () => new Promise(done => setTimeout(done, 1100, structuredClone(example)));
export const saveAll = onlyThere('saves everything in one zip file');
export const saveNote = (id, kind, page) => {
  const note = last.get(id), link = document.createElement('a'), name = `${(note.title || 'Note').replace(/[^\p{L}\p{N} _-]/gu, '')}.${kind === 'page' ? 'html' : 'md'}`;
  link.href = URL.createObjectURL(new Blob([kind === 'page' ? page : `# ${note.title}\n\n${note.text}\n`], { type: kind === 'page' ? 'text/html' : 'text/markdown' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 9000);
  return Promise.resolve(name);
};
export const showSaved = onlyThere('shows the file in its folder');
export const print = () => { window.print(); return yes(); };
let place = '';
export const notesPlace = () => Promise.resolve({ folder: place || '/Asha/Library/Upfront/Notes', chosen: !!place, trouble: '' });
export const chooseNotesFolder = () => { place = '/Asha/Documents/My notes'; return notesPlace(); };
export const resetNotesFolder = () => { place = ''; return notesPlace(); };
export const openNotesFolder = onlyThere('opens the folder');
export const backups = () => Promise.resolve(status());
export const chooseBackupFolder = () => { folder = 'USB drive › Backups'; return backups(); };
export const stopBackupFolder = () => { folder = ''; return backups(); };
export const chooseBackup = onlyThere('lets you choose a backup file');
export const restore = onlyThere('brings that backup back');
export const on = (name, listener) => { heard[name] = listener; };

addEventListener('dragover', event => event.preventDefault());
addEventListener('drop', event => {
  event.preventDefault();
  const dropped = [...event.dataTransfer.files].map(({ name }) => ({ path: `/Asha/Downloads/${name}`, name }));
  if (dropped.length) heard.dropped?.(dropped);
});

Element.prototype.scrollIntoView = function () {
  const box = this.getBoundingClientRect();
  for (let area = this.parentElement; area; area = area.parentElement) {
    if (area.scrollHeight <= area.clientHeight && area.scrollWidth <= area.clientWidth || getComputedStyle(area).overflow === 'visible') continue;
    const edge = area.getBoundingClientRect(), space = parseFloat(getComputedStyle(area).scrollPaddingRight) || 0;
    area.scrollTop += Math.min(0, box.top - edge.top) + Math.max(0, box.bottom - edge.bottom);
    area.scrollLeft += Math.min(0, box.left - edge.left) + Math.max(0, box.right - edge.right + space);
    return;
  }
};

const focus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function () { if (document.hasFocus()) focus.call(this, { preventScroll: true }); };
