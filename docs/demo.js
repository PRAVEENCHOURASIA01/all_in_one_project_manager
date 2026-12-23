import { make, $ } from './demo/page.js';
import { stage, still, watch, rest } from './scene.js';

const screen = $('#screen'), frame = $('#window'), caption = $('#caption');
const small = matchMedia('(max-width: 680px)'), middle = matchMedia('(max-width: 1000px)');
let app, finger, view = { x: 0, y: 0, w: 1180 }, run = 0;

const size = () => small.matches ? [980, 924] : middle.matches ? [980, 680] : [1180, 720];

function fit(slow = false) {
  if (!app) return;
  const [w, h] = size(), scale = screen.clientWidth / (small.matches ? view.w : w);
  const x = small.matches ? Math.min(Math.max(0, view.x), w - view.w) : 0, y = small.matches ? Math.min(Math.max(0, view.y), h - screen.clientHeight / scale) : 0;
  Object.assign(app.style, { width: `${w}px`, height: `${h}px`, transition: slow && !still.matches ? 'transform .9s cubic-bezier(.5, 0, .15, 1)' : 'none', transform: `scale(${scale}) translate(${-x}px, ${-y}px)` });
  frame.style.setProperty('--fit', scale);
}

export function open(system) {
  const mac = system === 'mac';
  frame.classList.toggle('mac', mac && !small.matches);
  app?.remove();
  finger?.remove();
  view = { x: 0, y: 0, w: size()[0] };
  app = make('iframe', { title: 'Upfront with sample tasks', src: `demo/index.html${mac && !small.matches ? '?system=darwin' : ''}` });
  if (small.matches) {
    app.tabIndex = -1;
    app.inert = true;
    app.setAttribute('aria-hidden', 'true');
    app.style.pointerEvents = 'none';
  }
  screen.replaceChildren(app);
  fit();
  const mine = ++run;
  caption.textContent = small.matches ? 'Your tasks, calendar, charts and notes in one window' : '';
  if (small.matches && !still.matches) app.addEventListener('load', () => tour(mine, system), { once: true });
}

async function tour(mine, system) {
  const ready = stage(screen), page = app.contentDocument, look = what => page.querySelector(what);
  finger = make('i', { class: 'finger' });
  screen.append(finger);
  const step = async ms => { await rest(ms); await ready(); if (mine !== run) throw 0; };
  const show = (what, wide, up = 24) => {
    const box = what && look(what)?.getBoundingClientRect(), [w] = size();
    view = box ? { x: box.left + Math.min(box.width, wide) / 2 - wide / 2, y: box.top - up, w: wide } : { x: 0, y: 0, w };
    fit(true);
  };
  const say = text => {
    caption.textContent = text;
    caption.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
  };
  const press = async (target, x = .5) => {
    const box = target.getBoundingClientRect(), edge = app.getBoundingClientRect(), zero = screen.getBoundingClientRect(), scale = edge.width / size()[0];
    finger.style.transform = `translate(${edge.left - zero.left + (box.left + box.width * x) * scale}px, ${edge.top - zero.top + (box.top + box.height / 2) * scale}px)`;
    finger.classList.add('on');
    await step(620);
    finger.animate([{ scale: 1 }, { scale: .66 }, { scale: 1 }], 260);
    await step(130);
    target.click();
    await step(260);
    finger.classList.remove('on');
  };
  try {
    await step(3200);
    say('Type it the way you’d say it');
    show('#add', 470);
    await step(1100);
    const type = async words => {
      const box = look('#box');
      for (let i = 1; i <= words.length; i++) {
        box.value = words.slice(0, i);
        box.dispatchEvent(new Event('input', { bubbles: true }));
        await step(48);
      }
    };
    await type('Submit report Friday 5pm');
    await step(1500);
    say('It flies to the right day');
    show('', 0);
    await step(950);
    look('#add').requestSubmit();
    await step(1700);
    say('Tick things off as you go');
    show('#view', 470, 90);
    await step(1100);
    for (const check of [...page.querySelectorAll('#view .item .check')].slice(1, 3)) {
      await press(check);
      await step(800);
    }
    await step(500);
    say('See the whole month');
    show('', 0);
    await step(950);
    await press(look('#tab-month'));
    await step(2300);
    say('Type a number, get a chart');
    await press(look('#tab-charts'));
    show('main', 640);
    await step(900);
    await type('spent 450 food');
    await step(700);
    look('#add').requestSubmit();
    await step(2600);
    show('', 0);
    await step(950);
    say('Keep files with your notes');
    await press(look('#open-notes .tab button'));
    show('main', 500);
    await step(2900);
    say('Pick a look you like');
    show('', 0);
    await step(950);
    await press(look('#open-settings'));
    await step(700);
    for (const name of ['lagoon', 'sunrise']) {
      await press(look(`.themes button[value=${name}]`));
      await step(1300);
    }
    await press(look('#settings [data-close]'));
    await press(look('#tab-day'));
    await step(2200);
    if (mine === run) open(system);
  } catch (stop) {
    if (stop) throw stop;
  }
}

export function demo(system) {
  let begun = false;
  watch(frame, near => {
    if (!near || begun) return;
    begun = true;
    open(system);
  }, '500px');
  new ResizeObserver(() => fit()).observe(screen);
  for (const query of [small, still]) query.addEventListener('change', () => begun && open(system));
  middle.addEventListener('change', () => { view.w = size()[0]; fit(); });
}
