import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2], at = new Date(Date.now() + 80000), pad = n => String(n).padStart(2, '0');
const day = count => { const date = new Date(at.getFullYear(), at.getMonth(), at.getDate() + count); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };
const items = [
  { id: 'a', text: 'Call the dentist', day: day(0), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, done: '', order: 1, repeat: '', next: '' },
  { id: 'b', text: 'Take vitamins', day: day(0), time: '', done: '', order: 2, repeat: 'day 1', next: '' },
  { id: 'c', text: 'Finish the report', day: day(0), time: '16:00', done: '', order: 3, repeat: '', next: '', length: 90, steps: [{ id: 's1', text: 'Write it', done: true }, { id: 's2', text: 'Check it', done: false }] },
];
const numbers = [450, 90, 300].map((amount, i) => ({ id: `n${i}`, name: 'Spent', unit: 'money', amount, about: 'Food', day: day(-i), at: i }));
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, 'upfront.json'), JSON.stringify({ version: 3, items, notes: [], numbers, settings: { theme: 'daylight', name: 'Asha', tabs: [], backupFolder: '', welcomed: true, remind: 0, stay: true, hinted: true, rail: 'hours', quick: true, wrapped: '', countAs: 'Studied', goal: 25 } }));
console.log(Math.floor(at.setSeconds(0, 0) / 1000));
