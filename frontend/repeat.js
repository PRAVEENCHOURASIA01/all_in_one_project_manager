import { DAY_WORDS, LONG_DAY, SHORT_DAY, MONTH, read, toDay, toDate, addDays, daysBetween, weekday, shortWeekday, longDate } from './dates.js';

const MONDAY = '2024-01-01';
const week = day => Math.floor(daysBetween(MONDAY, day) / 7);
const month = day => { const [y, m] = day.split('-').map(Number); return y * 12 + m - 1; };
const pad = n => String(n).padStart(2, '0');
const inMonth = (count, date) => { const y = Math.floor(count / 12), m = count % 12; return `${y}-${pad(m + 1)}-${pad(Math.min(date, new Date(y, m + 1, 0).getDate()))}`; };
const parts = rule => { const [kind, every, on = ''] = rule.split(' '); return { kind, every: Number(every), on }; };
const daysOf = on => on.split(',').map(Number);

export function next(rule, from, after = from) {
  const { kind, every, on } = parts(rule);
  if (kind === 'day') return addDays(from, Math.max(1, Math.floor(daysBetween(from, after) / every) + 1) * every);
  if (kind === 'week') {
    const days = daysOf(on);
    for (let day = addDays(after, 1), n = 0; n < every * 7 + 7; n++, day = addDays(day, 1)) {
      if (days.includes(toDate(day).getDay()) && (week(day) - week(from)) % every === 0) return day;
    }
  }
  const step = kind === 'year' ? every * 12 : every, date = Number(on.split('-').at(-1));
  let at = kind === 'year' ? Math.floor(month(from) / 12) * 12 + Number(on.split('-')[0]) - 1 : month(from);
  while (inMonth(at, date) <= after) at += step;
  return inMonth(at, date);
}

export function falls(rule, from, day) {
  const { kind, every, on } = parts(rule);
  if (day <= from) return false;
  if (kind === 'day') return daysBetween(from, day) % every === 0;
  if (kind === 'week') return daysOf(on).includes(toDate(day).getDay()) && (week(day) - week(from)) % every === 0;
  const date = Number(on.split('-').at(-1));
  if (day !== inMonth(month(day), date)) return false;
  return kind === 'month' ? (month(day) - month(from)) % every === 0 : month(day) % 12 === Number(on.split('-')[0]) - 1 && (Number(day.slice(0, 4)) - Number(from.slice(0, 4))) % every === 0;
}

export const often = rule => { const { kind, every, on } = parts(rule); return kind === 'day' && every < 4 || kind === 'week' && every === 1 && daysOf(on).length > 3; };
export const always = rule => rule === 'day 1' || often(rule) && rule.startsWith('week');
export const afterDone = (rule, day, done) => parts(rule).kind === 'day' ? addDays(day > done ? day : done, parts(rule).every) : next(rule, day, day > done ? day : done);

const order = days => [...new Set(days)].sort((a, b) => (a + 6) % 7 - (b + 6) % 7);
export const weekly = (days, every = 1) => `week ${every} ${order(days).join(',')}`;
export const like = (kind, day, every = 1) => ({
  day: () => `day ${every}`,
  week: () => weekly([toDate(day).getDay()], every),
  month: () => `month ${every} ${Number(day.slice(8))}`,
  year: () => `year ${every} ${day.slice(5)}`,
}[kind]());

const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const someDay = n => addDays(MONDAY, (n + 6) % 7);

export function say(rule) {
  const { kind, every, on } = parts(rule), many = name => every === 1 ? `Every ${name}` : `Every ${every} ${name}s`;
  if (kind === 'day') return many('day');
  if (kind === 'month') return `${many('month')} on the ${on === '31' ? 'last day' : nth(Number(on))}`;
  if (kind === 'year') return `${many('year')} on ${longDate(`2024-${on}`)}`;
  const days = daysOf(on), names = days.length === 1 ? weekday(someDay(days[0])) : days.map(n => shortWeekday(someDay(n))).join(', ');
  if (every > 1) return `Every ${every} weeks on ${names}`;
  if (on === '1,2,3,4,5') return 'Every weekday';
  return days.length === 7 ? 'Every day' : `Every ${names}`;
}

const DAYS = `(?:${LONG_DAY}|${SHORT_DAY})s?`;
const COUNT = '(\\d{1,2}|other|second|2nd|two|three|four|five|six|seven|eight|nine|ten)';
const COUNTS = { other: 2, second: 2, '2nd': 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const count = word => word ? COUNTS[word.trim().toLowerCase()] ?? Number(word) : 1;
const LAST = '(?=\\s*(?:$|[,.!]|(?:at|on|by|from|for|starting|in the)\\b|\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm)?\\s*(?:-|–|to|until|till)\\s*\\d{1,2}(?::\\d\\d|(?::\\d\\d)?\\s*(?:am|pm))\\b|\\d{1,2}(?::\\d\\d)?\\s*(?:am|pm)\\b|\\d{1,2}:\\d\\d|noon\\b))';
const list = text => text.toLowerCase().match(new RegExp(`${LONG_DAY}|${SHORT_DAY}`, 'g')).map(word => DAY_WORDS.indexOf(word.slice(0, 3)));
const RULES = [
  [`\\b(?:every|each)\\s+(?:single\\s+)?(day|morning|evening|night)\\b`, m => ({ rule: () => 'day 1', time: { morning: '08:00', evening: '18:00', night: '20:00' }[m[1].toLowerCase()] })],
  [`\\b(?:everyday|daily)\\b${LAST}`, () => ({ rule: () => 'day 1' })],
  [`\\b(?:every\\s+(?:weekday|workday|working\\s+day)|(?:on\\s+)?weekdays${LAST})\\b`, () => ({ rule: () => weekly([1, 2, 3, 4, 5]) })],
  [`\\b(?:every\\s+weekend|(?:on\\s+)?weekends${LAST})\\b`, () => ({ rule: () => weekly([6]) })],
  [`\\b(?:every|each)\\s+(?:${COUNT}\\s+)?(${DAYS}(?:\\s*(?:,\\s*and|,|and|&)\\s*${DAYS})*)\\b`, m => ({ rule: () => weekly(list(m[2]), count(m[1])) })],
  [`\\b(?:on\\s+)?((?:${LONG_DAY})s(?:\\s*(?:,\\s*and|,|and|&)\\s*(?:${LONG_DAY})s)*)\\b`, m => ({ rule: () => weekly(list(m[1])) })],
  [`\\b(?:on\\s+)?(?:the\\s+)?last\\s+day\\s+of\\s+(?:every|each|the)\\s+month\\b`, () => ({ rule: () => 'month 1 31' })],
  [`\\b(?:on\\s+)?(?:the\\s+)?(?:every\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\s+of\\s+(?:every|each)\\s+month\\b`, m => m[1] >= 1 && m[1] <= 31 && { rule: () => `month 1 ${Number(m[1])}` }],
  [`\\bevery\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s+(?:${MONTH}|day|week|month|year)\\b)`, m => m[1] >= 1 && m[1] <= 31 && { rule: () => `month 1 ${Number(m[1])}` }],
  [`\\b(?:every|each)\\s+(?:${COUNT}\\s+)?(day|week|month|year)s?\\b`, m => count(m[1]) > 0 && { rule: day => like(m[2].toLowerCase(), day, count(m[1])) }],
  [`\\b(weekly|fortnightly|monthly|yearly|annually)\\b${LAST}`, m => ({ rule: day => ({ weekly: () => like('week', day), fortnightly: () => like('week', day, 2), monthly: () => like('month', day), yearly: () => like('year', day), annually: () => like('year', day) })[m[1].toLowerCase()]() })],
  [`\\bevery\\s+(?=(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTH})|(?:${MONTH})\\s+\\d{1,2})\\b)`, () => ({ rule: day => like('year', day) })],
];

export function understand(typed, options = {}) {
  const simple = { ...read(typed, options), repeat: '' }, now = options.now ?? new Date(), first = toDay(now);
  for (const [pattern, mean] of RULES) {
    const match = typed.match(new RegExp(pattern, 'i')), found = match && mean(match);
    if (!found) continue;
    const end = match.index + match[0].length, left = typed.slice(0, match.index) + ' '.repeat(match[0].length) + typed.slice(end);
    const got = read(left.replace(/\b(?:from|starting(?:\s+(?:from|on))?)\b/i, words => ' '.repeat(words.length)), options);
    if (!got.text) continue;
    const start = got.sure ? got.day : options.day || first, repeat = found.rule(start);
    let { day, time } = got;
    if (!time && found.time) {
      time = found.time;
      if (!got.sure && day === first && time <= `${pad(now.getHours())}:${pad(now.getMinutes())}`) day = addDays(first, 1);
    }
    if (!repeat.startsWith('day')) day = next(repeat, start, addDays(day, -1));
    return { ...got, day, time, repeat, marks: [...got.marks, [match.index, end]].sort((a, b) => a[0] - b[0]) };
  }
  return simple;
}
