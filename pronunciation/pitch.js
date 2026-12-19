import { PitchDetector } from './pitchy.js';

const median = values => values.sort((a,b) => a-b)[Math.floor(values.length/2)];

// Process only new windows while recording. Each frame retains its position,
// including gaps, so unvoiced consonants never become interpolated pitches.
export function analyzer(rate, keepTiming = false) {
  const size = Math.round(rate * .045);
  const hop = Math.round(rate * .015);
  const detector = PitchDetector.forFloat32Array(size);
  const raw = [];
  let next = 0;
  return samples => {
    for (; next + size <= samples.length; next += hop) {
      const window = samples.subarray(next, next + size);
      let energy = 0;
      for (const x of window) energy += x*x;
      const [hz, clarity] = energy / size > .003 ** 2 ? detector.findPitch(window, rate) : [];
      raw.push(clarity >= .85 && hz >= 60 && hz <= 600 ? hz : null);
    }
    const smooth = raw.map((hz,i) => {
      if (!hz) return null;
      const near = raw.slice(Math.max(0,i-2), i+3).filter(Boolean);
      return near.length >= 3 ? median(near) : null;
    });
    const voiced = smooth.filter(Boolean);
    if (!voiced.length) return keepTiming ? smooth : [];
    const base = median(voiced);
    const frames = keepTiming ? smooth : smooth.slice(smooth.findIndex(Boolean), smooth.findLastIndex(Boolean)+1);
    return frames.map((hz,i) => {
      if (!hz) return null;
      const mean = ((frames[i-1] || hz) + 2*hz + (frames[i+1] || hz))/4;
      return 12*Math.log2(mean/base);
    });
  };
}

// Match the comma only when both speakers pause. Use voicing alone to
// choose the anchor so the measured pitch error cannot influence alignment.
function pause(points) {
  let start = 0;
  for (let i=0; i<points.length; i++) {
    if (points[i] == null) continue;
    if (i-start >= 10 && start >= .09*points.length && start <= .34*points.length &&
        i < .59*points.length) return [start,i];
    start = i+1;
  }
}

function stretch(points, length) {
  return Array.from({length}, (_,i) => points[Math.round(i*(points.length-1)/(length-1))]);
}

export function compare(reference, take, speed = 1) {
  const retry = { line: take, score: null, differences: [] };
  const tempo = take.length * speed / reference.length;
  if (tempo < .55 || tempo > 1.9) return retry;
  const a = pause(reference), b = pause(take);
  let line = stretch(take,reference.length);
  if (a && b && b[0]/a[0] > .5 && b[0]/a[0] < 2 &&
      (take.length-b[1])/(reference.length-a[1]) > .5 &&
      (take.length-b[1])/(reference.length-a[1]) < 2) {
    line = [...stretch(take.slice(0,b[0]),a[0]), ...Array(a[1]-a[0]).fill(null),
      ...stretch(take.slice(b[1]),reference.length-a[1])];
  }
  const errors = reference.map((p,i) => p == null || line[i] == null ? null : Math.abs(p-line[i]));
  const matches = errors.filter(x => x != null);
  const voiced = reference.filter(x => x != null).length;
  const values = take.filter(x => x != null);
  if (Math.max(...values)-Math.min(...values) < .5 ||
      matches.length < Math.max(35, voiced*.55) ||
      values.length < 32 ||
      [0,1,2].some(n => errors.slice(Math.floor(n*line.length/3), Math.floor((n+1)*line.length/3))
        .filter(x => x != null).length < 5)) return retry;
  // Allow small differences in sentence intonation without changing F0.
  const mae = matches.reduce((a,b) => a+Math.max(0,b-.35),0) / matches.length;
  const differences = [];
  let start = 0;
  for (let i=0; i<=errors.length; i++) {
    if (errors[i] >= 2.5) continue;
    if (i-start >= 4) differences.push([start,i]);
    start = i+1;
  }
  return { line, differences, score: Math.max(0, Math.round(100-12*mae)) };
}
