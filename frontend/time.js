import { minutesOf } from './dates.js';

export const SNAP = 15;
const SHOWN = 30;
const pad = n => String(n).padStart(2, '0');
export const clampStart = minutes => Math.max(0, Math.min(1440 - SNAP, Math.round(minutes / SNAP) * SNAP));
export const toTime = minutes => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

export function layout(items) {
  const blocks = items.filter(item => item.time).map(item => {
    const from = minutesOf(item.time);
    return { item, from, to: Math.min(1440, from + Math.max(SHOWN, item.length || 0)), column: 0, columns: 1 };
  }).sort((a, b) => a.from - b.from || b.to - a.to);
  let group = [], end = -1;
  const close = () => { const columns = Math.max(0, ...group.map(b => b.column)) + 1; for (const block of group) block.columns = columns; group = []; };
  for (const block of blocks) {
    if (block.from >= end) { close(); end = -1; }
    const taken = new Set(group.filter(b => b.to > block.from).map(b => b.column));
    while (taken.has(block.column)) block.column++;
    group.push(block);
    end = Math.max(end, block.to);
  }
  close();
  return blocks;
}

export function plan(items) {
  const open = items.filter(i => !i.done), timed = open.filter(i => i.time && i.length).map(i => [minutesOf(i.time), minutesOf(i.time) + i.length]).sort((a, b) => a[0] - b[0]);
  let clashes = 0, end = -1;
  for (const [from, to] of timed) { if (from < end) clashes++; end = Math.max(end, to); }
  return { minutes: open.reduce((sum, i) => sum + (i.length || 0), 0), clashes };
}

export const running = focus => !!focus?.goal;
export const spent = (focus, at = Date.now()) => Math.max(0, Math.min(focus.goal * 60000, focus.kept + (focus.since ? at - focus.since : 0)));
export const left = (focus, at = Date.now()) => focus.goal * 60000 - spent(focus, at);
export const pause = (focus, at = Date.now()) => ({ ...focus, kept: spent(focus, at), since: 0 });
export const resume = (focus, at = Date.now()) => ({ ...focus, since: at });
export const endOf = focus => focus.since - focus.kept + focus.goal * 60000;
export const NOTHING = { item: '', text: '', goal: 0, since: 0, kept: 0 };
export const digits = ms => { const all = Math.ceil(ms / 1000), h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60; return `${h ? `${h}:${pad(m)}` : m}:${pad(all % 60)}`; };
