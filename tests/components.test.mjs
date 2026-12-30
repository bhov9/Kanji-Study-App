import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { groups } from '../curriculum.js';

const source = readFileSync(new URL('../components.js', import.meta.url), 'utf8');
function table(name) {
  const literal = source.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))[1];
  const keys = [...literal.matchAll(/^  ("(?:[^"\\]|\\.)*"): /gm)].map(match => JSON.parse(match[1]));
  const parsed = JSON.parse(literal);
  assert.equal(keys.length, Object.keys(parsed).length, `${name}: duplicate key`);
  return parsed;
}
const notes = table('notes');
const shapes = table('shapes');

test('every indexed Basic and Compound component has a complete offline explanation', () => {
  const indexed = new Set();
  for (const character of groups.flatMap(group => group.characters)) {
    const [basic, compound = ''] = (shapes[character] ?? '').split(' ');
    for (const part of [...basic, ...compound]) indexed.add(part);
  }
  assert.equal(indexed.size, 697);
  for (const part of indexed) {
    const value = notes[part];
    assert.equal(typeof value, 'string', `Missing component ${part}`);
    const fields = value.split('|');
    assert.equal(fields.length, 2, `Malformed explanation for ${part}`);
    assert.ok(fields.every(field => field.trim()), `Empty explanation for ${part}`);
    assert.ok(!value.includes('\uFFFD'), `Corrupted Unicode for ${part}`);
  }
});

test('component data remains in the pre-cached offline app shell', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("'./components.js'"));
});
