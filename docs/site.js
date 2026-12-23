import { make, $ } from './demo/page.js';
import { scene, filling, still, watch } from './scene.js';
import { demo, open } from './demo.js';

const agent = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
const system = /iPhone|iPad|iPod|Android|Mobile/.test(agent) || /Mac/.test(agent) && touch ? 'phone'
  : /Mac/.test(agent) ? 'mac' : /Win/.test(agent) ? 'windows' : /Ubuntu|Debian/.test(agent) ? 'deb' : /Linux|X11/.test(agent) ? 'linux' : 'other';

const UPI = '9301650119@ybl';

const NAMES = { mac: 'Mac', windows: 'Windows', deb: 'Ubuntu and Debian', linux: 'other Linux' };
const NEEDS = {
  mac: 'Free, with no account. Needs macOS 13 or newer.',
  windows: 'Free, with no account. Needs 64-bit Windows 10 or 11.',
  deb: 'Free, with no account. Needs Ubuntu 24.04 or Debian 13, or newer.',
  linux: 'Free, with no account. Needs a 64-bit Intel or AMD system from 2024 or newer.',
  phone: 'Upfront is free and needs no account. It runs on Mac, Windows and Linux computers, not on phones or tablets.',
};
const card = name => $(`.system[data-for=${name}]`), link = name => $('a[data-get]', card(name)).href;
const said = text => { $('#said').textContent = text; };
const main = $('#main-button');

if (NEEDS[system]) $('#main-needs').textContent = NEEDS[system];
if (NAMES[system]) {
  main.textContent = `Download for ${{ deb: 'Ubuntu or Debian', linux: 'Linux' }[system] ?? NAMES[system]}`;
  main.href = link(system);
  main.dataset.get = system;
  const others = Object.keys(NAMES).filter(name => name !== system);
  const links = others.map(name => make('a', { href: link(name), 'data-get': name }, NAMES[name]));
  $('#others').append('Also for ', links[0], ', ', links[1], ', and ', links[2]);
  const mine = card(system);
  $('#systems').prepend(...system === 'linux' ? [mine, card('deb')] : system === 'deb' ? [mine, card('linux')] : [mine]);
  $('h3', mine).append(make('small', {}, 'Your computer'));
  $('a[data-get]', mine).classList.add('main');
}
if (system === 'phone') {
  main.textContent = 'Send this page to yourself';
  main.setAttribute('role', 'button');
  main.addEventListener('click', event => {
    event.preventDefault();
    const url = location.href.split('#')[0];
    if (navigator.share) navigator.share({ title: 'Upfront', url }).catch(() => {});
    else copy(url, main);
  });
}

async function copy(text, button) {
  const before = button.dataset.label ??= button.textContent;
  let done = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = make('textarea', { value: text, class: 'unseen' });
    (button.closest('dialog') ?? document.body).append(area);
    area.select();
    done = document.execCommand('copy');
    area.remove();
    button.focus();
  }
  button.textContent = done ? 'Copied' : 'Not copied';
  said(done ? 'Copied' : 'Could not copy. Select the text and copy it yourself.');
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = before; }, 2000);
  return done;
}

if (UPI) {
  $('#upi').textContent = UPI;
  $('#upi-copy').addEventListener('click', async event => {
    if (await copy(UPI, event.currentTarget)) return;
    getSelection().selectAllChildren($('#upi'));
    said('Could not copy. The UPI ID is selected, so you can copy it yourself.');
  });
  $('#support').hidden = false;
}

const next = $('#next');
function after(name) {
  $('#next-title').textContent = 'Your download is starting';
  $('#next-text').textContent = name === 'deb' ? 'When it has finished, do one of these:' : 'When it has finished:';
  const steps = $('ol', card(name)).cloneNode(true);
  for (const button of steps.querySelectorAll('[data-copy]')) button.textContent = 'Copy';
  $('#next-steps').replaceChildren(steps);
  Object.assign($('#next-again'), { href: link(name) }).dataset.again = name;
  if (!next.open) next.showModal();
}

document.addEventListener('click', event => {
  const get = event.target.closest('[data-get]'), copied = event.target.closest('[data-copy]');
  if (get) setTimeout(after, 60, get.dataset.get);
  if (copied) copy(copied.dataset.copy, copied);
  if (event.target === next || event.target.closest('[data-shut]')) next.close();
});

if (!still.matches) document.documentElement.classList.add('moves');
for (const part of document.querySelectorAll('.rise')) {
  watch(part, seen => {
    part.classList.toggle('on', seen);
    if (seen) part.classList.add('seen');
  }, '0px 0px -6% 0px');
}
for (let i = 0; i < 30; i++) $('.shelf').append(make('i'));
const month = $('.page.month');
for (let i = 0; i < 21; i++) month.append(make('i', { class: i === 9 ? 'now' : [2, 5, 11, 12, 16, 19].includes(i) ? 'has' : '' }));

$('#again').addEventListener('click', () => { open(system); said('The demo has started over'); });
scene($('#scene'));
filling($('#fill'));
demo(system);
