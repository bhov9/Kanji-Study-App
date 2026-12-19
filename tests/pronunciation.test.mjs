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

import { voices, reading } from '../pronunciation/sentence.js';
import { position } from '../pronunciation/graph.js';

for (const [name,voice] of Object.entries(voices)) {
  test(name+' has a continuous marker and a measured reference at each speed', () => {
    const bytes = readFileSync(new URL('../pronunciation/'+name+'.wav',import.meta.url));
    const hz = bytes.readUInt32LE(24);
    const start = bytes.indexOf('data')+8;
    const sound = Float32Array.from(new Int16Array(bytes.buffer,bytes.byteOffset+start,
      (bytes.length-start)/2), x=>x/32768);
    const contour = analyzer(hz)(sound);
    assert.ok(Math.abs(sound.length/hz-voice.end)<.002);
    assert.equal(voice.starts.length,reading.length);
    assert.equal(position(voice,0),0);
    assert.equal(position(voice,voice.end),11);
    for (let i=1; i<=voice.end*1000; i++) {
      const delta = position(voice,i/1000)-position(voice,(i-1)/1000);
      assert.ok(delta >= 0 && delta < .03);
    }
    for (const speed of [1,.9,.75,.5]) {
      const slower = Array.from({length:Math.round(contour.length/speed)},(_,i)=>
        contour[Math.round(i*speed)] ?? null);
      assert.ok(compare(contour,slower,speed).score >= 95);
    }
  });
}
