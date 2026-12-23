import * as planner from './planner.js';
import * as backend from './backend.js';
import { cardsIn, setOf, answered, mix, choices, lost } from './cards.js';
import { today, daysBetween } from './dates.js';
import { make, icon, round, fill, write } from './page.js';
import { move, glide, smooth, lively, quick, bump, shake, wait } from './motion.js';
import { tank, rain } from './live.js';
import { cover } from './cover.js';
import { draw as drawInline } from './inline.js';
import { nameOf, count, short } from './names.js';

const looks = { source: backend.picture };
const sizeFor = (length, small) => length <= 24 && !small ? 'big' : length <= 70 ? 'middling' : length <= 180 ? 'little' : 'tiny';
export const sets = (now = today()) => planner.allNotes().map(note => setOf(note, planner.card, now)).filter(set => set.all.length || set.off);
export const dueCards = (now = today()) => sets(now).flatMap(set => set.due);
export const cardsOf = note => setOf(note, planner.card, today());
export const forget = () => planner.removeCards(lost(planner.allCards(), [...planner.allNotes(), ...planner.goneNotes()]));

export function study({ toast, openNote }) {
  function round_(cards, { mode = 'cards', title = 'Cards', again }) {
    const all = sets().flatMap(set => set.all), notes = new Set(cards.map(card => card.note)), near = all.filter(card => notes.has(card.note)), far = all.filter(card => !notes.has(card.note));
    let onward = false, ended;
    let queue = mix(cards).map(card => ({ card, missed: false })), total = queue.length, first = 0, finished = 0, shown = false, side = 'term', busy = false;
    const later = new Map(), hard = [];
    const bar = make('i'), told = make('small'), place = make('small', { class: 'from' });
    const front = make('div', { class: 'card-side' }), back = make('div', { class: 'card-side back' }), faces = make('div', { class: 'faces' }, front, back);
    const flip = make('button', { class: 'flip', type: 'button', 'aria-label': 'Show the answer', onclick: () => mode === 'cards' && turn() }, faces);
    const acts = make('div', { class: 'study-acts' });
    const turnAround = round('swap', 'Ask it the other way round', () => { if (busy) return; side = side === 'term' ? 'meaning' : 'term'; turnAround.classList.toggle('on', side === 'meaning'); show(); });
    const notCard = make('button', { class: 'plain', type: 'button', onclick: () => leaveOut() }, 'This is not a card');
    const middle = make('div', { class: 'middle study' }, place, flip, acts, make('div', { class: 'study-foot' }, turnAround, notCard));
    const root = make('div', { class: `room study-room by-${mode}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, round('close', 'Close', () => page.away()), make('header', { class: 'study-head' }, make('b', {}, short(title, 40)), make('div', { class: 'far' }, bar), told), middle);

    const mine = () => queue[0], word = card => side === 'term' ? card.term : card.meaning, answer = card => side === 'term' ? card.meaning : card.term;
    const words = card => side === 'term' ? card.name : card.says, says = card => side === 'term' ? card.says : card.name;
    function show(way) {
      const { card } = mine(), note = planner.note(card.note);
      shown = false;
      flip.classList.remove('turned');
      write(place, [note && nameOf(note), card.part].filter(Boolean).join(' · '));
      front.replaceChildren(...drawInline(word(card), looks));
      front.className = `card-side ${sizeFor(words(card).length)}`;
      back.replaceChildren(...mode === 'cards' ? drawInline(answer(card), looks) : []);
      back.className = `card-side back ${sizeFor(says(card).length, true)}`;
      back.setAttribute('aria-hidden', 'true');
      write(told, `${finished} of ${total}`);
      bar.style.width = `${total ? finished / total * 100 : 0}%`;
      mode === 'cards' ? ask() : offer(card);
      if (way) move(flip, [{ opacity: 0, transform: 'translateY(26px) scale(.94)' }, { opacity: 1, transform: 'none' }], smooth);
    }
    function ask() {
      acts.replaceChildren(make('button', { class: 'soft main', type: 'button', onclick: turn }, 'Show the answer', make('kbd', {}, 'Space')));
    }
    function turn() {
      if (busy) return;
      shown = !shown;
      flip.classList.toggle('turned', shown);
      back.setAttribute('aria-hidden', String(!shown));
      if (!shown) return ask();
      acts.replaceChildren(make('button', { class: 'soft not-yet', type: 'button', onclick: () => mark(false) }, icon('again'), 'Not yet', make('kbd', {}, '1')), make('button', { class: 'soft main', type: 'button', onclick: () => mark(true) }, icon('tick'), 'I knew it', make('kbd', {}, '2')));
      move(acts, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], smooth);
    }
    function offer(card) {
      const list = choices(card, near, far, side === 'term' ? 'says' : 'name');
      acts.replaceChildren(...list.map((other, n) => make('button', { class: 'soft option', type: 'button', onclick: event => pick(other === card, event.currentTarget) }, make('kbd', {}, String(n + 1)), make('span', {}, ...drawInline(answer(other), looks)))));
      for (const [n, button] of [...acts.children].entries()) { button.right = list[n] === card; move(button, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], smooth, { delay: 45 * n }); }
    }
    async function pick(right, button) {
      if (busy) return;
      busy = true;
      const good = [...acts.children].find(one => one.right);
      good.classList.add('right');
      if (right) bump(good); else { button.classList.add('wrong'); shake(button); }
      note_(right);
      if (right) { await wait(620); busy = false; return next(1); }
      busy = false;
      waiting = true;
      const go = make('button', { class: 'soft main onward', type: 'button', onclick: () => { waiting = false; next(-1); } }, 'Next', make('kbd', {}, 'Enter'));
      acts.append(go);
      go.focus({ preventScroll: true });
    }
    let waiting = false;
    function note_(right) {
      const turnNow = mine(), before = planner.card(turnNow.card.id), now = today(), early = right && !turnNow.missed && before && !before.off && before.due > now;
      const value = early ? { ...before, right: before.right + 1 } : answered(turnNow.card, before, right, turnNow.missed, now);
      if (!right && !turnNow.missed) hard.push(turnNow.card);
      if (right && !turnNow.missed) first++;
      if (right) { planner.putCards(value); later.set(turnNow.card.id, value.due); finished++; }
      else if (!turnNow.missed) planner.putCards({ ...value, due: now });
      turnNow.missed ||= !right;
      turnNow.right = right;
    }
    async function mark(right) {
      if (busy || !shown) return;
      busy = true;
      note_(right);
      await move(flip, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${right ? 130 : -130}px) rotate(${right ? 5 : -5}deg)` }], { ...quick, duration: 210 }, { fill: 'none' }).finished.catch(() => {});
      busy = false;
      next();
    }
    function next() {
      if (!root.isConnected) return;
      const turnNow = queue.shift();
      if (!turnNow.right) queue.splice(Math.min(queue.length, 3), 0, turnNow);
      if (!queue.length) return end();
      faces.style.transition = 'none';
      show(1);
      faces.offsetWidth;
      faces.style.transition = '';
      flip.focus({ preventScroll: true });
    }
    function leaveOut() {
      if (busy) return;
      const { card } = queue.shift(), before = planner.card(card.id);
      planner.putCards({ id: card.id, level: 0, due: '', right: 0, wrong: 0, ...before, off: true });
      total--;
      toast(`“${short(card.name, 28)}” is left out of the cards`, 'Undo', () => planner.putCards({ ...planner.card(card.id), off: false }));
      queue.length ? show(1) : end();
    }
    function end() {
      write(told, '');
      bar.style.width = '100%';
      const share = total ? first / total : 1, pool = tank(230, { low: .02 }), gaps = new Map();
      for (const due of later.values()) { const days = daysBetween(today(), due); gaps.set(days, (gaps.get(days) ?? 0) + 1); }
      const when = [...gaps].sort((a, b) => a[0] - b[0]).map(([days, n]) => `${n} ${days <= 1 ? 'tomorrow' : `in ${days} days`}`);
      pool.element.append(make('span', {}, `${Math.round(share * 100)}%`), make('span', { class: 'wet', style: `clip-path: inset(${100 - share * 100}% 0 0 0)`, 'aria-hidden': 'true' }, `${Math.round(share * 100)}%`));
      const done = make('button', { class: 'soft main', type: 'button', onclick: () => page.away() }, 'Done');
      middle.replaceChildren(make('h1', {}, !total ? 'Nothing left here' : share === 1 ? 'All of them right' : share >= .7 ? 'Well done' : 'Good practice'), make('p', {}, total ? `${first} of ${total} right the first time.` : 'Those cards are left out now.'), total ? pool.element : '',
        when.length ? make('p', { class: 'when-next' }, `They come back by themselves: ${when.join(', ')}.`) : '',
        make('div', { class: 'acts' }, hard.length ? make('button', { class: 'soft', type: 'button', onclick: () => { onward = true; round_(hard, { mode, title, again }); } }, `Practise the ${hard.length === 1 ? 'hard one' : `${hard.length} hard ones`} again`) : '', done));
      root.classList.add('ended');
      pool.fill(share);
      ended = pool.end;
      move(middle, [{ opacity: 0, transform: 'translateY(26px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
      if (total && share === 1) rain();
      done.focus({ preventScroll: true });
    }
    const onKey = event => {
      if (root.classList.contains('ended') || event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.('.study-foot, .room > .round') && [' ', 'Enter'].includes(event.key)) return;
      const key = event.key;
      if (mode === 'cards') {
        if (key === ' ' || key === 'Enter' && !shown) { event.preventDefault(); return turn(); }
        if (shown && ['2', 'ArrowRight', 'Enter'].includes(key)) { event.preventDefault(); return mark(true); }
        if (shown && ['1', 'ArrowLeft'].includes(key)) { event.preventDefault(); return mark(false); }
      } else if (/^[1-4]$/.test(key) && !waiting) { event.preventDefault(); acts.children[key - 1]?.click(); }
    };
    addEventListener('keydown', onKey);
    const page = cover(root, { leave: () => { removeEventListener('keydown', onKey); ended?.(); if (!onward) again?.(); } });
    if (!queue.length) return end();
    show(1);
    flip.focus({ preventScroll: true });
  }

  function home() {
    const title = make('h1', { id: 'cards-title' }, 'Cards'), under = make('p'), list = make('ul', { class: 'sets' });
    const start = make('button', { class: 'soft main', type: 'button', onclick: () => round_(dueCards(), { title: 'Today’s cards', again: home }) });
    const example = make('div', { class: 'how' }, make('p', {}, 'Write a word, a dash and what it means on one line of any note:'), make('code', {}, 'Osmosis - water moving through a thin skin'), make('p', {}, 'Upfront turns each of those lines into a card, and brings back the ones you miss.'),
      make('button', { class: 'soft', type: 'button', onclick: () => { page.away(); openNote(planner.addNote([], { title: 'My first cards', text: 'Capital of France - Paris\nCapital of Japan - Tokyo\nCapital of Kenya - Nairobi\nCapital of Peru - Lima\n\nChange these lines to anything you want to remember.' }).id); } }, 'Make a note with examples'));
    const root = make('div', { class: 'room cards-room', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cards-title' }, round('close', 'Close', () => page.away()), make('div', { class: 'middle wide' }, make('header', { class: 'cards-head' }, make('i', { class: 'moon' }, icon('cards')), make('div', {}, title, under), start), list, example));
    function update() {
      const now = today(), all = sets(now).filter(set => set.all.length || set.started || set.off).sort((a, b) => b.due.length - a.due.length || b.note.updated - a.note.updated), due = all.reduce((sum, set) => sum + set.due.length, 0), total = all.reduce((sum, set) => sum + set.all.length, 0);
      write(under, due ? `${count(due, 'card')} to practise today` : total ? `${count(total, 'card')} from your notes. ${all.some(set => set.started) ? 'Nothing is waiting today.' : 'Pick a note to start.'}` : 'Turn your notes into a memory game.');
      start.hidden = !due;
      write(start, `Practise ${due}`);
      fill(list, all, set => `cs:${set.note.id}`, set => make('li', { class: 'card-set' }, make('button', { class: 'set-name', type: 'button', title: 'Open the note', onclick: () => { page.away(); openNote(set.note.id); } }, make('i', { class: 'sheet' }), make('span', {}, make('b'), make('small'))),
        make('button', { class: 'plain bring', type: 'button', onclick: () => glide(root, () => { planner.putCards(...cardsIn(planner.note(set.note.id)).filter(card => planner.card(card.id)?.off).map(card => ({ ...planner.card(card.id), off: false }))); update(); }) }),
        make('button', { class: 'soft', type: 'button', onclick: () => begin(set.note.id, 'quiz', home) }, 'Quiz'), make('button', { class: 'soft main', type: 'button', onclick: () => begin(set.note.id, 'cards', home) })), (row, set) => {
        const book = planner.book(set.note.book), [open, bring, quiz, go] = row.children;
        write(open.querySelector('b'), nameOf(set.note));
        write(open.querySelector('small'), [book?.name, count(set.all.length, 'card'), set.known && `${set.known} known well`].filter(Boolean).join(' · '));
        bring.hidden = !set.off;
        write(bring, `Bring back ${set.off}`);
        quiz.hidden = set.all.length < 3;
        go.hidden = !set.all.length;
        write(go, set.due.length ? `Practise ${set.due.length}` : set.started ? 'Practise' : 'Start');
      });
      list.hidden = !all.length;
      example.classList.toggle('small', total > 0);
    }
    update();
    const page = cover(root);
    move(root.querySelector('.middle'), [{ opacity: 0, transform: 'translateY(30px) scale(.97)' }, { opacity: 1, transform: 'none' }], smooth);
    (start.hidden ? root.querySelector('.set .main') ?? root.firstElementChild : start).focus({ preventScroll: true });
  }
  function begin(id, mode = 'cards', again) {
    const note = planner.note(id), set = cardsOf(note);
    round_(mode === 'cards' && set.due.length ? set.due : set.all, { mode, title: nameOf(note), again });
  }
  function beginBook(book, mode = 'cards') {
    const list = sets().filter(set => set.note.book === book), due = list.flatMap(set => set.due), all = list.flatMap(set => set.all);
    round_(mode === 'cards' && due.length ? due : all, { mode, title: planner.book(book).name });
  }
  return { home, begin, beginBook };
}
