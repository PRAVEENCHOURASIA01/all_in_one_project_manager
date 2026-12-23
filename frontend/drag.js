import { $ } from './page.js';
import { move, smooth } from './motion.js';

export function carry(event, row, { aim, drop, took, skip = 'input, textarea, select, .check, .round' }) {
  if (event.button || event.target.closest(skip)) return;
  const from = { x: event.clientX, y: event.clientY };
  let card, over, at, x = 0, y = 0;
  const onMove = moved => {
    x = moved.clientX - from.x;
    y = moved.clientY - from.y;
    if (!card) {
      if (Math.hypot(x, y) < 6) return;
      took?.();
      getSelection()?.removeAllRanges();
      at = row.getBoundingClientRect();
      card = row.cloneNode(true);
      card.removeAttribute('data-key');
      card.classList.add('lifted', 'carried');
      Object.assign(card.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px` });
      $('.flying').append(card);
      row.classList.add('held');
    }
    card.style.transform = `translate(${x}px, ${y}px) scale(1.02)`;
    const next = aim(moved.clientX, moved.clientY, row);
    if (next === over) return;
    over?.classList?.remove('over');
    over = next;
    over?.classList?.add('over');
  };
  const end = async dropped => {
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onCancel);
    removeEventListener('keydown', onKey, true);
    if (!card) return;
    const swallow = click => { click.stopPropagation(); click.preventDefault(); };
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, true), 50);
    over?.classList?.remove('over');
    if (dropped && over && drop(over, { x: from.x + x, y: from.y + y }) !== false) {
      card.remove();
      return row.classList.remove('held');
    }
    const home = row.getBoundingClientRect();
    await move(card, [{ transform: card.style.transform }, { transform: `translate(${home.left - at.left}px, ${home.top - at.top}px)` }], smooth).finished.catch(() => {});
    card.remove();
    row.classList.remove('held');
  };
  const onUp = () => end(true), onCancel = () => end(false);
  const onKey = key => { if (key.key === 'Escape') { key.stopPropagation(); end(false); } };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onCancel);
  addEventListener('keydown', onKey, true);
}
