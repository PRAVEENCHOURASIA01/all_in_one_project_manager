import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the demo on the website uses the same files as the app', () => {
  for (const name of readdirSync(new URL('../frontend', import.meta.url))) {
    if (name !== 'backend.js') assert.equal(read(`docs/demo/${name}`), read(`frontend/${name}`), `${name} is different, run build/site.sh`);
  }
});

test('the demo answers everything the app asks for', () => {
  const names = text => [...text.matchAll(/^export const (.+?);?$/gm)].flatMap(line => [...line[1].matchAll(/(?:^|, )(\w+) = /g)].map(match => match[1])).sort();
  const asked = new Set([...readdirSync(new URL('../frontend', import.meta.url)).filter(name => name.endsWith('.js')).map(name => read(`frontend/${name}`)).join('\n').matchAll(/\bbackend\.(\w+)/g)].map(match => match[1]));
  const given = names(read('docs/demo/backend.js'));
  for (const name of asked) if (name !== 'js') assert.ok(given.includes(name), `${name} is missing`);
});

test('every download on the website is a file the release makes', () => {
  const made = read('.github/workflows/build.yml');
  const links = [...read('docs/index.html').matchAll(/releases\/latest\/download\/([\w.-]+)/g)].map(match => match[1]);
  assert.equal(new Set(links).size, 4);
  for (const name of links) assert.ok(made.includes(name) || read('build/mac.sh').includes(name) || read('build/windows.sh').includes(name) || read('build/linux.sh').includes(name), name);
});
