import { block, words, noteLink, picture, read, writeOut, plain, tidy, encodePath, decode } from './marks.js';
import { linkName } from './names.js';

const MOST_ROWS = 200;
const MARK = /\s+[0-9a-f]{32}(?=$|_all$)/i;
const even = path => path.normalize('NFC');
const parts = path => path.split('/');
const last = path => parts(path).at(-1);
const dirOf = path => parts(path).slice(0, -1).join('/');
const without = name => name.replace(/\.[^.]{1,9}$/, '');
const ending = name => /\.([^.]{1,9})$/.exec(name)?.[1].toLowerCase() ?? '';
const tidyName = name => name.replace(MARK, '').replace(/_all$/, '').trim() || 'Untitled';
const simple = name => linkName(name).toLowerCase();

function join(dir, path) {
  const out = dir ? parts(dir) : [];
  for (const step of parts(path)) if (step === '..') out.pop(); else if (step && step !== '.') out.push(step);
  return out.join('/');
}

export function readCsv(text) {
  const rows = [[]], split = (text.split('\n', 1)[0].match(/;/g)?.length ?? 0) > (text.split('\n', 1)[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === split) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(row => row.some(one => one.trim()));
}

function headOf(text) {
  const found = /^---\n([\s\S]*?)\n?---(?:\n|$)/.exec(text);
  if (!found || !/^[\w-]+:/m.test(found[1])) return { head: '', title: '', text };
  const title = /^title:\s*(.*)$/m.exec(found[1])?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ?? '';
  return { head: found[1].split('\n').filter(line => line.trim() && !/^title:/.test(line)).map(line => `${line}\n`).join(''), title, text: text.slice(found[0].length) };
}

function level(pages) {
  let cut = '';
  for (;;) {
    const inside = pages.map(({ path }) => path.slice(cut.length)), top = parts(inside[0] ?? '')[0];
    if (!inside.length || inside.some(path => !path.includes('/') || parts(path)[0] !== top)) return cut;
    cut += `${top}/`;
  }
}

export function turnIn(found, { have = [], days = [], kind = 'files', html } = {}) {
  const pictures = new Map(Object.entries(found.pictures ?? {}).map(([path, kept]) => [even(path), kept])), files = new Map(Object.entries(found.files ?? {}).map(([path, file]) => [even(path), file]));
  let pages = found.pages.map(page => ({ ...page, path: even(page.path) }));
  const whole = new Set(pages.map(page => page.path).filter(path => /_all\.csv$/i.test(path)).map(path => path.replace(/_all(?=\.csv$)/i, '')));
  pages = pages.filter(page => !whole.has(page.path) && !/^index\.html$/i.test(last(page.path)));
  const top = level(pages), fromNotion = kind === 'notion' || pages.some(page => MARK.test(without(last(page.path)))), loose = kind === 'files' ? '' : fromNotion ? 'From Notion' : '';
  const folders = new Set(pages.map(page => dirOf(page.path)).flatMap(dir => parts(dir).map((_, n, all) => all.slice(0, n + 1).join('/')))), taken = new Set(have.map(simple)), held = new Set(days);

  for (const page of pages) {
    const name = last(page.path), type = ending(name), base = tidyName(without(name)), inside = page.path.slice(top.length), steps = parts(inside);
    page.type = type === 'markdown' ? 'md' : type === 'htm' ? 'html' : type;
    page.book = steps.length > 1 ? tidyName(steps[0]) : folders.has(without(page.path)) ? base : loose;
    if (page.type === 'md') {
      Object.assign(page, headOf(page.text));
      const heading = /^\s*#\s+(.+?)\s*#*\s*(?:\n|$)/.exec(page.text), told = heading && plain(read(heading[1])[0].inline ?? []).trim();
      if (heading && told && !page.title && (MARK.test(without(name)) || simple(told) === simple(base))) { page.title = told; page.text = page.text.slice(heading[0].length).replace(/^\n+/, ''); }
      if (!page.title && /^\d{4}-\d{2}-\d{2}$/.test(base) && !Number.isNaN(Date.parse(base)) && !held.has(base)) { page.day = base; page.book = ''; held.add(base); }
    } else if (page.type === 'html') page.title = /<title>([^<]*)<\/title>/i.exec(page.text)?.[1].replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', '\'').trim() ?? '';
    page.title ||= base;
    page.pattern = kind === 'folder' && page.type === 'md' && /^templates$/i.test(steps.length > 1 ? steps[0] : '');
    if (page.pattern) page.book = '';
    if (page.day) continue;
    page.wanted = page.title;
    for (let n = 2; taken.has(simple(page.title)); n++) page.title = `${page.wanted} ${n}`;
    taken.add(simple(page.title));
  }

  const byPath = new Map(pages.map(page => [page.path, page])), byMark = new Map(pages.flatMap(page => { const mark = MARK.exec(without(last(page.path))); return mark ? [[mark[0].trim().toLowerCase(), page]] : []; })), byName = new Map(), byFile = new Map();
  for (const page of [...pages].reverse()) byName.set(simple(tidyName(without(last(page.path)))), page);
  for (const path of [...pictures.keys(), ...files.keys()].reverse()) byFile.set(last(path).toLowerCase(), path);
  const nameOf = page => page.day || linkName(page.title);

  function lead(page, url) {
    if (/^https?:/i.test(url)) { const mark = /^https?:\/\/(?:[\w-]+\.)?notion\.(?:so|site|com)\/\S*?([0-9a-f]{32})(?:[?#]|$)/i.exec(url); return mark && byMark.get(mark[1].toLowerCase()) ? { page: byMark.get(mark[1].toLowerCase()) } : {}; }
    if (/^[a-z][\w+.-]*:|^#|^\//i.test(url)) return {};
    const clean = even(decode(url.replace(/[?#].*$/, ''))), path = join(dirOf(page.path), clean), all = path.replace(/(?=\.csv$)/i, '_all');
    if (byPath.has(path)) return { page: byPath.get(path) };
    if (byPath.has(all)) return { page: byPath.get(all) };
    if (pictures.has(path)) return { picture: pictures.get(path) };
    if (files.has(path)) return { file: files.get(path) };
    const near = byFile.get(last(clean).toLowerCase());
    return near && !clean.includes('/') ? pictures.has(near) ? { picture: pictures.get(near) } : { file: files.get(near) } : {};
  }
  const linkTo = (page, shown) => `[[${nameOf(page)}${shown && simple(shown) !== simple(page.title) && simple(shown) !== simple(nameOf(page)) ? `|${linkName(shown)}` : ''}]]`;

  function rewrite(page, text) {
    const add = file => { if (!page.files.some(old => old.path === file.path)) page.files.push(file); };
    return text.split(/(^(?: *)(?:```|~~~)[\s\S]*?^(?: *)(?:```|~~~)[^\n]*$|`[^`\n]+`)/m).map((piece, n) => n % 2 ? piece : piece
      .replace(/^<aside>\s*\n?([\s\S]*?)\n?<\/aside>[ \t]*$/gm, (all, inside) => inside.trim().split('\n').filter(line => line.trim()).map(line => `> ${line.trim()}`).join('\n'))
      .replace(/(!?)\[((?:\\.|\[[^\]]*\]|[^[\]\\])*)\]\((<[^>\n]+>|(?:\([^()\n]*\)|[^()\n])*?)\)/g, (all, sign, shown, inside) => {
        const url = inside.replace(/^<|>$/g, '').replace(/\s+"[^"]*"$/, ''), to = lead(page, url);
        if (to.page) return linkTo(to.page, shown.replace(/\\(.)/g, '$1'));
        if (to.picture) return `![${sign ? shown : ''}](${encodePath(to.picture)})`;
        if (to.file) { add(to.file); return shown || to.file.name; }
        return all;
      })
      .replace(/!\[\[([^[\]|\n]+)(?:\|([^[\]\n]*))?\]\]/g, (all, name, more) => {
        const clean = name.replace(/#.*$/, '').trim(), near = byFile.get(last(even(clean)).toLowerCase());
        if (near && pictures.has(near)) return `![${/^\d+/.test(more ?? '') ? `|${parseInt(more, 10)}` : more ?? ''}](${encodePath(pictures.get(near))})`;
        if (near) { add(files.get(near)); return files.get(near).name; }
        const other = byName.get(simple(last(clean).replace(/\.md$/i, '')));
        return other ? linkTo(other, more) : all;
      })
      .replace(/(^|[^!])\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]/g, (all, before, name, spot = '', shown = '') => {
        const other = byName.get(simple(last(name).replace(/\.md$/i, '')));
        return other ? `${before}[[${nameOf(other)}${/^#\^/.test(spot) ? '' : spot}${shown}]]` : `${before}[[${linkName(last(name))}${spot}${shown}]]`;
      })).join('');
  }

  function sheet(page) {
    const rows = readCsv(page.text), wide = Math.max(1, ...rows.map(row => row.length)), under = without(page.path).replace(/_all$/, '');
    if (!rows.length) return '';
    const cell = (text, column) => {
      const mine = !column && pages.find(other => other !== page && dirOf(other.path) === under && simple(other.wanted ?? '') === simple(text));
      if (mine) return [noteLink(linkName(mine.title), linkName(mine.title) === text.trim() ? '' : text.trim())];
      const out = [];
      let end = 0;
      for (const found of text.matchAll(/([^,()\n]+?)\s*\(((?:https?:\/\/[^\s()]+)|[^()\n]+?\.(?:md|csv|html|pdf|png|jpe?g|\w{2,5}))\)/g)) {
        const to = lead(page, found[2].replace(/%20/g, ' '));
        if (!to.page && !to.file) continue;
        if (to.file && !page.files.some(old => old.path === to.file.path)) page.files.push(to.file);
        out.push(words(text.slice(end, found.index)), to.page ? noteLink(nameOf(to.page), '') : words(found[1].trim()));
        end = found.index + found[0].length;
      }
      return tidy([...out, words(text.slice(end).trim())]);
    };
    const row = list => Array.from({ length: wide }, (_, n) => list[n] ?? ''), shown = rows.slice(1, MOST_ROWS + 1);
    const made = [block('table', { heads: row(rows[0]).map(text => tidy([words(text.trim())])), rows: shown.map(list => row(list).map(cell)), aligns: row([]), totals: row([]), chart: -1 })];
    if (rows.length > MOST_ROWS + 1) made.unshift(block('p', { inline: [words(`The first ${MOST_ROWS} of ${(rows.length - 1).toLocaleString('en')} rows are here.`)] }));
    return writeOut(made);
  }

  const notes = pages.map(page => {
    page.files = [];
    let text = page.text;
    if (page.type === 'md') text = rewrite(page, text);
    else if (page.type === 'csv') text = sheet(page);
    else if (page.type === 'html') {
      const made = html?.(text, (url, image) => { const to = lead(page, url); if (to.file && !page.files.some(old => old.path === to.file.path)) page.files.push(to.file); return to.page ? noteLink(nameOf(to.page), '') : to.picture ? picture(to.picture, '') : image && /^https?:/.test(url) ? undefined : undefined; }) ?? [];
      if (made[0]?.type === 'head' && simple(plain(made[0].inline)) === simple(page.wanted ?? '')) made.shift();
      text = writeOut(made.map(({ raw, ...part }) => part));
    }
    return { title: page.day ? '' : page.title, text: text.replace(/\s+$/, ''), head: page.head ?? '', kind: page.type === 'canvas' ? 'board' : '', book: page.book, day: page.day ?? '', pattern: !!page.pattern, files: page.files, updated: page.changed || Date.now() };
  });
  return { notes, books: [...new Set(notes.map(note => note.book).filter(Boolean))] };
}
