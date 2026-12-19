import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzer, compare } from '../pronunciation/pitch.js';

const wav = readFileSync(new URL('../pronunciation/movie.wav', import.meta.url));
const rate = wav.readUInt32LE(24);
const pcm = wav.indexOf('data') + 8;
const samples = Float32Array.from(new Int16Array(wav.buffer, wav.byteOffset+pcm, (wav.length-pcm)/2), x=>x/32768);
const reference = analyzer(rate)(samples);

test('actual reference, streamed in chunks, matches itself', () => {
  assert.ok(reference.length > 70);
  const stream = analyzer(rate);
  for (let n=4000; n<samples.length; n+=4000) stream(samples.subarray(0,n));
  assert.equal(compare(reference,stream(samples)).score,100);
});

test('a lower register and slower tempo preserve the contour', () => {
  const lower = analyzer(Math.round(rate*.82))(samples);
  assert.ok(compare(reference,lower).score > 90);
  const flipped = reference.map(p=>p == null ? null : -p);
  const result = compare(reference,flipped);
  assert.ok(result.score < 90);
  assert.ok(result.differences.length);
});

test('silence, short samples and sparse matches are unscored', () => {
  for (const take of [analyzer(rate)(new Float32Array(rate)),reference.slice(0,20),
    reference.map((p,i)=>i%4 ? null : p)]) {
    assert.equal(compare(reference,take).score,null);
  }
});

test('a shorter comma pause does not move the following words', () => {
  const take = reference.slice();
  take.splice(take.indexOf(null), 14);
  assert.equal(compare(reference,take).score,100);
  assert.equal(compare(reference,reference.map(()=>0)).score,null);
});
