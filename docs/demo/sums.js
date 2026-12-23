import { plain } from './marks.js';

export function amountIn(cell) {
  const text = (typeof cell === 'string' ? cell : plain(cell)).trim(), found = /^(?:rs\.?|inr|usd|eur|gbp|[₹$€£¥~≈+])?\s*(-?)\s*[₹$€£¥]?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)(k\b)?(?!(?:st|nd|rd|th)\b|[:.]\d|\d)/i.exec(text);
  return found && !/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(text) ? Number(`${found[1]}${found[2].replaceAll(',', '')}`) * (found[3] ? 1000 : 1) : undefined;
}
export const amounts = (part, column) => part.rows.map(row => amountIn(row[column])).filter(amount => amount !== undefined);
export const hasNumbers = (part, column) => { const filled = part.rows.filter(row => plain(row[column]).trim()); return filled.length > 0 && amounts(part, column).length >= filled.length * .6; };
const round = amount => Math.round(amount * 100) / 100;
export const WAYS = { sum: 'Total', average: 'Average', count: 'Count', most: 'Highest', least: 'Lowest' };

export function total(part, column, way) {
  const list = amounts(part, column), filled = part.rows.filter(row => plain(row[column]).trim()).length;
  if (way === 'count') return filled;
  if (!list.length) return;
  const sum = list.reduce((all, amount) => all + amount, 0);
  return round({ sum, average: sum / list.length, most: Math.max(...list), least: Math.min(...list) }[way]);
}

export function sorted(rows, column, way) {
  const key = row => ({ amount: amountIn(row[column]), text: plain(row[column]).trim() });
  return [...rows].sort((a, b) => {
    const x = key(a), y = key(b);
    if (!x.text || !y.text) return !x.text - !y.text;
    return way * (x.amount !== undefined && y.amount !== undefined ? x.amount - y.amount || x.text.localeCompare(y.text) : x.text.localeCompare(y.text, undefined, { numeric: true, sensitivity: 'base' }));
  });
}

export const bars = part => part.chart >= 0 && part.chart < part.heads.length ? part.rows.map(line => ({ name: line.filter((_, c) => c !== part.chart).map(cell => plain(cell).trim()).find(text => text && amountIn(text) === undefined) ?? line.map(cell => plain(cell).trim()).find(Boolean) ?? '', amount: amountIn(line[part.chart]) })).filter(entry => entry.amount !== undefined) : [];
