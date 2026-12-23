import { DAY_WORDS, LONG_DAY, SHORT_DAY, language, read, today, toDay, toDate, addDays, addMonths, monthDays } from './dates.js';

const VERBS = {
  spent: 'money', paid: 'money', earned: 'money', saved: 'money',
  studied: 'min', revised: 'min', 'worked out': 'min', worked: 'min', slept: 'min', practised: 'min', practiced: 'min', exercised: 'min', trained: 'min', meditated: 'min', coded: 'min', focused: 'min',
  ran: 'km', walked: 'km', jogged: 'km', cycled: 'km', swam: 'km', drank: '', ate: '', did: '',
};
const LEVELS = ['weight', 'mood', 'temperature', 'marks', 'pulse', 'sugar', 'waist', 'height', 'score', 'grade', 'balance', 'energy'];
const SURE_LEVELS = LEVELS.slice(0, 7);
const MONEY = { rs: '₹', 'rs.': '₹', inr: '₹', rupee: '₹', rupees: '₹', '/-': '₹', '₹': '₹', dollar: '$', dollars: '$', $: '$', euro: '€', euros: '€', '€': '€', pound: '£', pounds: '£', '£': '£' };
const MINUTES = { h: 60, hr: 60, hrs: 60, hour: 60, hours: 60, min: 1, mins: 1, minute: 1, minutes: 1 };
const FAR = { km: 1, kms: 1, kilometre: 1, kilometres: 1, kilometer: 1, kilometers: 1, metre: .001, metres: .001, meter: .001, meters: .001 };
const WATER = { l: 1, litre: 1, litres: 1, liter: 1, liters: 1, ml: .001 };
const NAMES = { mile: 'miles', mi: 'miles', glass: 'glasses', cup: 'cups', step: 'steps', page: 'pages', kgs: 'kg', kilo: 'kg', kilos: 'kg', time: 'times', lap: 'laps', bottle: 'bottles', lb: 'lbs', '%': '%' };
const KEPT = ['miles', 'glasses', 'cups', 'steps', 'pages', 'kg', 'times', 'laps', 'bottles', 'lbs', '%'];
const SMALL = /^(?:on|for|to|of|at|in|a|the|with)\s+/i;
const AMOUNT = /(₹|\$|€|£|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)(k(?![\p{L}]))?(?:\s*(₹|€|£|\/-|%|[\p{L}]+))?/giu;
const amountIn = words => {
  const pattern = new RegExp(AMOUNT);
  for (let match = pattern.exec(words); match; match = pattern.exec(words)) {
    if (!/[\p{L}\d.]$/u.test(words.slice(0, match.index))) return match;
    pattern.lastIndex = match.index + 1;
  }
};

const capital = text => text && text[0].toUpperCase() + text.slice(1);
const isMoney = unit => ['money', '₹', '$', '€', '£'].includes(unit);
export const keyOf = ({ name, unit }) => `${name.toLowerCase()}|${isMoney(unit) ? 'money' : unit}`;
export const isLevel = name => LEVELS.includes(name.toLowerCase());

function dayIn(typed, now) {
  const blank = (match, day) => ({ day, left: typed.slice(0, match.index) + ' '.repeat(match[0].length) + typed.slice(match.index + match[0].length), mark: [match.index, match.index + match[0].length] });
  const words = typed.match(/\b(?:day before yesterday|yesterday|last night|today|this morning)\b/i);
  if (words) return blank(words, /before/i.test(words[0]) ? addDays(now, -2) : /yesterday|last/i.test(words[0]) ? addDays(now, -1) : now);
  const past = typed.match(new RegExp(`\\b(?:(?:on|last)\\s+)?(${LONG_DAY})\\b|\\b(?:on|last)\\s+(${SHORT_DAY})\\b`, 'i'));
  if (past) return blank(past, addDays(now, -((toDate(now).getDay() - DAY_WORDS.indexOf((past[1] ?? past[2]).slice(0, 3).toLowerCase()) + 6) % 7 + 1)));
  if (/\b(?:tomorrow|next|tonight)\b/i.test(typed)) return;
  return { day: '', left: typed };
}

export function readNumber(typed, { now = today(), day = '', known = [], eager = false } = {}) {
  const when = dayIn(typed, now);
  if (!when || typed.length > 120) return;
  const left = when.left, start = left.length - left.trimStart().length, words = left.trimStart().toLowerCase();
  const begins = name => words.startsWith(`${name} `);
  const verb = Object.keys(VERBS).find(begins), level = SURE_LEVELS.find(begins);
  const old = known.filter(chart => begins(chart.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  const found = amountIn(left.slice(start));
  if (!found || !(verb || level || old || eager)) return;
  let name = verb ?? level ?? old?.name;
  const amountAt = start + found.index;
  if (!verb && name && (left.slice(start + name.length, amountAt).trim() || old && !level && /^\s*(?:st|nd|rd|th)\b/i.test(left.slice(amountAt + found[0].length)))) return;
  let amount = Number(found[2].replaceAll(',', '')) * (found[3] ? 1000 : 1), length = found[0].length, unit = verb ? VERBS[verb] : old?.unit ?? '';
  const said = (found[4] ?? '').toLowerCase(), sign = found[1]?.toLowerCase();
  const wordLess = () => { length = found[0].length - found[4].length; };
  if (MINUTES[said] || said === 'm' && unit === 'min') {
    amount *= MINUTES[said] ?? 1;
    unit = 'min';
    const more = left.slice(amountAt + length).match(/^\s*(?:and\s+)?(\d{1,2})\s*(?:m|mins?|minutes?)?\b/i);
    if (/^h/.test(said) && more) { amount += Number(more[1]); length += more[0].length; }
  } else if (FAR[said] || said === 'm' && unit === 'km') { amount *= FAR[said] ?? .001; unit = 'km'; }
  else if (WATER[said]) { amount *= WATER[said]; unit = 'litres'; }
  else if (MONEY[said]) unit = MONEY[said];
  else if (NAMES[said] || KEPT.includes(said)) unit = NAMES[said] ?? said;
  else if (said) { wordLess(); if (unit === 'min') amount *= 60; }
  else if (unit === 'min') amount *= 60;
  if (sign) unit = MONEY[sign] ?? unit;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return;
  const before = left.slice(start + (verb ?? level ?? old?.name ?? '').length, amountAt).trim(), after = left.slice(amountAt + length).trim();
  let about = [before, after].filter(Boolean).join(' ').replace(/\s+/g, ' ').replace(/[\s,.!-]+$/, '');
  while (SMALL.test(about) || /^(?:on|for|to|of|at|in)$/i.test(about)) about = about.replace(/^\S+\s*/, '');
  if (verb === 'did') {
    if (!about || about.split(' ').length > 3) return;
    [name, about] = [about, ''];
  } else if (verb && isMoney(VERBS[verb]) && !isMoney(unit)) {
    if (unit !== 'min') return;
    name = `Time ${verb}`;
  } else if (verb === 'paid') name = 'Spent';
  else if (!name) {
    if (read(typed).time || read(typed).sure || !about || (before ? before : about).split(' ').length > 3) return;
    [name, about] = before ? [before.replace(/[:=]+$/, ''), after.replace(/^[,.!-]+\s*/, '')] : [about, ''];
    if (!/\p{L}/u.test(name)) return;
  }
  const chart = known.find(chart => keyOf(chart) === keyOf({ name, unit })) ?? (!said && !sign && known.find(chart => chart.name.toLowerCase() === name.toLowerCase()));
  if (chart) { name = chart.name; if (!isMoney(unit) || unit === 'money') unit = chart.unit; }
  const marks = [[amountAt, amountAt + left.slice(amountAt, amountAt + length).trimEnd().length], ...when.mark ? [when.mark] : []].sort((a, b) => a[0] - b[0]);
  return { name: capital(name), unit, amount: Math.round(amount * 1000) / 1000, about: capital(about).slice(0, 60), day: when.day || (day && day < now ? day : now), marks };
}

const plain = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 });
export function showAmount(amount, unit, short = false) {
  const figure = short && amount >= 10000 ? compact : plain;
  if (unit === 'min') {
    const all = Math.round(amount), h = Math.floor(all / 60), m = all % 60;
    return !h ? `${m} min` : short && h >= 10 ? `${plain.format(Math.round(all / 60))} h` : m ? `${plain.format(h)} h ${m} min` : `${plain.format(h)} h`;
  }
  if (['₹', '$', '€', '£'].includes(unit)) return `${unit}${figure.format(amount)}`;
  if (!unit || unit === 'money' || short && unit !== '%') return figure.format(amount);
  const one = { miles: 'mile', glasses: 'glass', cups: 'cup', steps: 'step', pages: 'page', times: 'time', laps: 'lap', bottles: 'bottle', litres: 'litre' }[unit];
  return unit === '%' ? `${figure.format(amount)}%` : `${figure.format(amount)} ${amount === 1 && one || unit}`;
}

export function charts(numbers) {
  const all = new Map();
  for (const entry of [...numbers].sort((a, b) => a.at - b.at)) {
    const key = keyOf(entry), chart = all.get(key) ?? { key, name: entry.name, unit: entry.unit, level: isLevel(entry.name), entries: [] };
    if (entry.unit !== 'money') chart.unit = entry.unit;
    chart.entries.push(entry);
    all.set(key, chart);
  }
  return [...all.values()];
}

export function span(range, day) {
  if (range === 'year') {
    const year = day.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31`, steps: Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`) };
  }
  if (range === 'month') {
    const month = day.slice(0, 7), steps = monthDays(month).filter(d => d.startsWith(month));
    return { from: steps[0], to: steps.at(-1), steps };
  }
  const page = monthDays(day.slice(0, 7)), at = Math.floor(page.indexOf(day) / 7) * 7, steps = page.slice(at, at + 7);
  return { from: steps[0], to: steps[6], steps };
}

export function shift(range, day, count) {
  if (range === 'week') return addDays(day, count * 7);
  const month = addMonths(day.slice(0, 7), count * (range === 'year' ? 12 : 1)), [y, m] = month.split('-').map(Number);
  return toDay(new Date(y, m - 1, Math.min(Number(day.slice(8)), new Date(y, m, 0).getDate())));
}

const total = entries => Math.round(entries.reduce((sum, e) => sum + e.amount, 0) * 1000) / 1000;
const within = (entries, from, to) => entries.filter(e => e.day >= from && e.day <= to);

export function summary(chart, range, day, now = today()) {
  const { from, to, steps } = span(range, day), entries = within(chart.entries, from, to), sorted = [...entries].sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at);
  const values = steps.map(step => {
    const list = sorted.filter(e => e.day.startsWith(step));
    return { step, list, value: !list.length ? null : chart.level ? list.at(-1).amount : total(list), ahead: step > now.slice(0, step.length) };
  });
  const running = now >= from && now <= to, last = span(range, shift(range, day, -1));
  const until = running ? [last.to, shift(range, now, -1)].sort()[0] : last.to;
  const before = within(chart.entries, last.from, until);
  const parts = new Map();
  if (!chart.level) for (const e of entries) { const key = e.about.toLowerCase(), part = parts.get(key) ?? { name: e.about || 'Everything else', amount: 0 }; part.amount += e.amount; parts.set(key, part); }
  return {
    values, running, entries: sorted,
    amount: chart.level ? sorted.at(-1)?.amount ?? null : total(entries),
    first: sorted[0], last: sorted.at(-1),
    before: before.length ? total(before) : null,
    parts: [...parts.values()].sort((a, b) => b.amount - a.amount),
  };
}
