import { calm } from './motion.js';

export function lens(area, { look, low = .15, high = 3, zooms = false }) {
  const see = { x: 0, y: 0, zoom: 1 }, clamp = zoom => Math.max(low, Math.min(high, zoom));
  let going = 0;
  const stop = () => { cancelAnimationFrame(going); going = 0; };
  function set(next, gentle) {
    stop();
    if (!gentle || calm()) { Object.assign(see, next); return look(see); }
    const from = { ...see }, start = performance.now(), run = now => {
      const part = Math.min(1, Math.max(0, (now - start) / 420)), ease = 1 - (1 - part) ** 3;
      for (const name of ['x', 'y', 'zoom']) see[name] = from[name] + ((next[name] ?? from[name]) - from[name]) * ease;
      going = part < 1 ? requestAnimationFrame(run) : 0;
      look(see);
    };
    going = requestAnimationFrame(run);
  }
  function zoomAt(x, y, zoom, gentle) {
    const next = clamp(zoom), share = next / see.zoom;
    set({ x: x - (x - see.x) * share, y: y - (y - see.y) * share, zoom: next }, gentle);
  }
  const by = share => { const { width, height } = area.getBoundingClientRect(); zoomAt(width / 2, height / 2, see.zoom * share, true); };
  function fit(box, { pad = [40, 40, 40, 40], most = 1, gentle } = {}) {
    const { width, height } = area.getBoundingClientRect(), wide = width - pad[1] - pad[3], tall = height - pad[0] - pad[2];
    if (!box || wide <= 0 || tall <= 0) return set({ x: width / 2, y: height / 2, zoom: 1 }, gentle);
    const zoom = clamp(Math.min(most, wide / Math.max(1, box.width), tall / Math.max(1, box.height)));
    set({ zoom, x: pad[3] + (wide - box.width * zoom) / 2 - box.x * zoom, y: pad[0] + (tall - box.height * zoom) / 2 - box.y * zoom }, gentle);
  }
  const place = event => { const box = area.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
  const at = event => { const [x, y] = place(event); return [(x - see.x) / see.zoom, (y - see.y) / see.zoom]; };

  area.addEventListener('wheel', event => {
    event.preventDefault();
    const [x, y] = place(event), step = event.deltaMode ? 18 : 1;
    if (zooms || event.ctrlKey || event.metaKey) return zoomAt(x, y, see.zoom * Math.exp(-Math.max(-70, Math.min(70, event.deltaY * step)) * (event.ctrlKey ? .009 : .0032)));
    const [across, down] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
    set({ x: see.x - across * step, y: see.y - down * step, zoom: see.zoom });
  }, { passive: false });
  let pinch = 1;
  area.addEventListener('gesturestart', event => { event.preventDefault(); pinch = see.zoom; });
  area.addEventListener('gesturechange', event => { event.preventDefault(); zoomAt(...place(event), pinch * event.scale); });
  area.addEventListener('gestureend', event => event.preventDefault());

  function drag(event, { near = 4, moved, ended = () => {}, still = () => {} } = {}) {
    const { x, y } = see, from = [event.clientX, event.clientY];
    let going_ = false;
    stop();
    const onMove = now => {
      if (!going_ && Math.hypot(now.clientX - from[0], now.clientY - from[1]) < near) return;
      if (!going_) area.classList.add('panning');
      going_ = true;
      moved ? moved(now) : set({ x: x + now.clientX - from[0], y: y + now.clientY - from[1], zoom: see.zoom });
    };
    const end = now => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      area.classList.remove('panning');
      ended(now, going_);
      if (!going_ && now.type === 'pointerup') still(now);
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }
  return { see, set, by, fit, at, place, drag, zoomAt };
}
