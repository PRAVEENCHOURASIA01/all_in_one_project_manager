const REACH = 420, PUSH = 9000, REST = 92, COOL = .984, SLOW = .62;

function sow(nodes, links, many, size, family) {
  const total = nodes.length, near = Array.from({ length: total }, () => []), spots = Array(total), left = new Set(nodes.keys()), groups = [];
  for (const [a, b] of links) { near[a].push(b); near[b].push(a); }
  const order = [...nodes.keys()].sort((a, b) => many[b] - many[a] || a - b);
  for (const root of order) {
    if (!left.has(root)) continue;
    left.delete(root);
    const kids = new Map([[root, []]]), line = [root], leaves = new Map();
    for (const n of line) for (const next of near[n].sort((a, b) => many[b] - many[a] || a - b)) if (left.delete(next)) { kids.set(next, []); kids.get(n).push(next); line.push(next); }
    for (const n of [...line].reverse()) leaves.set(n, Math.max(1, kids.get(n).reduce((sum, kid) => sum + leaves.get(kid), 0)));
    let wide = 0;
    const spread = (n, from, to, ring) => {
      const turn = (from + to) / 2, far = ring * 105;
      spots[n] = [Math.cos(turn) * far, Math.sin(turn) * far];
      wide = Math.max(wide, far + size[n]);
      let at = from;
      for (const kid of kids.get(n)) { const part = (to - from) * leaves.get(kid) / leaves.get(n); spread(kid, at, at + part, ring + 1); at += part; }
    };
    spread(root, 0, Math.PI * 2, 0);
    for (const n of line) family[n] = root;
    groups.push({ line, wide: wide + 45 });
  }
  groups.sort((a, b) => b.wide - a.wide).forEach((group, place) => {
    const far = place ? groups[0].wide + group.wide + Math.sqrt(place) * 30 : 0, turn = place * 2.39996 + .4;
    for (const n of group.line) { spots[n][0] += Math.cos(turn) * far; spots[n][1] += Math.sin(turn) * far * .8; }
  });
  return spots;
}

export function field(nodes, links, before = new Map()) {
  const total = nodes.length, x = new Float64Array(total), y = new Float64Array(total), fast = new Float64Array(total), down = new Float64Array(total), size = Float64Array.from(nodes, node => node.size), many = new Float64Array(total), family = new Int32Array(total), held = new Set();
  for (const [a, b] of links) { many[a]++; many[b]++; }
  const fresh = sow(nodes, links, many, size, family);
  nodes.forEach((node, n) => { [x[n], y[n]] = before.get(node.id) ?? fresh[n]; });
  let heat = before.size && nodes.every(node => before.has(node.id)) ? .08 : 1;

  function step() {
    const cells = new Map();
    for (let n = 0; n < total; n++) {
      const key = `${Math.floor(x[n] / REACH)},${Math.floor(y[n] / REACH)}`;
      cells.has(key) ? cells.get(key).push(n) : cells.set(key, [n]);
    }
    for (const [key, here] of cells) {
      const [cx, cy] = key.split(',').map(Number);
      for (const [ox, oy] of [[0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
        const there = ox || oy ? cells.get(`${cx + ox},${cy + oy}`) : here;
        if (!there) continue;
        for (let i = 0; i < here.length; i++) for (let j = there === here ? i + 1 : 0; j < there.length; j++) apart(here[i], there[j]);
      }
    }
    for (const [a, b] of links) {
      const dx = x[b] - x[a], dy = y[b] - y[a], far = Math.hypot(dx, dy) || 1, pull = (far - REST - size[a] - size[b]) / far * heat * .55 / Math.min(many[a], many[b]) ** .6, share = many[b] / (many[a] + many[b]);
      fast[a] += dx * pull * share;
      down[a] += dy * pull * share;
      fast[b] -= dx * pull * (1 - share);
      down[b] -= dy * pull * (1 - share);
    }
    for (let n = 0; n < total; n++) {
      if (held.has(n)) { fast[n] = down[n] = 0; continue; }
      const home = heat * (many[n] ? .017 : .03);
      fast[n] = (fast[n] - x[n] * home) * SLOW;
      down[n] = (down[n] - y[n] * home * 1.35) * SLOW;
      const speed = Math.hypot(fast[n], down[n]), most = 42;
      if (speed > most) { fast[n] *= most / speed; down[n] *= most / speed; }
      x[n] += fast[n];
      y[n] += down[n];
    }
    heat *= COOL;
    return heat;
  }
  function apart(a, b) {
    let dx = x[b] - x[a], dy = y[b] - y[a], far = dx * dx + dy * dy;
    if (far > REACH * REACH) return;
    if (far < .01) { dx = (a % 7 - 3) * .1 + .05; dy = (b % 5 - 2) * .1 + .05; far = dx * dx + dy * dy; }
    const strange = family[a] !== family[b], near = size[a] + size[b] + (strange ? 62 : 30), length = Math.sqrt(far), push = PUSH * (strange ? 1.5 : 1) * heat / Math.max(far, 400) / length + (length < near ? (near - length) / length * .22 : 0);
    fast[a] -= dx * push;
    down[a] -= dy * push;
    fast[b] += dx * push;
    down[b] += dy * push;
  }
  return {
    x, y, size, many, step,
    get heat() { return heat; },
    warm(to = .4) { heat = Math.max(heat, to); },
    rest(most = 420) { for (let n = 0; n < most && heat > .008; n++) step(); heat = 0; },
    hold(n, px, py) { held.add(n); x[n] = px; y[n] = py; },
    free(n) { held.delete(n); },
    places: () => new Map(nodes.map((node, n) => [node.id, [x[n], y[n]]])),
  };
}
