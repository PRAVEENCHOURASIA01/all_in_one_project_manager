export function usable(name) {
  try { return Intl.getCanonicalLocales(name)[0] ?? 'en-GB'; } catch { return 'en-GB'; }
}
export const language = usable(globalThis.navigator?.language);
const pad = n => String(n).padStart(2, '0');

export const toDay = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const toDate = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => toDay(new Date());
export const addDays = (day, count) => { const date = toDate(day); date.setDate(date.getDate() + count); return toDay(date); };
export const daysBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / 86400000);

const format = options => { const f = new Intl.DateTimeFormat(language, options); return day => f.format(toDate(day)); };
export const weekday = format({ weekday: 'long' });
export const shortWeekday = format({ weekday: 'short' });
export const shortDate = format({ day: 'numeric', month: 'short' });
export const longDate = format({ day: 'numeric', month: 'long' });
export const monthName = format({ month: 'long' });
export const monthYear = format({ month: 'long', year: 'numeric' });
const clock = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', hour12: /^en/i.test(language) || undefined });
export const showTime = time => { const [h, m] = time.split(':').map(Number); return clock.format(new Date(2000, 0, 1, h, m)); };

export const minutesOf = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
export const showLong = minutes => [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ') || '0 min';
export function showSpan(time, length) {
  const start = minutesOf(time), end = start + length;
  if (!length) return showTime(time);
  if (end >= 1440 || !clock.formatRange) return `${showTime(time)}, ${showLong(length)}`;
  return clock.formatRange(new Date(2000, 0, 1, 0, start), new Date(2000, 0, 1, 0, end));
}

export function nameDay(day, now = today()) {
  const away = daysBetween(now, day);
  if (away === 0) return 'Today';
  if (away === 1) return 'Tomorrow';
  if (away === -1) return 'Yesterday';
  if (away > 1 && away < 7) return weekday(day);
  return `${shortWeekday(day)}, ${shortDate(day)}`;
}

export function firstWeekday() {
  try {
    const locale = new Intl.Locale(language);
    return (locale.getWeekInfo?.() ?? locale.weekInfo).firstDay % 7;
  } catch {
    return 1;
  }
}

export function monthDays(month, first = firstWeekday()) {
  const start = toDate(`${month}-01`);
  start.setDate(1 - (start.getDay() - first + 7) % 7);
  return Array.from({ length: 42 }, (_, i) => toDay(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
}

export function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  return toDay(new Date(y, m - 1 + count, 1)).slice(0, 7);
}

export const DAY_WORDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
export const LONG_DAY = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday';
export const SHORT_DAY = 'sun|mon|tues?|wed|thur?s?|fri|sat';
export const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const LEAD = '(?:\\b(?:on|by|due|before)\\s+)?';
const TIME_NEXT = '(?=\\s*(?:$|[,.!]|(?:at\\s+)?\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm)\\b|at\\s+\\d|\\d{1,2}:\\d\\d|\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm)?\\s*(?:-|–|to|until|till)\\s*\\d{1,2}(?::\\d\\d|(?::\\d\\d)?\\s*(?:am|pm))\\b|for\\s+\\d|noon\\b|morning\\b|evening\\b))';

function dayRules(now, dayFirst) {
  const from = toDate(now);
  const on = (y, m, d) => { const date = new Date(y, m, d); return date.getMonth() === m && date.getDate() === d ? toDay(date) : ''; };
  const soon = (m, d) => { const day = on(from.getFullYear(), m, d); return day && day < now ? on(from.getFullYear() + 1, m, d) : day; };
  const month = word => MONTHS.indexOf(word.slice(0, 3).toLowerCase());
  const next = word => { const ahead = (DAY_WORDS.indexOf(word.slice(0, 3).toLowerCase()) - from.getDay() + 7) % 7; return addDays(now, ahead || 7); };
  const nextWeek = word => { const monday = addDays(now, 7 - (from.getDay() + 6) % 7); return addDays(monday, (DAY_WORDS.indexOf(word.slice(0, 3).toLowerCase()) + 6) % 7); };
  const year = text => text ? Number(text.length === 2 ? '20' + text : text) : 0;
  const numbers = (a, b, y) => { const [d, m] = dayFirst || a > 12 ? [a, b] : [b, a]; return y ? on(year(y), m - 1, +d) : soon(m - 1, +d); };
  return [
    [`${LEAD}\\bday after tomorrow\\b`, () => addDays(now, 2)],
    [`${LEAD}\\b(?:today)\\b`, () => now],
    [`${LEAD}\\b(?:tomorrow|tmrw|tmr)\\b`, () => addDays(now, 1)],
    [`${LEAD}\\bnext\\s+(${LONG_DAY}|${SHORT_DAY})\\b`, m => nextWeek(m[1])],
    [`(?:\\b(?:on|by|due|before)\\s+)?(?:\\bthis\\s+)?\\b(${LONG_DAY})\\b`, m => next(m[1])],
    [`\\b(?:on|by|due|before|this)\\s+(${SHORT_DAY})\\b`, m => next(m[1])],
    [`\\b(${SHORT_DAY})\\b${TIME_NEXT}`, m => next(m[1])],
    [`\\bin\\s+(\\d{1,3}|${Object.keys(NUMBERS).join('|')})\\s+(day|week|month)s?\\b`, m => {
      const count = NUMBERS[m[1].toLowerCase()] ?? Number(m[1]);
      if (m[2].toLowerCase() !== 'month') return addDays(now, count * (m[2].toLowerCase() === 'week' ? 7 : 1));
      const last = new Date(from.getFullYear(), from.getMonth() + count + 1, 0);
      return toDay(new Date(last.getFullYear(), last.getMonth(), Math.min(from.getDate(), last.getDate())));
    }],
    [`${LEAD}\\bnext\\s+week\\b`, () => nextWeek('mon')],
    [`${LEAD}\\bnext\\s+month\\b`, () => `${addMonths(now.slice(0, 7), 1)}-01`],
    [`${LEAD}\\bthis\\s+weekend\\b`, () => from.getDay() === 6 || from.getDay() === 0 ? now : next('sat')],
    [`${LEAD}\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b`, m => on(+m[1], m[2] - 1, +m[3])],
    [`${LEAD}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\b(?:,?\\s+(\\d{4})\\b)?`, m => m[3] ? on(+m[3], month(m[2]), +m[1]) : soon(month(m[2]), +m[1])],
    [`${LEAD}\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:|\\s*(?:am|pm)\\b)(?:,?\\s+(\\d{4})\\b)?`, m => m[3] ? on(+m[3], month(m[1]), +m[2]) : soon(month(m[1]), +m[2])],
    [`${LEAD}\\b(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4}|\\d{2})\\b`, m => numbers(+m[1], +m[2], m[3])],
    [`\\b(?:on|by|due|before)\\s+(\\d{1,2})/(\\d{1,2})\\b`, m => numbers(+m[1], +m[2])],
    [`\\b(?:on|by|due|before)\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\b`, m => {
      for (let i = 0; i < 3; i++) {
        const day = on(from.getFullYear(), from.getMonth() + i, +m[1]) || on(from.getFullYear() + 1, (from.getMonth() + i) % 12, +m[1]);
        if (day && day >= now) return day;
      }
      return '';
    }],
  ];
}

const hours = (h, half) => half ? h % 12 + (half[0].toLowerCase() === 'p' ? 12 : 0) : h >= 1 && h <= 6 ? h + 12 : h;
const at = (h, m = 0) => h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : '';
const RANGE = '(?:\\b(?:from|at)\\s+|@\\s*)?\\b(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm)?\\s*(?:-|–|to|until|till)\\s*(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm)?\\b';
const LONG = '(for\\s+)?\\b(?:(half\\s+an?|an?)\\s+hour|(\\d{1,2}(?:\\.\\d+)?)\\s*(?:hours?|hrs?|h)(?:\\s*(?:and\\s+)?(\\d{1,2})\\s*(?:minutes?|mins?|m))?|(\\d{1,3})\\s*(?:minutes?|mins?))\\b';

function range(m) {
  if (!m[6] && !(m[2] && m[5]) || m[1] > 23 || m[4] > 23 || (m[2] ?? 0) > 59 || (m[5] ?? 0) > 59 || m[6] && (m[1] > 12 || m[4] > 12)) return;
  const end = hours(+m[4], m[6]) * 60 + +(m[5] ?? 0), same = hours(+m[1], m[3] ?? m[6]) * 60 + +(m[2] ?? 0);
  const start = m[3] || !m[6] || same < end ? same : (same + 720) % 1440, length = (end - start + 1440) % 1440;
  if (length && length <= 960) return { time: at(Math.floor(start / 60), start % 60), length };
}

function lasting(words) {
  const pattern = new RegExp(LONG, 'gi');
  for (let match = pattern.exec(words); match; match = pattern.exec(words)) {
    if (!/\b(?:in|every|each)\s+$/i.test(words.slice(0, match.index))) return match;
    pattern.lastIndex = match.index + 1;
  }
}

function long(m, timed) {
  if (!m[1] && !timed) return 0;
  const length = m[2] ? /half/i.test(m[2]) ? 30 : 60 : m[3] ? Math.round(m[3] * 60) + +(m[4] ?? 0) : +m[5];
  return length <= 960 ? length : 0;
}

const TIMES = [
  ['(?:\\b(?:at|by)\\s+|@\\s*)?\\b(\\d{1,2})(?:[:.](\\d\\d))?\\s*(am|pm)\\b', m => m[1] > 12 || m[1] < 1 ? '' : at(hours(+m[1], m[3]), +(m[2] ?? 0))],
  ['(?:\\b(?:at|by)\\s+|@\\s*)?\\b(\\d{1,2}):(\\d\\d)\\b', m => at(m[1].length === 2 && m[1][0] === '0' ? +m[1] : hours(+m[1]), +m[2])],
  ['(?:\\bat\\s+|@\\s*)(\\d{1,2})\\b(?=\\s*(?:$|[,.!]|(?:on|with|in|for)\\b))', m => at(hours(+m[1]))],
  ['(?:\\bat\\s+)?\\bnoon\\b', () => '12:00'],
  ['\\btonight\\b', () => '20:00'],
];

export function read(typed, { now = new Date(), day: chosen = '', dayFirst = !/^en-(us|ph|bz)$/i.test(language) } = {}) {
  const current = toDay(now);
  const nothing = { text: typed.trim().replace(/\s+/g, ' '), day: chosen || current, time: '', length: 0, marks: [], sure: false };
  const marks = [];
  let day = '', time = '', length = 0, left = typed;
  const cut = match => {
    marks.push([match.index, match.index + match[0].length]);
    left = left.slice(0, match.index) + '\0'.repeat(match[0].length) + left.slice(match.index + match[0].length);
  };
  for (const [pattern, mean] of dayRules(current, dayFirst)) {
    const match = left.match(new RegExp(pattern, 'i'));
    day = match ? mean(match) : '';
    if (day) { cut(match); break; }
  }
  const find = pattern => left.replaceAll('\0', ' ').match(new RegExp(pattern, 'i'));
  const both = find(RANGE), span = both && range(both);
  if (span) { ({ time, length } = span); cut(both); }
  else for (const [pattern, mean] of TIMES) {
    const match = find(pattern);
    time = match ? mean(match) : '';
    if (time) { cut(match); break; }
  }
  const lasts = !length && lasting(left.replaceAll('\0', ' '));
  if (lasts && (length = long(lasts, time))) cut(lasts);
  if (!day && !time && !length) return nothing;
  const text = left.replace(/\0+/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.:-]+|[\s,:-]+$/g, '');
  if (!text) return nothing;
  const sure = !!day;
  if (!day) {
    day = chosen || current;
    if (time && day === current && time <= `${pad(now.getHours())}:${pad(now.getMinutes())}`) day = addDays(current, 1);
  }
  return { text, day, time, length, sure, marks: marks.sort((a, b) => a[0] - b[0]) };
}
