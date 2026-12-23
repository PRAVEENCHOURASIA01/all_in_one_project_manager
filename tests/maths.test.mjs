import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../frontend/maths.js';
import { colour } from '../frontend/codes.js';

const show = ({ tag, inside }) => `${tag}(${Array.isArray(inside) ? inside.map(show).join(' ') : inside})`;
const maths = tex => show(parse(tex)).slice(5, -1);

test('maths is understood', () => {
  assert.equal(maths('E=mc^2'), 'mi(E) mo(=) mi(m) msup(mi(c) mn(2))');
  assert.equal(maths('\\frac{a+1}{b}'), 'mfrac(mrow(mi(a) mo(+) mn(1)) mi(b))');
  assert.equal(maths('\\frac12'), 'mfrac(mn(1) mn(2))');
  assert.equal(maths('\\sqrt[3]{x}'), 'mroot(mi(x) mn(3))');
  assert.equal(maths('x_1^2'), 'msubsup(mi(x) mn(1) mn(2))');
  assert.equal(maths('\\sum_{i=1}^n i'), 'munderover(mo(∑) mrow(mi(i) mo(=) mn(1)) mi(n)) mi(i)');
  assert.equal(maths('\\lim_{x\\to 0}'), 'munder(mo(lim) mrow(mi(x) mo(→) mn(0)))');
  assert.equal(maths("f'(x)"), 'msup(mi(f) mo(′)) mo(() mi(x) mo())');
  assert.equal(maths('\\alpha \\le \\mathbb{R}'), 'mi(α) mo(≤) mi(ℝ)');
  assert.equal(maths('\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}'), 'mrow(mo(() mtable(mtr(mtd(mn(1)) mtd(mn(2))) mtr(mtd(mn(3)) mtd(mn(4)))) mo()))');
  assert.equal(maths('\\left(\\frac{1}{2}\\right)^2'), 'msup(mrow(mo(() mfrac(mn(1) mn(2)) mo())) mn(2))');
  assert.equal(maths('v = 10\\,\\text{m/s}'), 'mi(v) mo(=) mn(10) mspace() mtext(m/s)');
});
test('broken maths never stops the page', () => {
  for (const tex of ['', '{', '}', '\\frac', '\\frac{a', 'x^', '_', '^^', '\\left(', '\\right', '\\begin{pmatrix}1&', '\\end{x}', '\\sqrt[', '\\unknown{a}', '\\', '}{', '&', '\\\\', '\\left\\right', "'''"]) assert.ok(parse(tex), tex);
  let seed = 3;
  const bits = ['{', '}', '^', '_', '\\frac', '\\left', '\\right', '(', '&', '\\\\', 'x', '1', '\\sqrt', '[', ']', '\\begin{cases}', '\\end{cases}', ' ', "'", '\\hat', '\\text', '\\big'];
  for (let i = 0; i < 20000; i++) parse(Array.from({ length: 9 }, () => bits[(seed = (seed * 1103515245 + 12345) % 2147483648) % bits.length]).join(''));
});
test('code gets its colours and keeps every letter', () => {
  const kinds = (text, lang) => colour(text, lang).filter(([, kind]) => kind).map(([t, kind]) => `${kind}:${t}`);
  assert.deepEqual(kinds('const a = "x"; // hi\nrun(5)', 'js'), ['word:const', 'quote:"x"', 'note:// hi', 'call:run', 'number:5']);
  assert.deepEqual(kinds('def f(x): # note\n  return "a"', 'python'), ['word:def', 'call:f', 'note:# note', 'word:return', 'quote:"a"']);
  assert.deepEqual(kinds('SELECT a FROM b -- x', 'sql'), ['word:SELECT', 'word:FROM', 'note:-- x']);
  for (const [text, lang] of [['a "unclosed', 'js'], ['/* open', 'c'], ['<a href="x">hi</a>', 'html'], ['.a { color: red; }', 'css'], ['x\n\n  y', ''], ['', 'go']]) assert.equal(colour(text, lang).map(([t]) => t).join(''), text);
});
