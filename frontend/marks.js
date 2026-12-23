export const BOLD = 1, ITALIC = 2, UNDER = 4, STRIKE = 8, MARK = 16, CODE = 32;
export const ATOM = '\ufffc';

export const words = (text, style = 0, href = '') => ({ text, style, href });
export const noteLink = (to, shown = '', part = '') => ({ kind: 'note', to, part, shown });
export const maths = tex => ({ kind: 'maths', tex });
export const picture = (src, alt = '') => ({ kind: 'picture', src, alt });

const sizeOfPiece = piece => piece.kind ? 1 : piece.text.length;
export const lengthOf = inline => inline.reduce((sum, piece) => sum + sizeOfPiece(piece), 0);
export const plain = inline => inline.map(p => p.kind === 'note' ? p.shown || p.to || p.part : p.kind === 'maths' ? p.tex : p.kind === 'picture' ? p.alt : p.text).join('');
export const flat = inline => inline.map(p => p.kind ? ATOM : p.text).join('');

export function tidy(inline) {
  const out = [];
  for (const piece of inline) {
    const last = out.at(-1);
    if (piece.kind) out.push(piece);
    else if (!piece.text) continue;
    else if (last && !last.kind && last.style === piece.style && last.href === piece.href) out[out.length - 1] = words(last.text + piece.text, piece.style, piece.href);
    else out.push(words(piece.text, piece.style, piece.href));
  }
  return out;
}

export function cut(inline, from = 0, to = Infinity) {
  const out = [];
  let at = 0;
  for (const piece of inline) {
    const size = sizeOfPiece(piece), start = Math.max(0, from - at), end = Math.min(size, to - at);
    if (end > start) out.push(piece.kind ? piece : words(piece.text.slice(start, end), piece.style, piece.href));
    at += size;
  }
  return out;
}

export const sew = (...parts) => tidy(parts.flat());
export const dress = (inline, from, to, change) => sew(cut(inline, 0, from), cut(inline, from, to).map(piece => piece.kind ? piece : { ...piece, ...change(piece) }), cut(inline, to));
export const wears = (inline, from, to, bit) => { const some = cut(inline, from, to).filter(piece => !piece.kind && piece.text.trim()); return some.length > 0 && some.every(piece => piece.style & bit); };
export const pieceAt = (inline, at) => { let sum = 0; for (const piece of inline) { sum += sizeOfPiece(piece); if (at <= sum && at > sum - sizeOfPiece(piece)) return piece; } };

const PUNCTUATION = /[!-/:-@[-`{-~]/, WORD = /[\p{L}\p{N}_]/u, SPACE = /\s/;
const isWord = c => c !== undefined && WORD.test(c), isGap = c => c === undefined || SPACE.test(c);
const SIGNS = [['***', BOLD | ITALIC], ['___', BOLD | ITALIC], ['**', BOLD], ['__', BOLD], ['~~', STRIKE], ['==', MARK], ['*', ITALIC], ['_', ITALIC]];
const TAGS = { u: UNDER, b: BOLD, strong: BOLD, i: ITALIC, em: ITALIC, s: STRIKE, del: STRIKE, mark: MARK };
const LINK = /^\[((?:\\.|[^[\]\\])*)\]\(\s*(<[^<>]*>|(?:\\.|[^\s()\\]|\([^\s()]*\))*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/;
const PICTURE = /^!\[((?:\\.|[^[\]\\])*)\]\(\s*(<[^<>]*>|(?:\\.|[^\s()\\]|\([^\s()]*\))*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/;
const NOTE = /^\[\[([^[\]|#]*)(?:#([^[\]|]*))?(?:\|([^[\]]*))?\]\]/;
const WEB = /^https?:\/\/[^\s<>[\]"'`]+/i;

const runAt = (source, at) => { let end = at; while (source[end] === source[at]) end++; return end - at; };
function endOfCode(source, from, size) {
  for (let i = source.indexOf('`', from); i >= 0; i = source.indexOf('`', i)) { const run = runAt(source, i); if (run === size) return i; i += run; }
  return -1;
}
function endOfMaths(source, from) {
  if (isGap(source[from]) || source[from] === '$') return -1;
  for (let i = from; i < source.length; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === '$' && !isGap(source[i - 1]) && !/\d/.test(source[i + 1] ?? '')) return i;
  }
  return -1;
}
const unwrap = url => url.startsWith('<') ? url.slice(1, -1) : url;
export const decode = path => { try { return decodeURIComponent(path); } catch { return path; } };

export function webIn(text) {
  let [url] = WEB.exec(text) ?? [''];
  while (/[.,;:!?*_~]$/.test(url) || url.endsWith(')') && url.split('(').length < url.split(')').length) url = url.slice(0, -1);
  return url.length > 10 ? url : '';
}

function closes(source, from, mark) {
  const c = mark[0];
  for (let i = from; i < source.length; i++) {
    const at = source[i];
    if (at === '\\') { i++; continue; }
    if (at === '`') { const run = runAt(source, i), end = endOfCode(source, i + run, run); i = (end < 0 ? i : end) + run - 1; continue; }
    if (at === '$') { const end = endOfMaths(source, i + 1); if (end >= 0) i = end; continue; }
    if (at === '[' && source[i + 1] === '[') { const end = source.indexOf(']]', i + 2); if (end >= 0) i = end + 1; continue; }
    if (at !== c) continue;
    const run = runAt(source, i), before = source[i - 1], after = source[i + run];
    const canClose = i > from && !isGap(before) && (c !== '_' || !isWord(after)), canOpen = !isGap(after) && (c !== '_' || !isWord(before));
    if (c === '~' || c === '=') { if (run >= 2 && canClose) return i; i += run - 1; continue; }
    if (mark.length === 1) {
      if (run % 2 && canClose) return i;
      const end = run === 2 && canOpen ? closes(source, i + 2, c + c) : -1;
      i = end < 0 ? i + run - 1 : end + 1;
    } else if (mark.length === 2) {
      if (run >= 2 && canClose) return i;
      const end = run === 1 && canOpen ? closes(source, i + 1, c) : -1;
      i = end < 0 ? i + run - 1 : end;
    } else {
      if (run >= 3 && canClose) return i;
      i += run - 1;
    }
  }
  return -1;
}

function scan(source, style, href) {
  const out = [];
  let text = '', i = 0;
  const add = (pieces, to) => { if (text) out.push(words(text, style, href)); text = ''; out.push(...pieces); i = to; };
  scanning: while (i < source.length) {
    const c = source[i], next = source[i + 1];
    if (c === '\\' && next !== undefined && PUNCTUATION.test(next)) { text += next; i += 2; continue; }
    if (c === '`') {
      const run = runAt(source, i), end = endOfCode(source, i + run, run);
      if (end < 0) { text += source.slice(i, i + run); i += run; continue; }
      const inside = source.slice(i + run, end);
      add([words(/^ .*[^ ].* $/.test(inside) || run > 1 && /^ .* $/.test(inside) ? inside.slice(1, -1) : inside, style | CODE, href)], end + run);
      continue;
    }
    if (c === '$') {
      const end = endOfMaths(source, i + 1);
      if (end >= 0) { add([maths(source.slice(i + 1, end))], end + 1); continue; }
    }
    if (c === '[') {
      const note = NOTE.exec(source.slice(i));
      if (note && (note[1].trim() || note[2])) { add([noteLink(note[1].trim(), note[3] ?? '', note[2] ?? '')], i + note[0].length); continue; }
      const link = !href && LINK.exec(source.slice(i));
      if (link && link[1] && link[2]) { add(scan(link[1], style, unwrap(link[2])), i + link[0].length); continue; }
    }
    if (c === '!' && next === '[') {
      const found = PICTURE.exec(source.slice(i));
      if (found && found[2]) { add([picture(decode(unwrap(found[2])), found[1])], i + found[0].length); continue; }
    }
    if (c === '<') {
      const tag = /^<(u|b|strong|i|em|s|del|mark)>/i.exec(source.slice(i)), end = tag ? source.toLowerCase().indexOf(`</${tag[1].toLowerCase()}>`, i) : -1, web = !href && /^<(https?:\/\/[^\s<>]+)>/i.exec(source.slice(i)), turn = /^<br\s*\/?>/i.exec(source.slice(i));
      if (end > i + tag?.[0].length) { add(scan(source.slice(i + tag[0].length, end), style | TAGS[tag[1].toLowerCase()], href), end + tag[0].length + 1); continue; }
      if (web) { add([words(web[1], style, web[1])], i + web[0].length); continue; }
      if (turn) { text += '\n'; i += turn[0].length; continue; }
    }
    if (!href && (c === 'h' || c === 'H') && !isWord(source[i - 1])) {
      const url = webIn(source.slice(i));
      if (url) { add([words(url, style, url)], i + url.length); continue; }
    }
    if ('*_~='.includes(c)) {
      for (const [mark, bit] of SIGNS) {
        if (!source.startsWith(mark, i) || isGap(source[i + mark.length]) || c === '_' && isWord(source[i - 1])) continue;
        const end = closes(source, i + mark.length, mark);
        if (end < 0) continue;
        add(scan(source.slice(i + mark.length, end), style | bit, href), end + mark.length);
        continue scanning;
      }
      const run = runAt(source, i);
      text += source.slice(i, i + run);
      i += run;
      continue;
    }
    text += c;
    i++;
  }
  if (text) out.push(words(text, style, href));
  return out;
}
export const readInline = source => tidy(scan(source, 0, ''));

const isBare = piece => piece.href && piece.href === piece.text && webIn(piece.text) === piece.text;
function clean(inline) {
  const letters = tidy(inline).flatMap(piece => piece.kind ? [piece] : [...piece.text].map(c => words(c, piece.style, piece.href)));
  for (const bit of [BOLD, ITALIC, UNDER, STRIKE, MARK]) {
    for (let i = 0; i < letters.length;) {
      if (letters[i].kind || !(letters[i].style & bit)) { i++; continue; }
      let end = i;
      while (end < letters.length && (letters[end].kind || letters[end].style & bit && letters[end].href === letters[i].href)) end++;
      while (end > i && letters[end - 1].kind) end--;
      const gap = n => !letters[n].kind && SPACE.test(letters[n].text) && !(letters[n].style & CODE);
      for (let n = i; n < end && gap(n); n++) letters[n].style &= ~bit;
      for (let n = end - 1; n >= i && gap(n); n--) letters[n].style &= ~bit;
      i = end;
    }
  }
  return tidy(letters);
}

const noteText = p => `[[${p.to}${p.part ? `#${p.part}` : ''}${p.shown ? `|${p.shown}` : ''}]]`;
export const encodePath = path => /^(?:https?|data):/i.test(path) ? path : path.split('/').map(part => encodeURIComponent(part).replace(/[()]/g, c => c === '(' ? '%28' : '%29').replace(/%(?:2C|40|26|3D|2B|24)/g, decodeURIComponent)).join('/');
const ESCAPED = /[\\`*_~=[\]$<]/g;

function styled(pieces, italic, careful) {
  const signs = { [BOLD]: italic === '<' ? ['<b>', '</b>'] : ['**', '**'], [ITALIC]: italic === '<' ? ['<i>', '</i>'] : [italic, italic], [STRIKE]: ['~~', '~~'], [MARK]: ['==', '=='], [UNDER]: ['<u>', '</u>'] };
  const open = [];
  let out = '';
  const has = (n, bit) => n < pieces.length && (pieces[n].kind ? n > 0 && n < pieces.length - 1 && has(n + 1, bit) : (pieces[n].style & bit) !== 0);
  pieces.forEach((piece, n) => {
    const wants = bit => has(n, bit) || piece.kind && open.includes(bit) && has(n + 1, bit);
    while (open.some(bit => !wants(bit))) out += signs[open.pop()][1];
    if (!piece.kind) {
      const far = bit => { let end = n; while (has(end, bit)) end++; return end; };
      const fresh = [UNDER, MARK, STRIKE, BOLD, ITALIC].filter(bit => piece.style & bit && !open.includes(bit)).sort((a, b) => far(b) - far(a));
      for (const bit of fresh) { open.push(bit); out += signs[bit][0]; }
    }
    if (piece.kind === 'note') out += noteText(piece);
    else if (piece.kind === 'maths') out += `$${piece.tex}$`;
    else if (piece.kind === 'picture') out += `![${piece.alt}](${encodePath(piece.src)})`;
    else if (piece.style & CODE) {
      const fence = '`'.repeat(Math.max(0, ...[...piece.text.matchAll(/`+/g)].map(m => m[0].length)) + 1), room = /^`|`$|^ .*[^ ].* $/.test(piece.text) ? ' ' : '';
      out += fence + room + piece.text + room + fence;
    } else out += (careful && !isBare(piece) ? piece.text.replace(ESCAPED, '\\$&') : piece.text).replaceAll('\n', '<br>');
  });
  while (open.length) out += signs[open.pop()][1];
  return out;
}

function put(inline, italic, careful) {
  let out = '';
  for (let i = 0; i < inline.length;) {
    const { href } = inline[i], linked = href && !isBare(inline[i]);
    let end = i + 1;
    while (end < inline.length && (linked ? inline[end].href === href : !inline[end].href || isBare(inline[end]))) end++;
    const part = styled(inline.slice(i, end), italic, careful);
    out += linked ? `[${part}](${href})` : part;
    i = end;
  }
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function writeInline(inline) {
  const wanted = clean(inline);
  for (const careful of [false, true]) for (const italic of ['*', '_', '<']) {
    const out = put(wanted, italic, careful);
    if (same(readInline(out), wanted)) return out;
  }
  return put(wanted, '*', true);
}

let last = 0;
export const newId = () => `b${++last}`;
export const block = (type = 'p', more = {}) => ({ id: newId(), type, depth: 0, inline: [], ...more });
export const change = (from, what) => { const { raw, ...kept } = from; return { ...kept, ...what }; };
export const SOLID = ['table', 'picture', 'line', 'maths'];
export const isText = part => !SOLID.includes(part.type);
export const LISTS = ['bullet', 'number', 'check'];
export const isList = part => LISTS.includes(part.type);

const SPLIT = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const wide = space => [...space].reduce((sum, c) => sum + (c === '\t' ? 4 : 1), 0);

function cells(line) {
  const out = [''];
  let text = line.trim(), code = 0;
  if (text.startsWith('|')) text = text.slice(1);
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '|') { out[out.length - 1] += '|'; i++; continue; }
    if (text[i] === '\\') { out[out.length - 1] += text[i] + (text[++i] ?? ''); continue; }
    if (text[i] === '`') { const run = runAt(text, i); if (!code && endOfCode(text, i + run, run) >= 0) code = run; else if (code === run) code = 0; out[out.length - 1] += '`'.repeat(run); i += run - 1; continue; }
    if (text[i] === '|' && !code) { if (text.slice(i + 1).trim() || i < text.length - 1) out.push(''); continue; }
    out[out.length - 1] += text[i];
  }
  return out.map(cell => cell.trim());
}
const ALIGN = { ':-': 'left', '-:': 'right', '::': 'center' };
const TABLE = /^<!-- table(?: total=([\w,]*))?(?: chart=(\d+))? -->\s*$/;

function readTable(lines, at) {
  if (!lines[at].includes('|') || !SPLIT.test(lines[at + 1] ?? '') || !lines[at + 1].includes('-') || !(lines[at + 1].includes('|') || lines[at].trim().startsWith('|'))) return;
  const heads = cells(lines[at]).map(readInline), marks = cells(lines[at + 1]);
  if (marks.length !== heads.length) return;
  let end = at + 2;
  const rows = [];
  while (end < lines.length && lines[end].includes('|') && lines[end].trim()) {
    const row = cells(lines[end]).map(readInline).slice(0, heads.length);
    while (row.length < heads.length) row.push([]);
    rows.push(row);
    end++;
  }
  const about = TABLE.exec(lines[end] ?? ''), totals = (about?.[1] ?? '').split(',');
  if (about) end++;
  if (end < lines.length - 1 && !lines[end].trim()) end++;
  return { end, part: { heads, rows, aligns: marks.map(mark => ALIGN[`${mark.startsWith(':') ? ':' : ''}${mark.endsWith(':') ? mark.startsWith(':') ? ':' : '-:' : mark.startsWith(':') ? '-' : ''}`] ?? ''), totals: heads.map((_, n) => totals[n] ?? ''), chart: about?.[2] ? Number(about[2]) : -1 } };
}

export function read(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'), out = [];
  let deep = [];
  const add = (type, more, from, to) => out.push(block(type, { ...more, raw: lines.slice(from, to).join('\n') }));
  const depthOf = space => { const width = wide(space); while (deep.length && width < deep.at(-1)) deep.pop(); if (!deep.length || width > deep.at(-1)) deep.push(width); return deep.length - 1; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let found;
    if ((found = /^(\s*)(```+|~~~+)\s*([^`]*)$/.exec(line))) {
      const end = lines.findIndex((other, n) => n > i && other.trim().startsWith(found[2]) && !other.trim().slice(found[2].length).trim());
      if (end > 0) { const pad = found[1].length; add('code', { lang: found[3].trim(), inline: tidy([words(lines.slice(i + 1, end).map(l => l.slice(0, pad).trim() ? l : l.slice(pad)).join('\n'))]) }, i, end + 1); i = end; deep = []; continue; }
    }
    if (line.trim() === '$$') {
      const end = lines.findIndex((other, n) => n > i && other.trim() === '$$');
      if (end > 0) { add('maths', { tex: lines.slice(i + 1, end).join('\n') }, i, end + 1); i = end; deep = []; continue; }
    }
    if ((found = /^\s*\$\$(.+)\$\$\s*$/.exec(line)) && !found[1].includes('$$')) { add('maths', { tex: found[1].trim() }, i, i + 1); deep = []; continue; }
    const table = readTable(lines, i);
    if (table) { add('table', table.part, i, table.end); i = table.end - 1; deep = []; continue; }
    if ((found = /^(#{1,6})\s(.*)$/.exec(line))) { add('head', { level: found[1].length, inline: readInline(found[2].trim().replace(/\s+#+$/, '')) }, i, i + 1); deep = []; continue; }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) { add('line', {}, i, i + 1); deep = []; continue; }
    if ((found = /^(\s*)[-*+]\s+\[([ xX])\](?:\s+(.*)|\s*)$/.exec(line))) { add('check', { depth: depthOf(found[1]), done: found[2] !== ' ', inline: readInline(found[3] ?? '') }, i, i + 1); continue; }
    if ((found = /^(\s*)[-*+•]\s(.*)$/.exec(line))) { add('bullet', { depth: depthOf(found[1]), inline: readInline(found[2].trim()) }, i, i + 1); continue; }
    if ((found = /^(\s*)(\d{1,9})[.)]\s(.*)$/.exec(line))) { add('number', { depth: depthOf(found[1]), from: Number(found[2]), inline: readInline(found[3].trim()) }, i, i + 1); continue; }
    if ((found = /^>\s?(.*)$/.exec(line))) { add('quote', { inline: readInline(found[1]) }, i, i + 1); deep = []; continue; }
    if ((found = PICTURE.exec(line.trim())) && found[0] === line.trim() && found[2]) { const [, alt, width] = /^(.*?)(?:\|(\d+))?$/.exec(found[1]); add('picture', { src: decode(unwrap(found[2])), alt, width: Number(width ?? 0) }, i, i + 1); deep = []; continue; }
    if ((found = /^\s*!\[\[([^[\]|]+\.(?:png|jpe?g|gif|webp|svg|avif|bmp|heic))(?:\|(\d+))?\]\]\s*$/i.exec(line))) { add('picture', { src: found[1], alt: '', width: Number(found[2] ?? 0) }, i, i + 1); deep = []; continue; }
    const space = /^\s*/.exec(line)[0], width = wide(space);
    if (line.trim() && width && deep.length) { add('p', { depth: deep.filter(at => at < width).length, inline: readInline(line.trim()) }, i, i + 1); continue; }
    if (!width || line.trim()) deep = [];
    add('p', { inline: readInline(line.trimEnd()) }, i, i + 1);
  }
  return out;
}

export function count(blocks) {
  const at = [], out = new Map();
  for (const part of blocks) {
    const depth = part.depth ?? 0;
    if (part.type === 'number') { at.length = depth + 1; at[depth] = at[depth] === undefined ? part.from ?? 1 : at[depth] + 1; out.set(part.id, at[depth]); }
    else if (isList(part)) at.length = Math.min(at.length, depth);
    else if (!(part.type === 'p' && depth)) at.length = 0;
  }
  return out;
}

const guard = text => { const [first] = read(text); return first.type === 'p' && read(text).length === 1 ? text : text.replace(/^(\s*)(\d+)([.)])/, '$1$2\\$3').replace(/^(\s*)(?=[^\s\d\\])/, '$1\\'); };
const cell = inline => writeInline(inline).replaceAll('|', '\\|') || ' ';
const row = list => `| ${list.join(' | ')} |`;

function lineOf(part, before, n) {
  const pad = '    '.repeat(part.depth ?? 0), text = part.inline && part.type !== 'code' ? writeInline(part.inline) : '';
  switch (part.type) {
    case 'head': return `${'#'.repeat(part.level)} ${text}`;
    case 'bullet': return `${pad}- ${text}`;
    case 'check': return `${pad}- [${part.done ? 'x' : ' '}] ${text}`;
    case 'number': return `${pad}${n}. ${text}`;
    case 'quote': return `> ${text}`;
    case 'line': return before?.trim() ? '***' : '---';
    case 'maths': return `$$\n${part.tex}\n$$`;
    case 'picture': return `![${part.alt}${part.width ? `|${part.width}` : ''}](${encodePath(part.src)})`;
    case 'code': { const inside = plain(part.inline), fence = '`'.repeat(Math.max(3, ...[...inside.matchAll(/`+/g)].map(m => m[0].length + 1))); return `${fence}${part.lang ?? ''}\n${inside}\n${fence}`; }
    case 'table': {
      const about = part.totals.some(Boolean) || part.chart >= 0 ? `\n<!-- table${part.totals.some(Boolean) ? ` total=${part.totals.join(',')}` : ''}${part.chart >= 0 ? ` chart=${part.chart}` : ''} -->` : '';
      return [row(part.heads.map(cell)), row(part.aligns.map(align => ({ left: ':--', center: ':-:', right: '--:' })[align] ?? '---')), ...part.rows.map(list => row(list.map(cell)))].join('\n') + about;
    }
  }
  return pad ? pad + text : guard(text);
}

export function writeOut(blocks) {
  const numbers = count(blocks), out = [];
  blocks.forEach((part, n) => {
    const number = numbers.get(part.id), before = out.at(-1)?.split('\n').at(-1);
    let text = part.raw;
    if (text === undefined || part.type === 'number' && Number(/\d+/.exec(text)[0]) !== number || part.type === 'line' && text.trim().startsWith('-') && before?.trim() && blocks[n - 1].raw === undefined) text = lineOf(part, before, number);
    if (part.type === 'table') text = text.replace(/\n\s*$/, '') + (n < blocks.length - 1 ? '\n' : '');
    out.push(text);
  });
  return out.join('\n');
}

export const gist = (text, size = 60) => { for (const line of text.split('\n')) { if (!line.trim() || /^\s*(?:```|\$\$|<!--|\|?\s*:?-{3})/.test(line)) continue; const [first] = /^\s*\|/.test(line) ? [{ inline: readInline(line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim()).filter(Boolean).join(', ')) }] : read(line), told = first.inline ? plain(first.inline) : first.type === 'picture' ? first.alt : ''; if (told.trim()) return told.trim().slice(0, size); } return ''; };
export const readable = text => read(text).map(part => part.type === 'table' ? [part.heads, ...part.rows].map(list => list.map(plain).join(', ')).join('\n') : part.type === 'maths' ? part.tex : part.inline ? plain(part.inline) : part.alt ?? '').join('\n');
