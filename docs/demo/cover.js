import { move, smooth, quick } from './motion.js';

const behind = () => document.querySelectorAll('body > :is(#top, aside, main, .rail)');
let now;
export const covered = () => now;

export function cover(element, { leave = () => {} } = {}) {
  now?.away(true);
  const before = document.activeElement;
  for (const part of behind()) part.inert = true;
  document.body.append(element);
  move(element, [{ opacity: 0 }, { opacity: 1 }], quick);
  const mine = {
    element,
    away(still) {
      if (now !== mine) return;
      now = undefined;
      for (const part of behind()) part.inert = false;
      leave();
      if (before?.isConnected && document.activeElement !== before) before.focus?.({ preventScroll: true });
      if (still) return element.remove();
      element.inert = true;
      move(element, [{ opacity: 1 }, { opacity: 0 }], { ...smooth, duration: 260 }, { fill: 'forwards' }).finished.finally(() => element.remove());
    },
  };
  now = mine;
  return mine;
}
