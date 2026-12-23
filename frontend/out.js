import * as planner from './planner.js';
import * as backend from './backend.js';
import { read } from './marks.js';
import { toHtml } from './html.js';
import { drawMaths } from './maths.js';
import { total, bars, WAYS } from './sums.js';
import { make } from './page.js';
import { nameOf, short } from './names.js';

const LOOK = 'body{max-width:760px;margin:40px auto;padding:0 24px;font:16px/1.6 -apple-system,"Segoe UI",system-ui,sans-serif;color:#1c1c22;background:#fff}h1{font-size:30px;line-height:1.2}h2{font-size:22px;margin:1.6em 0 .4em}h3{font-size:18px;margin:1.4em 0 .3em}img{max-width:100%;border-radius:8px}table{border-collapse:collapse;margin:1em 0}td,th{border:1px solid #cfcfd6;padding:6px 11px;text-align:left}tfoot td{font-weight:600;background:#f4f4f7}blockquote{margin:1em 0;padding:2px 0 2px 16px;border-left:3px solid #b9b9c4;color:#4a4a55}pre{padding:13px 15px;border-radius:8px;background:#f4f4f7;overflow-x:auto}code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.92em}mark{background:#ffe89a}hr{border:0;border-top:1px solid #cfcfd6;margin:2em 0}a{color:#2456c8}';
const safe = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const draw = (tex, wide) => drawMaths(tex, wide).outerHTML;
export const foot = part => part.totals.some(Boolean) && part.totals.map((way, column) => way ? `${WAYS[way]} ${(total(part, column, way) ?? '').toLocaleString()}` : '');
export function chart(part) {
  const list = bars(part), most = Math.max(...list.map(entry => Math.abs(entry.amount)), 0) || 1;
  return list.length ? `<svg viewBox="0 0 640 ${list.length * 28 + 6}" width="640" role="img" fill="currentColor" stroke="none" font-family="inherit" font-size="14">${list.map(({ name, amount }, n) => { const wide = Math.max(2, Math.abs(amount) / most * 380); return `<text x="162" y="${n * 28 + 20}" text-anchor="end">${safe(short(name, 22))}</text><rect x="172" y="${n * 28 + 7}" width="${wide.toFixed(1)}" height="17" rx="4" fill="#3d6fd1"/><text x="${(180 + wide).toFixed(1)}" y="${n * 28 + 20}">${amount.toLocaleString()}</text>`; }).join('')}</svg>` : '';
}
const inlines = part => part.inline ? [part.inline] : part.type === 'table' ? [...part.heads, ...part.rows.flat()] : [];
const picturesOf = blocks => [...new Set(blocks.flatMap(part => part.type === 'picture' ? [part.src] : inlines(part).flat().filter(piece => piece.kind === 'picture').map(piece => piece.src)))].filter(path => !/^https?:/.test(path));
const reader = file => new Promise((done, failed) => { const way = new FileReader(); way.onload = () => done(way.result); way.onerror = failed; way.readAsDataURL(file); });

async function whole(path) {
  const from = backend.picture(path);
  if (/^data:/.test(from)) return from;
  try { return await reader(await (await fetch(from)).blob()); } catch { return path; }
}

export async function webPage(note) {
  const blocks = read(note.text), pictures = new Map(await Promise.all(picturesOf(blocks).map(async path => [path, await whole(path)])));
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${safe(nameOf(note))}</title>\n<style>${LOOK}</style>\n</head>\n<body>\n<h1>${safe(nameOf(note))}</h1>\n${toHtml(blocks, { picture: path => pictures.get(path) ?? path, draw, foot, chart })}\n</body>\n</html>\n`;
}

export function saver({ toast }) {
  const problem = error => toast(error.message);
  function print(note) {
    const area = make('template');
    area.innerHTML = toHtml(read(note.text), { picture: backend.picture, draw, foot, chart });
    return lay(nameOf(note), area.content);
  }
  function picture(name, { body, width, height }) {
    const wide = width > height * 1.15, [most, tall] = wide ? [850, 540] : [600, 780], size = Math.min(1.25, most / width, tall / height);
    body.style.transform = `scale(${size})`;
    return lay(name, make('div', { class: 'one-page', style: `width:${width * size}px;height:${height * size}px` }, body), wide);
  }
  async function lay(name, inside, wide = false) {
    document.querySelector('#paper')?.remove();
    const paper = make('article', { id: 'paper', class: wide ? 'sideways' : undefined }, make('h1', {}, name));
    paper.append(inside);
    document.body.append(paper);
    await Promise.all([...paper.querySelectorAll('img')].map(image => image.decode().catch(() => {})));
    const title = document.title;
    document.title = name;
    await backend.print(name, wide).catch(problem);
    setTimeout(() => { document.title = title; }, 1500);
  }
  async function save(note, kind) {
    const name = await backend.saveNote(note.id, kind, kind === 'page' ? await webPage(note) : '').catch(problem);
    if (name) toast(`Saved “${short(name, 34)}”`, 'Show it', () => backend.showSaved().catch(problem));
  }
  async function everything(button) {
    button.disabled = true;
    const saved = await backend.saveAll().catch(problem);
    button.disabled = false;
    if (saved?.path) toast(`Saved ${saved.notes} ${saved.notes === 1 ? 'note' : 'notes'}, your tasks and your charts in one zip file`, 'Show it', () => backend.showSaved().catch(problem));
  }
  return { print, picture, save, everything };
}
