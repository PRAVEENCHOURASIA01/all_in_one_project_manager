const PICTURE = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp)$/i;
const SIDES = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
export const SHADES = ['#d8463f', '#cf7a1d', '#b8940c', '#2f9d72', '#2b9aa8', '#9a5fd0'];
export const LEAST = { text: [90, 44], note: [160, 80], picture: [60, 40], file: [170, 56], link: [170, 56], group: [120, 90] };
export const GRID = 10;
export const snap = value => Math.round(value / GRID) * GRID;
export const isPicture = name => PICTURE.test(name);
export const absolute = path => /^(?:\/|[a-z]:[\\/]|\\\\)/i.test(path);
export const shadeOf = colour => /^[1-6]$/.test(colour ?? '') ? SHADES[colour - 1] : /^#[0-9a-f]{6}$/i.test(colour ?? '') ? colour : '';
export const lastPart = path => path.split(/[\\/]/).pop();

export function kindOf(node) {
  if (node.type === 'file') return node.note || /\.(?:md|canvas)$/i.test(node.file ?? '') && !absolute(node.file) ? 'note' : PICTURE.test(node.file ?? '') && !absolute(node.file) ? 'picture' : 'file';
  return LEAST[node.type] ? node.type : 'text';
}

export function readWall(text) {
  let data, broken = false;
  try { data = JSON.parse(text.trim() || '{}'); } catch { broken = true; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) { broken ||= data !== undefined; data = {}; }
  const { nodes: allNodes, edges: allEdges, ...more } = data;
  const nodes = (Array.isArray(allNodes) ? allNodes : []).filter(node => node && node.id && [node.x, node.y, node.width, node.height].every(Number.isFinite)).map(node => ({ ...node, id: String(node.id) })), have = new Set(nodes.map(node => node.id));
  const edges = (Array.isArray(allEdges) ? allEdges : []).filter(edge => edge && edge.id && have.has(String(edge.fromNode)) && have.has(String(edge.toNode))).map(edge => ({ ...edge, id: String(edge.id), fromNode: String(edge.fromNode), toNode: String(edge.toNode) }));
  return { nodes, edges, more, broken };
}
const counted = new WeakMap();
export const cardsOn = note => { if (!counted.has(note)) counted.set(note, readWall(note.text).nodes.filter(node => node.type !== 'group').length); return counted.get(note); };
export const writeWall = ({ nodes, edges, more = {} }) => nodes.length ? JSON.stringify({ ...more, nodes, edges }, null, '\t') : '';

export const middle = ({ x, y, width, height }) => [x + width / 2, y + height / 2];
export const touches = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
export const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
export function around(boxes) {
  if (!boxes.length) return;
  const x = Math.min(...boxes.map(box => box.x)), y = Math.min(...boxes.map(box => box.y));
  return { x, y, width: Math.max(...boxes.map(box => box.x + box.width)) - x, height: Math.max(...boxes.map(box => box.y + box.height)) - y };
}
export const spotOn = (box, side) => { const [x, y] = middle(box), [dx, dy] = SIDES[side]; return [x + dx * box.width / 2, y + dy * box.height / 2]; };

export function sidesOf(a, b) {
  const [ax, ay] = middle(a), [bx, by] = middle(b), dx = bx - ax, dy = by - ay;
  const across = Math.max(0, Math.abs(dx) - (a.width + b.width) / 2), down = Math.max(0, Math.abs(dy) - (a.height + b.height) / 2);
  const flat = across === down ? Math.abs(dx) >= Math.abs(dy) : across > down;
  return flat ? dx >= 0 ? ['right', 'left'] : ['left', 'right'] : dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
}

const tip = ([x, y], [dx, dy]) => { const [bx, by] = [x + dx * 12, y + dy * 12]; return `M${x} ${y}L${bx - dy * 6} ${by + dx * 6}L${bx + dy * 6} ${by - dx * 6}Z`; };
export function route(a, b, { fromSide, toSide, fromEnd = 'none', toEnd = 'arrow' } = {}) {
  const auto = sidesOf(a, b), out = SIDES[SIDES[fromSide] ? fromSide : auto[0]], back = SIDES[SIDES[toSide] ? toSide : auto[1]], from = spotOn(a, SIDES[fromSide] ? fromSide : auto[0]), to = spotOn(b, SIDES[toSide] ? toSide : auto[1]);
  const pad = arrow => arrow === 'arrow' ? 11 : 0, start = [from[0] + out[0] * pad(fromEnd), from[1] + out[1] * pad(fromEnd)], end = [to[0] + back[0] * pad(toEnd), to[1] + back[1] * pad(toEnd)];
  const reach = Math.max(20, Math.min(170, Math.hypot(end[0] - start[0], end[1] - start[1]) * .45)), one = [start[0] + out[0] * reach, start[1] + out[1] * reach], two = [end[0] + back[0] * reach, end[1] + back[1] * reach];
  return {
    line: `M${start}C${one} ${two} ${end}`,
    tips: [fromEnd === 'arrow' && tip(from, out), toEnd === 'arrow' && tip(to, back)].filter(Boolean).join(''),
    middle: [0, 1].map(n => (start[n] + 3 * one[n] + 3 * two[n] + end[n]) / 8),
  };
}

export function offSpot(box, boxes) {
  const spot = { ...box };
  for (let n = 0; n < 60 && boxes.some(other => Math.abs(other.x - spot.x) < 24 && Math.abs(other.y - spot.y) < 24); n++) { spot.x += 30; spot.y += 30; }
  return spot;
}
export function freeSpot(box, boxes, gap = 20) {
  const free = spot => !boxes.some(other => touches({ x: spot.x - gap, y: spot.y - gap, width: spot.width + gap * 2, height: spot.height + gap * 2 }, other));
  for (let ring = 0; ring < 40; ring++) {
    const spots = [];
    for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) if (Math.max(Math.abs(x), Math.abs(y)) === ring) spots.push({ ...box, x: box.x + x * 40, y: box.y + y * 40, far: Math.hypot(x, y) });
    const found = spots.sort((a, b) => a.far - b.far || b.y - a.y || b.x - a.x).find(free);
    if (found) { delete found.far; return found; }
  }
  return offSpot(box, boxes);
}

export function besides(box, boxes, side = 'right', size = { width: 240, height: 60 }, gap = 70) {
  const [dx, dy] = SIDES[side], spot = { ...size, x: snap(dx > 0 ? box.x + box.width + gap : dx < 0 ? box.x - size.width - gap : box.x + (box.width - size.width) / 2), y: snap(dy > 0 ? box.y + box.height + gap : dy < 0 ? box.y - size.height - gap : box.y + (box.height - size.height) / 2) };
  for (let n = 1; n < 60 && boxes.some(other => touches({ x: spot.x - 6, y: spot.y - 6, width: spot.width + 12, height: spot.height + 12 }, other)); n++) {
    const step = Math.ceil(n / 2) * (n % 2 ? 1 : -1) * GRID;
    if (dx) spot.y = snap(box.y + (box.height - size.height) / 2 + step * 4); else spot.x = snap(box.x + (box.width - size.width) / 2 + step * 6);
  }
  return spot;
}
