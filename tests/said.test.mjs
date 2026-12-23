import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../frontend/marks.js';
import { sayMaths, sentences, saidOf, tongue, goodVoices, voiceFor } from '../frontend/said.js';

test('maths is read in words', () => {
  assert.equal(sayMaths('\\frac{1}{f} = \\frac{1}{v} - \\frac{1}{u}'), '1 over f equals 1 over v minus 1 over u');
  assert.equal(sayMaths('E = mc^2'), 'E equals mc squared');
  assert.equal(sayMaths('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'), 'x equals minus b plus or minus square root of b squared minus 4ac over 2a');
  assert.equal(sayMaths('v_1 \\times 10^{n} \\le \\pi'), 'v 1 times 10 to the power n is at most pi');
});

test('what is read and in which order', () => {
  const said = saidOf('Light', read('# Lenses\nOne here. Two there!\n\n- [x] Learn $E=mc^2$ from [[Notes|my notes]]\n\n```\nlet a = 1\n```\n\n| Name | Mark |\n| --- | --- |\n| Asha | 9 |\n\n---\nSee https://www.example.com/a/b?c now'));
  assert.deepEqual(said.map(({ text }) => text), ['Light', 'Lenses', 'One here.', 'Two there!', 'Learn E equals mc squared from my notes', 'Name: Asha, Mark: 9', 'See example.com now']);
  assert.equal(said[2].at, said[3].at);
  const long = sentences(`${'word, '.repeat(100)}end`);
  assert.ok(long.length > 2 && long.every(text => text.length <= 230));
  assert.equal(sentences('x'.repeat(700)).join('').length, 700);
  assert.deepEqual(sentences('… —'), []);
});

test('voices', () => {
  const voice = (name, lang, more) => ({ name, lang, voiceURI: name, localService: true, default: false, ...more }), all = [voice('Lekha', 'hi-IN'), voice('Bells', 'en-US'), voice('Samantha', 'en-US', { default: true }), voice('Online', 'en-US', { localService: false }), voice('Rishi', 'en-IN'), voice('Thomas', 'fr-FR')], good = goodVoices(all, ['en-IN', 'hi']);
  assert.deepEqual(good.map(({ name }) => name), ['Rishi', 'Samantha', 'Lekha', 'Thomas']);
  assert.equal(voiceFor('Hello', good, '', ['en-IN']).name, 'Samantha');
  assert.equal(voiceFor('Hello', good, 'Rishi', ['en-IN']).name, 'Rishi');
  assert.equal(voiceFor('नमस्ते दुनिया', good, 'Rishi').name, 'Lekha');
  assert.equal(voiceFor('Привет', good, 'Rishi').name, 'Rishi');
  assert.equal(voiceFor('Hello', [], ''), undefined);
  assert.deepEqual([tongue('हिंदी में notes'), tongue('Only one ह here')], ['hi', '']);
});
