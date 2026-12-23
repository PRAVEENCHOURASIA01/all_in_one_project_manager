import { block, words, tidy, plain, lengthOf, isText, isList, count, encodePath, BOLD, ITALIC, UNDER, STRIKE, MARK, CODE } from './marks.js';

const TAGS = { B: BOLD, STRONG: BOLD, I: ITALIC, EM: ITALIC, CITE: ITALIC, U: UNDER, INS: UNDER, S: STRIKE, STRIKE, DEL: STRIKE, MARK, CODE, KBD: CODE, TT: CODE };
const PLACES = new Set('P DIV H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE HR TABLE SECTION ARTICLE HEADER FOOTER MAIN FIGURE FIGCAPTION DL DT DD DETAILS SUMMARY ADDRESS ASIDE NAV BODY'.split(' '));
const SKIP = new Set('SCRIPT STYLE HEAD TITLE META LINK TEMPLATE NOSCRIPT IFRAME OBJECT SVG BUTTON SELECT TEXTAREA'.split(' '));

export function styleOf(element, style) {
  const looks = element.style, weight = looks?.fontWeight;
  let made = style | (element.tagName === 'B' && /^(?:normal|400)$/.test(weight) ? 0 : TAGS[element.tagName] ?? 0);
  if (/^(?:bold|[6-9]00)$/.test(weight)) made |= BOLD;
  if (looks?.fontStyle === 'italic') made |= ITALIC;
  if (/underline/.test(looks?.textDecoration) && element.tagName !== 'A') made |= UNDER;
  if (/line-through/.test(looks?.textDecoration)) made |= STRIKE;
  return made;
}

export function fromHtml(html, nearby) {
  const page = new DOMParser().parseFromString(html, 'text/html'), out = [];
  let line = [], kind = { type: 'p' };
  const end = always => { const inline = trim(line); line = []; if (!inline.length && !always) return; const { type, ...more } = kind; out.push(block(type, { ...more, inline })); if (isList(kind)) kind = { type: 'p', depth: kind.depth + 1 }; };
  const inside = (element, style, href, keep) => { for (const child of element.childNodes) walk(child, style, href, keep); };

  function walk(node, style = 0, href = '', keep = false) {
    if (node.nodeType === 3) { const text = keep ? node.data : node.data.replace(/[\s\u00a0]+/g, ' '); if (text) line.push(words(text, style, href)); return; }
    if (node.nodeType !== 1 || SKIP.has(node.tagName.toUpperCase())) return;
    const tag = node.tagName;
    if (tag === 'BR') return kind.type === 'p' && !kind.depth ? end(true) : line.push(words(' ', 0, ''));
    if (tag === 'INPUT') { if (node.type === 'checkbox' && isList(kind)) kind = { ...kind, type: 'check', done: node.checked || node.hasAttribute('checked') }; return; }
    if (tag === 'IMG') { const src = node.getAttribute('src') ?? '', alt = node.getAttribute('alt') ?? ''; if (/^data:image\//.test(src) || nearby && src && !/^\w+:/.test(src)) { end(); out.push(block('picture', { src: /^data:/.test(src) ? src : decodeURI(src), alt, width: 0 })); } else if (/^https?:/.test(src)) line.push(words(alt || 'picture', style, src)); return; }
    if (tag === 'A') { const to = node.getAttribute('href') ?? ''; return inside(node, style, /^(?:https?:|mailto:)/i.test(to) ? to : '', keep); }
    if (tag === 'HR') { end(); out.push(block('line')); return; }
    if (tag === 'TABLE') return end(), table(node);
    if (tag === 'PRE') { end(); const text = node.textContent.replace(/\n$/, ''), lang = /language-(\w+)/.exec(node.innerHTML)?.[1] ?? ''; out.push(block('code', { lang, inline: tidy([words(text)]) })); return; }
    if (!PLACES.has(tag)) return inside(node, styleOf(node, style), href, keep);
    end();
    const before = kind;
    if (/^H\d$/.test(tag)) kind = { type: 'head', level: Math.min(3, Number(tag[1])) };
    else if (tag === 'BLOCKQUOTE') kind = { type: 'quote' };
    else if (tag === 'LI') { let depth = -1; for (let up = node.parentElement; up; up = up.parentElement) if (up.tagName === 'UL' || up.tagName === 'OL') depth++; kind = { type: node.parentElement?.tagName === 'OL' ? 'number' : 'bullet', depth: Math.max(0, depth), done: false }; if (node.getAttribute('role') === 'checkbox') kind = { ...kind, type: 'check', done: node.getAttribute('aria-checked') === 'true' }; }
    inside(node, /^H\d$/.test(tag) ? 0 : styleOf(node, style), href, keep);
    end();
    kind = before;
  }

  function table(element) {
    const list = [...element.querySelectorAll('tr')].map(row => [...row.querySelectorAll('th, td')].map(cell => { const kept = line; line = []; inside(cell, 0, '', false); const inline = trim(line); line = kept; return inline; })).filter(row => row.length);
    if (!list.length) return;
    const wide = Math.max(...list.map(row => row.length)), full = list.map(row => Array.from({ length: wide }, (_, n) => row[n] ?? []));
    out.push(block('table', { heads: full[0].map(cell => cell.map(piece => piece.kind ? piece : words(piece.text, piece.style & ~BOLD, piece.href))), rows: full.slice(1), aligns: full[0].map(() => ''), totals: full[0].map(() => ''), chart: -1 }));
  }

  inside(page.body, 0, '');
  end();
  while (out.length > 1 && isText(out[0]) && !lengthOf(out[0].inline)) out.shift();
  while (out.length > 1 && isText(out.at(-1)) && !lengthOf(out.at(-1).inline)) out.pop();
  return out.filter((part, n) => !(part.type === 'p' && !lengthOf(part.inline) && out[n - 1]?.type === 'p' && !lengthOf(out[n - 1].inline)));
}

function trim(line) {
  const out = tidy(line);
  while (out.length && !out[0].kind && !(out[0].text = out[0].text.trimStart())) out.shift();
  while (out.length && !out.at(-1).kind && !(out.at(-1).text = out.at(-1).text.trimEnd())) out.pop();
  return tidy(out);
}

const safe = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const WRAPS = [[CODE, 'code'], [MARK, 'mark'], [STRIKE, 's'], [UNDER, 'u'], [ITALIC, 'em'], [BOLD, 'strong']];
export const inlineHtml = (inline, { draw, picture } = {}) => inline.map(piece => {
  if (piece.kind === 'note') return `<em>${safe(piece.shown || piece.to)}</em>`;
  if (piece.kind === 'maths') return draw?.(piece.tex, false) ?? `<code>${safe(piece.tex)}</code>`;
  if (piece.kind === 'picture') return draw ? `<img src="${safe(picture(piece.src))}" alt="${safe(piece.alt)}">` : safe(piece.alt);
  const text = WRAPS.reduce((out, [bit, tag]) => piece.style & bit ? `<${tag}>${out}</${tag}>` : out, safe(piece.text).replaceAll('\n', '<br>'));
  return piece.href ? `<a href="${safe(piece.href)}">${text}</a>` : text;
}).join('');

export function toHtml(blocks, { picture = path => encodePath(path), draw, foot, chart } = {}) {
  let out = '', open = [];
  const tools = { draw, picture };
  const shut = to => { while (open.length > to) out += `</li></${open.pop()}>`; };
  const row = (cells, tag) => `<tr>${cells.map(cell => `<${tag}>${inlineHtml(cell, tools)}</${tag}>`).join('')}</tr>`;
  for (const part of blocks) {
    if (isList(part)) {
      const tag = part.type === 'number' ? 'ol' : 'ul', deep = Math.min(part.depth, open.length);
      if (open.length > deep + 1) shut(deep + 1);
      if (open.length === deep + 1 && open[deep] !== tag) shut(deep);
      const item = part.type === 'check' ? '<li style="list-style:none">' : '<li>';
      out += open.length === deep + 1 ? `</li>${item}` : `<${tag}>${item}`;
      if (open.length < deep + 1) open.push(tag);
      out += `${part.type === 'check' ? part.done ? '☑ ' : '☐ ' : ''}${inlineHtml(part.inline, tools)}`;
      continue;
    }
    shut(0);
    if (part.type === 'head') out += `<h${Math.min(6, part.level)}>${inlineHtml(part.inline, tools)}</h${Math.min(6, part.level)}>`;
    else if (part.type === 'quote') out += `<blockquote>${inlineHtml(part.inline, tools)}</blockquote>`;
    else if (part.type === 'code') out += `<pre><code>${safe(plain(part.inline))}</code></pre>`;
    else if (part.type === 'line') out += '<hr>';
    else if (part.type === 'maths') out += draw?.(part.tex, true) ?? `<pre>${safe(part.tex)}</pre>`;
    else if (part.type === 'picture') out += `<p><img src="${safe(picture(part.src))}" alt="${safe(part.alt)}"${part.width ? ` width="${part.width}"` : ''}></p>`;
    else if (part.type === 'table') out += `<table border="1" cellspacing="0" cellpadding="6"><thead>${row(part.heads, 'th')}</thead><tbody>${part.rows.map(cells => row(cells, 'td')).join('')}</tbody>${foot?.(part) ? `<tfoot><tr>${foot(part).map(text => `<td>${safe(text)}</td>`).join('')}</tr></tfoot>` : ''}</table>${chart?.(part) ?? ''}`;
    else out += lengthOf(part.inline) ? `<p>${inlineHtml(part.inline, tools)}</p>` : '<p><br></p>';
  }
  shut(0);
  return out;
}

export function toPlain(blocks) {
  const numbers = count(blocks);
  return blocks.map(part => {
    const pad = '   '.repeat(part.depth ?? 0);
    if (part.type === 'table') return [part.heads, ...part.rows].map(row => row.map(plain).join('\t')).join('\n');
    if (part.type === 'maths') return part.tex;
    if (part.type === 'line') return '—————';
    if (part.type === 'picture') return part.alt;
    return pad + ({ bullet: '• ', check: part.done ? '☑ ' : '☐ ', number: `${numbers.get(part.id)}. ` }[part.type] ?? '') + plain(part.inline);
  }).join('\n');
}
