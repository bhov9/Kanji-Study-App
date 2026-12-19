import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { analyzer } from '../pronunciation/pitch.js';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] || 'pronunciation');
const {nemo} = await import(pathToFileURL(resolve(dir,'nemo.js')));
for (const [key,{starts,end,pause}] of Object.entries(nemo.voices)) {
  const b = readFileSync(resolve(dir,key+'.wav'));
  const offset = b.indexOf('data')+8;
  const rate = b.readUInt32LE(24);
  const pcm = new Int16Array(b.buffer,b.byteOffset+offset,b.readUInt32LE(offset-4)/2);
  const values = analyzer(rate,true)(Float32Array.from(pcm,s=>s/32768));
  const medians = starts.map((from,i)=>{
    const to = i===2 ? pause : starts[i+1] ?? end;
    const frames = values.filter((v,j)=>v!=null && j*.015+.0225>=from && j*.015+.0225<to).sort((a,b)=>a-b);
    return frames.length ? frames[Math.floor(frames.length/2)] : null;
  });
  console.log(key,medians.map(v=>v?.toFixed(1) ?? '—').join(' '));
  // Check the voiced landmarks only. A window at the onset of devoiced
  // し can still contain the preceding vowel, so compare ま with た.
  for (const [lower,higher] of [[0,1],[0,2],[3,4],[3,5],[3,6],[7,8],[10,8]]) {
    assert.ok(medians[lower] != null && medians[higher] != null &&
      medians[higher] > medians[lower], key+' needs acoustic review at mora '+(higher+1));
  }
}
