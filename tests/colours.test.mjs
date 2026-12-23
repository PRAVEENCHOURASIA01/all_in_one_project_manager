import test from 'node:test';
import assert from 'node:assert/strict';
import { shade, paint, contrast, toHsl, fromHsl, blend } from '../frontend/colours.js';

const accents = [{ accent: '#b83917', event: '#5535bd', note: '#e2a412', file: '#14799b' }, { accent: '#5ce6d2', event: '#aec8ff', note: '#ffd166', file: '#ffa98a' }];
const grounds = [['#000000'], ['#ffffff'], ['#808080'], ['#ff0000'], ['#00ff00'], ['#0000ff'], ['#ffff00'], ['#1f4d3a'], ['#000000', '#ffffff'], ['#ff0000', '#00ff00', '#0000ff', '#ffff00'], ['#ffb3c7', '#b8c7ff', '#bff0dc']];
for (let hue = 0; hue < 360; hue += 30) for (const light of [15, 35, 50, 65, 85]) grounds.push([fromHsl({ hue, strength: 90, light })]);

test('black stays black and white stays white', () => {
  assert.deepEqual(shade(['#000000']), { dark: true, shades: ['#000000'] });
  assert.deepEqual(shade(['#ffffff']), { dark: false, shades: ['#ffffff'] });
});
test('words can be read on every background', () => {
  for (const colours of grounds) for (const chosen of accents) {
    const ground = shade(colours), values = paint(ground, chosen);
    for (const under of ground.shades) for (const lifted of ground.dark ? [0, .055, .13] : [0, .5, .8]) for (const name of ['--text', '--soft', '--accent', '--event']) {
      const much = contrast(values[name], blend(under, '#ffffff', lifted));
      assert.ok(much >= 4.4, `${name} on ${colours} is ${much.toFixed(2)}`);
    }
    for (const [name, on] of [['--event', '--event-tint'], ['--accent', '--tint'], ['--text', '--tint'], ['--text', '--event-tint']]) assert.ok(contrast(values[name], values[on]) >= 4.4, `${name} on ${on} over ${colours}`);
    assert.ok(contrast(values['--accent'], values['--on-accent']) >= 4.5, `button on ${colours}`);
  }
});
test('a colour survives the sliders', () => {
  for (const colour of ['#ff0000', '#1f4d3a', '#808080', '#000000', '#ffffff']) assert.ok(contrast(fromHsl(toHsl(colour)), colour) < 1.1, colour);
});
