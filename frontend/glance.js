import * as backend from './backend.js';
import { count } from './marks.js';
import { toHtml } from './html.js';
import { drawMaths } from './maths.js';
import { make } from './page.js';

export function glance(blocks, marks) {
  const numbers = count(blocks);
  return blocks.map((part, n) => {
    const area = make('template');
    area.innerHTML = toHtml([part], { picture: backend.picture, draw: (tex, wide) => drawMaths(tex, wide).outerHTML });
    for (const link of area.content.querySelectorAll('a')) link.removeAttribute('href');
    const first = area.content.querySelector('ol');
    if (first) first.start = numbers.get(part.id);
    const line = make('div', { class: marks?.[n] ? 'other' : undefined, style: part.depth ? `margin-left:${part.depth * 22}px` : undefined });
    line.append(area.content);
    return line;
  });
}
