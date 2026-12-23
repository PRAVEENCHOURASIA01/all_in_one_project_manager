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
const notes = [
  { id: 'n1', title: 'Trip to Jaipur', text: 'Train leaves at 6:10 in the morning.\n\nTo pack:\n- Charger\n- Water bottle\n- Camera', files: [file('Downloads', 'Train tickets.pdf'), file('Documents/Travel', 'Hotel booking.pdf'), file('Pictures/Jaipur', 'City map.jpg')], updated: 3 },
  { id: 'n2', title: 'Physics lab', text: 'Bring the lab coat and a calculator.\nGroup: Meera, Kabir and me.', files: [file('Documents/College', 'Lab results.xlsx')], updated: 2 },
  { id: 'n3', title: 'Birthday ideas', text: 'Dad likes old maps and strong tea.', files: [], updated: 1 },
];
const extra = [file('Downloads', 'Museum hours.pdf'), file('Pictures', 'Ticket photo.png'), file('Documents', 'Budget.xlsx')];

const heard = {}, yes = () => Promise.resolve();
const onlyThere = what => () => Promise.reject(new Error(`In the real app, this ${what}.`));
let folder = '';
const status = () => ({ folder, problem: '', list: [0, 1, 2].map(count => ({ path: `backup-${count}`, when: new Date(Date.now() - count * 864e5).toISOString(), items: items.length - count, notes: notes.length })) });

export const load = () => Promise.resolve({ items, notes, numbers, settings: { theme: 'auto', name: 'Asha', tabs: ['n1'], backupFolder: '', welcomed: true, remind: 10, stay: false, hinted: true }, system: document.documentElement.dataset.system, message: '', autostart: false, shortcut: document.documentElement.dataset.system === 'darwin' ? 'Option+Shift+Space' : 'Ctrl+Shift+Space' });
export const put = yes, remove = yes, setTheme = yes, setName = yes, setTabs = yes, setAutostart = yes, setReminders = yes, remindAgain = yes, setChoices = yes, goBack = yes, press = yes;
export const chooseFiles = () => Promise.resolve(extra.length ? [extra.shift()] : []);
export const findFile = () => Promise.resolve([]);
export const missingFiles = () => Promise.resolve([]);
export const openFile = onlyThere('opens the file');
export const revealFile = onlyThere('shows the file in its folder');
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
