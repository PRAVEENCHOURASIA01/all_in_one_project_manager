export const PAGE = [1200, 750], WIDTHS = [2.5, 5, 10], LETTERS = [22, 32, 50];
export const COLOURS = { '#1d1f27': 'Black', '#6d7383': 'Grey', '#d93a3a': 'Red', '#e2790f': 'Orange', '#f3bd13': 'Yellow', '#2b9a4c': 'Green', '#2a6fdb': 'Blue', '#7b49d8': 'Purple' };
export const PAPERS = { plain: 'Plain', lines: 'Lines', squares: 'Squares' };
export const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const KINDS = ['pen', 'marker', 'line', 'arrow', 'box', 'oval', 'text'], TALL = 1.25, STEP = 30;
const short = n => Math.round(n * 10) / 10, spot = ([x, y]) => `${short(x)} ${short(y)}`;
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const thick = item => item.kind === 'marker' ? item.width * 4.4 : item.width;

function off([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy, share = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
  return Math.hypot(x - ax - dx * share, y - ay - dy * share);
}

export function thin(points, slack = .45) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]), work = [[0, points.length - 1]];
  while (work.length) {
    const [from, to] = work.pop();
    let far = 0, at = 0;
    for (let n = from + 1; n < to; n++) { const now = off(points[n], points[from], points[to]); if (now > far) { far = now; at = n; } }
    if (far > slack) { keep.add(at); work.push([from, at], [at, to]); }
  }
  return points.filter((_, n) => keep.has(n));
}

const curve = points => points.slice(1).map((point, n) => n === points.length - 2 ? `L${spot(point)}` : `Q${spot(point)} ${spot(middle(point, points[n + 2]))}`).join('');
function ribbon(points, width) {
  const wide = points.map((_, n) => { const some = points.slice(Math.max(0, n - 2), n + 3); return width * (.3 + 1.3 * some.reduce((sum, point) => sum + point[2], 0) / some.length) / 2; }), left = [], right = [];
  points.forEach(([x, y], n) => {
    const a = points[Math.max(0, n - 1)], b = points[Math.min(points.length - 1, n + 1)], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy) || 1;
    left.push([x + dy / long * wide[n], y - dx / long * wide[n]]);
    right.unshift([x - dy / long * wide[n], y + dx / long * wide[n]]);
  });
  const arc = (n, to) => `A${short(wide[n])} ${short(wide[n])} 0 0 1 ${spot(to)}`;
  return `M${spot(left[0])}${curve(left)}${arc(points.length - 1, right[0])}${curve(right)}${arc(0, left[0])}Z`;
}

const corners = ([a, b]) => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) });
export const rowsOf = item => item.text.split('\n');

export function look(item) {
  const { kind, colour, points } = item, line = { fill: 'none', stroke: colour, 'stroke-width': short(thick(item)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  if (kind === 'text') return { tag: 'text', attrs: { fill: colour, stroke: 'none', 'font-size': short(item.width), 'font-weight': 500, 'font-family': FONT }, rows: rowsOf(item).map((text, n) => ({ x: short(points[0][0]), y: short(points[0][1] + item.width * (.96 + n * TALL)), text })) };
  if (kind === 'box') { const { x, y, width, height } = corners(points); return { tag: 'rect', attrs: { x: short(x), y: short(y), width: short(width), height: short(height), rx: 7, ...line } }; }
  if (kind === 'oval') { const { x, y, width, height } = corners(points); return { tag: 'ellipse', attrs: { cx: short(x + width / 2), cy: short(y + height / 2), rx: short(width / 2), ry: short(height / 2), ...line } }; }
  if (kind === 'line' || kind === 'arrow') {
    const [a, b] = points, turn = Math.atan2(b[1] - a[1], b[0] - a[0]), long = Math.min(13 + item.width * 2.6, Math.hypot(b[0] - a[0], b[1] - a[1]) * .6), tip = way => spot([b[0] - Math.cos(turn + way) * long, b[1] - Math.sin(turn + way) * long]);
    return { tag: 'path', attrs: { d: `M${spot(a)}L${spot(b)}${kind === 'arrow' ? `M${tip(.5)}L${spot(b)}L${tip(-.5)}` : ''}`, ...line } };
  }
  if (points.length > 1 && points[0].length > 2) return { tag: 'path', attrs: { d: ribbon(points, item.width), fill: colour, stroke: 'none' } };
  return { tag: 'path', attrs: { d: `M${spot(points[0])}${points.length > 1 ? curve(points) : 'h.1'}`, ...line, ...kind === 'marker' ? { opacity: .4 } : {} } };
}

export function boxOf(item) {
  if (item.kind === 'text') return { x: item.points[0][0], y: item.points[0][1], width: item.wide, height: rowsOf(item).length * item.width * TALL };
  const xs = item.points.map(point => point[0]), ys = item.points.map(point => point[1]), pad = thick(item) / 2 + (item.kind === 'arrow' ? 4 : 0), x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  return { x, y, width: Math.max(...xs) + pad - x, height: Math.max(...ys) + pad - y };
}
export function around(items) {
  if (!items.length) return;
  const all = items.map(boxOf), x = Math.min(...all.map(box => box.x)), y = Math.min(...all.map(box => box.y));
  return { x, y, width: Math.max(...all.map(box => box.x + box.width)) - x, height: Math.max(...all.map(box => box.y + box.height)) - y };
}
const within = (box, x, y, reach = 0) => x >= box.x - reach && y >= box.y - reach && x <= box.x + box.width + reach && y <= box.y + box.height + reach;
export const touching = (a, b) => a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;

export function hit(item, x, y, reach) {
  if (!within(boxOf(item), x, y, reach)) return false;
  if (item.kind === 'text') return true;
  let { points } = item;
  if (item.kind === 'box') { const { x: left, y: top, width, height } = corners(points); points = [[left, top], [left + width, top], [left + width, top + height], [left, top + height], [left, top]]; }
  if (item.kind === 'oval') { const { x: left, y: top, width, height } = corners(points); points = Array.from({ length: 41 }, (_, n) => [left + width / 2 * (1 + Math.cos(n * Math.PI / 20)), top + height / 2 * (1 + Math.sin(n * Math.PI / 20))]); }
  const near = reach + thick(item) / 2;
  return points.length === 1 ? Math.hypot(points[0][0] - x, points[0][1] - y) <= near : points.some((point, n) => n && off([x, y], points[n - 1], point) <= near);
}
export function find(items, x, y, reach) {
  const top = [...items].reverse();
  return top.find(item => item.kind !== 'marker' && hit(item, x, y, reach)) ?? top.find(item => hit(item, x, y, reach)) ?? top.filter(item => ['box', 'oval'].includes(item.kind) && within(boxOf(item), x, y)).sort((a, b) => boxOf(a).width - boxOf(b).width)[0];
}
export const shift = (item, dx, dy) => ({ ...item, points: item.points.map(([x, y, ...more]) => [x + dx, y + dy, ...more]) });
export const stretch = (item, [left, top], share) => ({ ...item, points: item.points.map(([x, y, ...more]) => [left + (x - left) * share, top + (y - top) * share, ...more]), ...item.kind === 'text' ? { width: item.width * share, wide: item.wide * share } : {} });

export function rules(paper, { x, y, width, height }) {
  const lines = [];
  if (paper !== 'plain') for (let at = Math.ceil((y + 1) / STEP) * STEP; at < y + height; at += STEP) lines.push(`M${x} ${at}h${width}`);
  if (paper === 'squares') for (let at = Math.ceil((x + 1) / STEP) * STEP; at < x + width; at += STEP) lines.push(`M${at} ${y}v${height}`);
  return lines.join('');
}

export const clean = text => [...text.replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g, '')].filter(sign => sign.length > 1 || !/[\ud800-\udfff]/.test(sign)).join('');
const safe = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = text => text.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const small = item => ({ ...item, width: short(item.width), points: item.points.map(point => point.map((n, at) => at === 2 ? Math.round(n * 100) / 100 : short(n))), ...item.kind === 'text' ? { wide: short(item.wide) } : {} });
const written = attrs => Object.entries(attrs).map(([name, value]) => ` ${name}="${safe(value)}"`).join('');

export function svgOf(items, paper = 'plain') {
  const list = [...items.filter(item => item.kind === 'marker'), ...items.filter(item => item.kind !== 'marker')].map(small), box = around(list) ?? { x: 0, y: 0, width: 0, height: 0 };
  let [left, top, right, bottom] = [box.x - 26, box.y - 26, box.x + box.width + 26, box.y + box.height + 26];
  if (right - left < 300) [left, right] = [(left + right) / 2 - 150, (left + right) / 2 + 150];
  if (bottom - top < 180) [top, bottom] = [(top + bottom) / 2 - 90, (top + bottom) / 2 + 90];
  left = Math.max(0, Math.floor(left / STEP) * STEP);
  top = Math.max(0, Math.floor(top / STEP) * STEP);
  right = Math.min(PAGE[0], Math.ceil(right / STEP) * STEP);
  bottom = Math.min(PAGE[1], Math.ceil(bottom / STEP) * STEP);
  const page = { x: left, y: top, width: Math.max(STEP, right - left), height: Math.max(STEP, bottom - top) }, lines = rules(paper, page);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" data-upfront="1" data-paper="${paper}" viewBox="${page.x} ${page.y} ${page.width} ${page.height}" width="${page.width}" height="${page.height}">`,
    `<rect${written({ ...page, fill: '#ffffff' })}/>`,
    ...lines ? [`<path${written({ d: lines, fill: 'none', stroke: '#d3dbe8', 'stroke-width': 1 })}/>`] : [],
    ...list.map(item => { const { tag, attrs, rows } = look(item); return `<${tag} data-item="${safe(JSON.stringify(item))}"${written(attrs)}${rows ? `>${rows.map(row => `<tspan x="${row.x}" y="${row.y}">${safe(row.text)}</tspan>`).join('')}</${tag}>` : '/>'}`; }),
    '</svg>', '',
  ].join('\n');
}

const number = value => Number.isFinite(value) && Math.abs(value) < 1e5;
function sound(item) {
  return item && KINDS.includes(item.kind) && /^#[0-9a-f]{6}$/.test(item.colour) && number(item.width) && item.width > 0 && Array.isArray(item.points) && item.points.length > 0 && item.points.every(point => Array.isArray(point) && point.length >= 2 && point.every(number))
    && (item.kind !== 'text' || typeof item.text === 'string' && number(item.wide)) && (!['line', 'arrow', 'box', 'oval'].includes(item.kind) || item.points.length === 2);
}
export function readInk(text) {
  const all = text.replace(/\r\n/g, '\n').trim(), paper = /^<svg [^>]*data-upfront="1" data-paper="(plain|lines|squares)"/.exec(all)?.[1];
  if (!paper) return;
  try {
    const items = [...all.matchAll(/ data-item="([^"]*)"/g)].map(([, item]) => JSON.parse(plain(item)));
    if (items.every(sound) && svgOf(items, paper).trim() === all) return { items, paper };
  } catch { return; }
}
