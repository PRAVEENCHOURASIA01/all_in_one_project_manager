import { count, plain, lengthOf } from './marks.js';

const MOST = 11;
const bare = part => part.type === 'p' && !lengthOf(part.inline);
export function weigh(part) {
  if (part.type === 'table') return part.rows.length + 1;
  if (part.type === 'picture') return 7;
  if (part.type === 'maths') return 2;
  if (part.type === 'code') return Math.max(1, plain(part.inline).split('\n').length * .8);
  return Math.max(1, Math.ceil(lengthOf(part.inline) / 74));
}
function trim(blocks) {
  let from = 0, to = blocks.length;
  while (from < to && bare(blocks[from])) from++;
  while (to > from && bare(blocks[to - 1])) to--;
  return blocks.slice(from, to).filter((part, n, all) => !bare(part) || !bare(all[n - 1]));
}

export function slidesOf(title, blocks) {
  const numbers = count(blocks), levels = blocks.filter(part => part.type === 'head').map(part => part.level), deep = levels.length ? Math.max(2, Math.min(...levels)) : 0, lined = blocks.some(part => part.type === 'line');
  const parts = [{ blocks: [] }], slides = [];
  for (const part of blocks) {
    if (lined ? part.type === 'line' : part.type === 'head' && part.level <= deep) parts.push({ blocks: lined ? [] : [part] });
    else parts.at(-1).blocks.push(part);
  }
  const first = { cover: true, blocks: [] };
  slides.push(first);
  parts.forEach((part, place) => {
    let list = trim(part.blocks), head;
    if (list[0]?.type === 'head') { head = list[0]; list = trim(list.slice(1)); }
    if (!head && !list.length) return;
    if (slides.length === 1 && head && plain(head.inline).trim().toLowerCase() === title.trim().toLowerCase()) { head = undefined; if (!list.length) return; }
    if (!place && !head && list.length < 3 && list.every(item => item.type === 'p') && list.reduce((sum, item) => sum + weigh(item), 0) < 4) { first.blocks = list; return; }
    let page = { head, blocks: [] }, sum = 0;
    slides.push(page);
    for (const item of list) {
      const heavy = weigh(item);
      if (page.blocks.length && sum + heavy > MOST) { page = { head, blocks: [], again: true }; slides.push(page); sum = 0; if (bare(item)) continue; }
      page.blocks.push(item);
      sum += heavy;
    }
  });
  for (const slide of slides) if (slide.blocks[0]?.type === 'number') slide.start = numbers.get(slide.blocks[0].id);
  return slides;
}
export const worth = blocks => blocks.some(part => part.type === 'line') || blocks.filter(part => part.type === 'head').length > 1;
