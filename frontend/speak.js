import * as planner from './planner.js';
import { read } from './marks.js';
import { saidOf, goodVoices, voiceFor } from './said.js';
import { make, icon, round, write } from './page.js';
import { menu } from './menu.js';
import { move, calm, smooth, quick } from './motion.js';
import { nameOf, short } from './names.js';

const synth = window.speechSynthesis, PACES = [.75, 1, 1.25, 1.5, 1.75, 2];
let voices = [];

export function speaker({ keep, openNote, shown, heard = () => {} }) {
  let now, talking;
  const spoken = navigator.languages ?? [navigator.language];
  function look() {
    const before = voices.length;
    voices = goodVoices(synth?.getVoices() ?? [], spoken);
    if (!!before !== !!voices.length) heard();
  }
  if (synth) { look(); synth.addEventListener?.('voiceschanged', look); setTimeout(look, 700); }
  const pace = () => planner.settings.pace || 1;

  function mark(gentle = true) {
    for (const part of document.querySelectorAll('.heard')) part.classList.remove('heard');
    if (!now) return;
    const piece = now.list[now.at], view = shown(now.id);
    write(now.told, `${Math.min(now.at + 1, now.list.length)} of ${now.list.length}`);
    now.line.style.width = `${(now.at + 1) / now.list.length * 100}%`;
    if (!view || !piece || piece.at < 0) return;
    const blocks = view.blocks(), id = blocks.some(part => part.id === piece.id) ? piece.id : blocks.length === now.total ? blocks[piece.at]?.id : undefined, element = id && view.sheet.querySelector(`[data-id="${id}"]`);
    if (!element) return;
    element.classList.add('heard');
    const box = element.getBoundingClientRect(), room = document.querySelector('main').getBoundingClientRect();
    if (gentle && (box.top < room.top + 60 || box.bottom > room.bottom - 110)) element.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  }
  function hush() { talking = undefined; synth.cancel(); }
  function say() {
    hush();
    if (!now) return;
    if (now.at >= now.list.length) return away();
    const { text } = now.list[now.at], mine = talking = new SpeechSynthesisUtterance(text), voice = voiceFor(text, voices, planner.settings.voice, spoken);
    if (voice) { mine.voice = voice; mine.lang = voice.lang; }
    mine.rate = pace();
    mine.onend = () => { if (talking !== mine) return; now.at++; say(); };
    mine.onerror = event => { if (talking !== mine || ['interrupted', 'canceled'].includes(event.error)) return; now.at++; now.at < now.list.length && event.error !== 'not-allowed' ? say() : stop(); };
    synth.speak(mine);
    show(true);
    mark();
  }
  function show(on) { now.on = on; now.play.replaceChildren(icon(on ? 'pause' : 'play')); now.play.title = on ? 'Pause' : 'Go on'; now.play.setAttribute('aria-label', now.play.title); now.bar.classList.toggle('talking', on); }
  function stop() { hush(); if (now) show(false); }
  function jump(way) { if (!now) return; now.at = Math.max(0, Math.min(now.list.length - 1, now.at + way)); if (now.on) say(); else mark(); }
  function away() {
    if (!now) return;
    const { bar } = now;
    hush();
    now = undefined;
    mark();
    bar.inert = true;
    move(bar, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(18px)' }], quick, { fill: 'forwards' }).finished.finally(() => bar.remove());
    heard();
  }
  function label() { write(now.pace, `${pace()}×`); }
  function begin(note, blocks = read(note.text)) {
    const list = saidOf(nameOf(note), blocks), had = now?.bar;
    hush();
    had?.remove();
    const told = make('small'), line = make('i'), name = make('button', { type: 'button', class: 'speak-name', title: 'Go to this note', onclick: () => openNote(note.id) }, make('b', {}, short(nameOf(note), 40)), told);
    const play = round('pause', 'Pause', () => now.on ? stop() : say()), speed = make('button', { type: 'button', class: 'speak-pace', title: 'How fast', onclick: event => menu({ at: event.currentTarget, items: PACES.map(value => ({ group: 'How fast', name: `${value}×`, about: value === 1 ? 'Normal' : '', on: value === pace(), value })), choose: ({ value }) => { keep({ pace: value }); label(); if (now?.on) say(); } }) });
    const voice = round('voice', 'Choose a voice', event => { const names = new Intl.DisplayNames(undefined, { type: 'language', fallback: 'code' }), using = voiceFor('', voices, planner.settings.voice, spoken); menu({ at: event.currentTarget, find: voices.length > 12 ? 'Find a voice' : undefined, items: voices.map(one => { let tongue_ = one.lang; try { tongue_ = names.of(one.lang.replace('_', '-')); } catch {} return { name: one.name.replace(/^Microsoft | - .*$/g, ''), group: tongue_, words: tongue_, icon: 'voice', on: one === using, one }; }), choose: ({ one }) => { keep({ voice: one.name }); if (now?.on) say(); } }); });
    const bar = make('div', { class: 'speak-bar', role: 'region', 'aria-label': 'Reading aloud' }, make('div', { class: 'speak-line' }, line), round('left', 'Back one sentence', () => jump(-1)), play, round('right', 'Next sentence', () => jump(1)), name, speed, voice, round('close', 'Stop reading', away));
    bar.addEventListener('mousedown', event => event.preventDefault());
    now = { id: note.id, list, at: 0, total: blocks.length, bar, play, told, line, pace: speed, on: true };
    label();
    document.querySelector('main').append(bar);
    if (!had) move(bar, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], smooth);
    say();
    heard();
  }
  addEventListener('pagehide', () => synth?.cancel());
  return { can: () => voices.length > 0, begin, away, mark: () => now && mark(false), on: id => now?.id === id };
}
