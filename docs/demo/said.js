import { plain, lengthOf } from './marks.js';

const NAMES = { times: 'times', cdot: 'times', div: 'divided by', pm: 'plus or minus', le: 'is at most', leq: 'is at most', ge: 'is at least', geq: 'is at least', ne: 'is not equal to', neq: 'is not equal to', approx: 'is about', infty: 'infinity', to: 'to', rightarrow: 'gives', sum: 'sum', int: 'integral', in: 'in', left: '', right: '', quad: ' ', degree: 'degrees', circ: 'degrees', text: '', mathrm: '', begin: '', end: '' };
export function sayMaths(tex) {
  let text = ` ${tex} `.replace(/\\(?:begin|end)\{[^}]*\}/g, ' ').replace(/\\(?:,|;|:|!|\s)/g, ' ').replace(/\\\\|&/g, ', ');
  for (let round = 0, before; round < 12 && before !== text; round++) {
    before = text;
    text = text.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 over $2 ').replace(/\\sqrt\s*\[3\]\s*\{([^{}]*)\}/g, ' cube root of $1 ').replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, ' root $1 of $2 ').replace(/\\sqrt\s*\{([^{}]*)\}/g, ' square root of $1 ')
      .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\s*\{([^{}]*)\}/g, ' $1 ')
      .replace(/\^\s*(?:\{\s*2\s*\}|2)/g, ' squared ').replace(/\^\s*(?:\{\s*3\s*\}|3)/g, ' cubed ').replace(/\^\s*(?:\{\s*\\circ\s*\}|\\circ)/g, ' degrees ').replace(/\^\s*(?:\{([^{}]*)\}|(\\?\w))/g, (_, a, b) => ` to the power ${a ?? b} `).replace(/_\s*(?:\{([^{}]*)\}|(\\?\w))/g, (_, a, b) => ` ${a ?? b} `);
  }
  return text.replace(/\\([a-zA-Z]+)/g, (_, name) => ` ${NAMES[name] ?? name} `).replace(/[{}\\]/g, ' ').replace(/=/g, ' equals ').replace(/\+/g, ' plus ').replace(/[-−]/g, ' minus ').replace(/</g, ' is less than ').replace(/>/g, ' is more than ').replace(/\s+/g, ' ').trim();
}
const say = inline => inline.map(piece => piece.kind === 'maths' ? ` ${sayMaths(piece.tex)} ` : plain([piece])).join('').replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, '$1').replace(/\s+/g, ' ').trim();

function wordsOf(part) {
  if (part.type === 'maths') return sayMaths(part.tex);
  if (part.type === 'picture') return part.alt.trim();
  if (part.type === 'line' || part.type === 'code') return '';
  if (part.type === 'table') { const heads = part.heads.map(say); return part.rows.map(row => row.map((cell, n) => { const text = say(cell); return text && (heads[n] ? `${heads[n]}: ${text}` : text); }).filter(Boolean).join(', ')).filter(Boolean).join('. '); }
  return lengthOf(part.inline) ? say(part.inline) : '';
}
const LONG = 230;
export function sentences(text) {
  const parts = Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)].map(({ segment }) => segment) : text.match(/[^.!?।]+[.!?।]*\s*/g) ?? [text], out = [];
  for (let part of parts) {
    part = part.trim();
    while (part.length > LONG) {
      const near = part.slice(0, LONG), stop = Math.max(near.lastIndexOf(', '), near.lastIndexOf('; '), near.lastIndexOf(': ')), at = stop > 60 ? stop + 1 : near.lastIndexOf(' ') > 40 ? near.lastIndexOf(' ') : LONG;
      out.push(part.slice(0, at).trim());
      part = part.slice(at).trim();
    }
    if (/[\p{L}\p{N}]/u.test(part)) out.push(part);
  }
  return out;
}

export function saidOf(title, blocks) {
  const out = title.trim() ? [{ at: -1, text: title.trim() }] : [];
  blocks.forEach((part, at) => { for (const text of sentences(wordsOf(part))) out.push({ at, id: part.id, text }); });
  return out;
}

const SCRIPTS = [['hi', /[\u0900-\u097f]/g], ['bn', /[\u0980-\u09ff]/g], ['pa', /[\u0a00-\u0a7f]/g], ['gu', /[\u0a80-\u0aff]/g], ['ta', /[\u0b80-\u0bff]/g], ['te', /[\u0c00-\u0c7f]/g], ['kn', /[\u0c80-\u0cff]/g], ['ml', /[\u0d00-\u0d7f]/g], ['ar', /[\u0600-\u06ff]/g], ['he', /[\u0590-\u05ff]/g], ['ru', /[\u0400-\u04ff]/g], ['el', /[\u0370-\u03ff]/g], ['th', /[\u0e00-\u0e7f]/g], ['ko', /[\uac00-\ud7af]/g], ['ja', /[\u3040-\u30ff]/g], ['zh', /[\u4e00-\u9fff]/g]];
export function tongue(text) {
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  return SCRIPTS.find(([, sign]) => (text.match(sign) ?? []).length > letters * .3)?.[0] ?? '';
}
const FUNNY = new Set(['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Good News', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox', 'Fred', 'Junior', 'Kathy', 'Ralph', 'Deranged', 'Hysterical', 'Pipe Organ']);
const base = lang => lang.toLowerCase().split(/[-_]/)[0];
export function goodVoices(all, spoken = []) {
  const mine = [...new Set(spoken.map(base))], whole = spoken.map(lang => lang.toLowerCase()), place = voice => { const at = mine.indexOf(base(voice.lang)); return at < 0 ? 99 : at + (whole.includes(voice.lang.toLowerCase().replace('_', '-')) ? 0 : .5); }, seen = new Set();
  return all.filter(voice => voice.localService && !FUNNY.has(voice.name.replace(/ \(.*/, '')) && !seen.has(voice.voiceURI) && seen.add(voice.voiceURI)).sort((a, b) => place(a) - place(b) || a.lang.localeCompare(b.lang) || Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}
export function voiceFor(text, voices, chosen, spoken = []) {
  const picked = voices.find(voice => voice.name === chosen), own = tongue(text);
  if (own) return picked && base(picked.lang) === own ? picked : voices.find(voice => base(voice.lang) === own) ?? picked ?? voices[0];
  return picked ?? voices.find(voice => voice.default && spoken.some(lang => base(lang) === base(voice.lang))) ?? voices.find(voice => spoken.some(lang => lang.toLowerCase() === voice.lang.toLowerCase().replace('_', '-'))) ?? voices[0];
}
