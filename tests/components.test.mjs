import { compoundFamilies, similar } from '../components.js';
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

test('shared standard on readings distinguish a visual match from a sound match', () => {
  const [family] = compoundFamilies('軽');
  assert.equal(family.part, '圣');
  assert.ok(family.family.has('怪'));
  assert.deepEqual(new Set(family.shared.find(([sound]) => sound === 'けい')[1]), new Set('軽径経茎'));
  assert.equal(similar('節')[0], '即');
});

test('all shared compounds precede basic matches, including families larger than eight', () => {
  const characters = groups.flatMap(group => group.characters);
  const families = new Map();
  for (const c of characters) {
    for (const part of shapes[c]?.split(' ')[1] ?? '') {
      if (!families.has(part)) families.set(part, new Set(characters.includes(part) ? [part] : []));
      families.get(part).add(c);
    }
  }
  let largest = 0;
  for (const c of characters) {
    const expected = new Set();
    for (const family of families.values()) {
      if (family.has(c)) for (const k of family) if (k !== c) expected.add(k);
    }
    if (!expected.size) continue;
    largest = Math.max(largest, expected.size);
    const result = similar(c);
    assert.deepEqual(new Set(result.slice(0, expected.size)), expected, c);
    assert.equal(result.length, new Set(result).size);
  }
  assert.ok(largest > 8);
});
