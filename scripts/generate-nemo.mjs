import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Run against a local VOICEVOX Nemo CPU engine. No microphone input.
const engine = 'http://127.0.0.1:' + (process.env.NEMO_PORT || 50121);
const target = process.argv[2] || 'pronunciation';
const sentence = '昨日、映画を見ました。';
const kana = "キノオ'、エエガオ'/ミマ'_シタ";
const names = {female:'女声6', male:'男声1'};

async function api(path, params, body) {
  const response = await fetch(engine+'/'+path+'?'+new URLSearchParams(params), {
    method: params ? 'POST' : 'GET',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error(path+' '+await response.text());
  return path === 'synthesis' ? Buffer.from(await response.arrayBuffer()) : response.json();
}

function validate(phrases) {
  assert.deepEqual(phrases.map(p=>p.accent),[3,4,2]);
  assert.deepEqual(phrases.map(p=>p.moras.map(m=>m.text).join('')),['キノオ','エエガオ','ミマシタ']);
  assert.deepEqual(phrases.map(p=>Boolean(p.pause_mora)),[true,false,false]);
  assert.deepEqual(phrases.flatMap(p=>p.moras.map(m=>m.vowel)),
    ['i','o','o','e','e','a','o','i','a','I','a']);
}

// At normal speed the decoder rounds each phoneme to whole 256-sample frames.
function alignment(query, wav) {
  const fps = 24000/256;
  let frames = Math.round(query.prePhonemeLength*fps);
  const starts = [];
  let pause;
  for (const phrase of query.accent_phrases) {
    for (const m of phrase.moras) {
      starts.push(frames/fps);
      frames += Math.round((m.consonant_length || 0)*fps)+Math.round(m.vowel_length*fps);
    }
    if (phrase.pause_mora) {
      pause = frames/fps;
      frames += Math.round(phrase.pause_mora.vowel_length*fps);
    }
  }
  const end = wav.readUInt32LE(wav.indexOf('data')+4)/wav.readUInt32LE(28);
  assert.ok(Math.abs((frames+Math.round(query.postPhonemeLength*fps))/fps-end)<.012);
  return {starts,end,pause};
}

await mkdir(target,{recursive:true});
const speakers = await api('speakers');
const version = await api('version');
const metadata = {};
for (const [key,name] of Object.entries(names)) {
  const speaker = speakers.find(s=>s.name===name).styles.find(s=>s.name==='ノーマル').id;
  const query = await api('audio_query',{text:sentence,speaker});
  const phrases = await api('accent_phrases',{text:kana,is_kana:true,speaker});
  validate(phrases);
  // Set the guide tones in semitones relative to this speaker's voiced
  // register. Nemo represents pitch as ln(Hz), and zero denotes devoicing.
  const moras = phrases.flatMap(p=>p.moras);
  const register = moras.map(m=>m.pitch).filter(Boolean).sort((a,b)=>a-b)[4];
  const female = key === 'female';
  const tones = [-2,1,1, -2,1.3,1.3,1, -2,1,null,female ? -2.8 : -2.5];
  moras.forEach((m,i)=>{
    m.pitch = tones[i] == null ? 0 : register + tones[i]*Math.LN2/12;
    if (i === 9) return;
    let minimum = .085;
    if (i === 3) minimum = female ? .115 : .155;
    if (i === 10 && !female) minimum = .185;
    m.vowel_length = Math.max(m.vowel_length,minimum);
  });
  phrases[0].pause_mora.vowel_length = .16;
  Object.assign(query,{accent_phrases:phrases,speedScale:1,pitchScale:0,intonationScale:1,
    volumeScale:1,outputSamplingRate:24000,outputStereo:false,pauseLength:null,pauseLengthScale:1});
  const wav = await api('synthesis',{speaker,enable_interrogative_upspeak:false},query);
  metadata[key] = {name,speaker,...alignment(query,wav)};
  console.log(key,speaker,metadata[key].end);
  await writeFile(join(target,key+'.wav'),wav);
}
const data = {version,kana,voices:metadata};
await writeFile(join(target,'nemo.js'),'export const nemo = '+JSON.stringify(data,null,2)+';\n');
