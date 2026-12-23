import * as planner from './planner.js';
import * as backend from './backend.js';
import { showTime, today } from './dates.js';
import { move, glide } from './motion.js';
import { $, make, icon, round, fill, write } from './page.js';

const waiting = new Map();
let sound;

export function chime() {
  try {
    sound ??= new AudioContext();
    [[660, 0], [880, .14]].forEach(([pitch, after]) => {
      const tone = sound.createOscillator(), level = sound.createGain(), at = sound.currentTime + after;
      tone.frequency.value = pitch;
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(.16, at + .02);
      level.gain.exponentialRampToValueAtTime(.001, at + .55);
      tone.connect(level).connect(sound.destination);
      tone.start(at);
      tone.stop(at + .6);
    });
  } catch {}
}

const live = () => [...waiting.values()].map(({ id }) => planner.item(id)).filter(item => item && !item.done);
function when(item) {
  if (!item.time) return '';
  const now = new Date(), minutes = item.day === today() ? planner.minutesOf(item) - now.getHours() * 60 - now.getMinutes() : item.day < today() ? -1 : Infinity;
  return minutes === Infinity ? `At ${showTime(item.time)}` : minutes > 0 ? `In ${minutes === 60 ? '1 hour' : `${minutes} min`}, at ${showTime(item.time)}` : minutes === 0 ? 'Now' : `It was at ${showTime(item.time)}`;
}

export function refresh(done) {
  const area = $('#reminders');
  for (const [id] of waiting) if (!planner.item(id) || planner.item(id).done) waiting.delete(id);
  glide(area, () => fill(area, live(), i => `r:${i.id}`, i => {
    const away = () => { waiting.delete(i.id); refresh(done); };
    return make('div', { class: 'reminder', role: 'alert' }, make('div', { class: 'bell' }, icon('bell')), make('div', { class: 'told' }, make('b'), make('small')), round('close', 'Close', away),
      make('div', { class: 'answers' }, make('button', { class: 'soft main', type: 'button', onclick: () => { away(); done(i.id); } }, 'Done'),
        make('button', { class: 'soft', type: 'button', onclick: () => { away(); backend.remindAgain(i.id, 10).catch(() => {}); } }, 'Again in 10 min')));
  }, (card, i) => { write($('b', card), i.text); write($('small', card), when(i)); }));
}

export function remind(list, done) {
  for (const { id } of list) { waiting.delete(id); waiting.set(id, { id }); }
  refresh(done);
  chime();
  for (const bell of document.querySelectorAll('#reminders .bell svg')) move(bell, [0, 16, -14, 10, -7, 3, 0].map(turn => ({ transform: `rotate(${turn}deg)` })), { duration: 900, easing: 'ease-in-out' });
}
