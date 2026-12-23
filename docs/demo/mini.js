import * as planner from './planner.js';
import * as backend from './backend.js';
import { readWall, kindOf, shadeOf, lastPart, route, around } from './board.js';
import { readable } from './marks.js';
import { nameOf } from './names.js';
import { shape } from './page.js';

const WIDE = 7.6, LINE = 21;

export function wrap(text, most, lines) {
  const made = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.trim().split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (next.length <= most) { line = next; continue; }
      if (line) made.push(line);
      line = word;
      while (line.length > most) { made.push(line.slice(0, most)); line = line.slice(most); }
    }
    if (line) made.push(line);
    if (made.length > lines) break;
  }
  return made.length > lines ? [...made.slice(0, lines - 1), `${made[lines - 1].slice(0, Math.max(1, most - 1)).trimEnd()}…`] : made;
}

export function wordsOn(node) {
  const kind = kindOf(node), note = kind === 'note' && planner.note(node.note);
  return kind === 'text' ? readable(node.text ?? '') : kind === 'note' ? note ? nameOf(note) : lastPart(node.file ?? '').replace(/\.\w+$/, '') : kind === 'file' ? lastPart(node.file) : kind === 'link' ? node.url ?? '' : kind === 'group' ? node.label ?? '' : '';
}

export function mini(text, fresh = new Set()) {
  const { nodes, edges } = readWall(text), box = around(nodes), byId = new Map(nodes.map(node => [node.id, node]));
  if (!box) return;
  const pad = 30, picture = shape('svg', { class: 'mini', viewBox: `${box.x - pad} ${box.y - pad} ${box.width + pad * 2} ${box.height + pad * 2}`, 'aria-hidden': 'true' });
  const draw = node => {
    const kind = kindOf(node), colour = shadeOf(node.color), group = shape('g', { class: `mini-${kind}${fresh.has(node.id) ? ' fresh-one' : ''}`, style: colour ? `--book:${colour}` : undefined });
    group.append(shape('rect', { x: node.x, y: node.y, width: node.width, height: node.height, rx: 11 }));
    if (kind === 'picture') group.append(shape('image', { x: node.x, y: node.y, width: node.width, height: node.height, href: backend.picture(node.file), preserveAspectRatio: 'xMidYMid slice' }));
    else wrap(wordsOn(node), Math.max(4, Math.floor((node.width - 26) / WIDE)), kind === 'group' ? 1 : Math.max(1, Math.floor((node.height - 14) / LINE))).forEach((line, n) => {
      const words = shape('text', { x: node.x + 13, y: node.y + (kind === 'group' ? -9 : 26 + n * LINE) });
      words.append(line);
      group.append(words);
    });
    return group;
  };
  picture.append(...nodes.filter(node => kindOf(node) === 'group').map(draw), ...edges.map(edge => { const made = route(byId.get(edge.fromNode), byId.get(edge.toNode), edge); return shape('g', { class: 'mini-line', style: shadeOf(edge.color) ? `--book:${shadeOf(edge.color)}` : undefined }, shape('path', { class: 'wire', d: made.line }), shape('path', { class: 'wire-tip', d: made.tips })); }), ...nodes.filter(node => kindOf(node) !== 'group').map(draw));
  return picture;
}
