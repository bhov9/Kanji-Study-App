import { nemo } from './nemo.js';

export const reading = 'きのうえいがをみました';

// Seconds from JP-Extra phoneme alignment (512 samples per hop at 44.1 kHz).
// Each onset includes the transition into its consonant or vowel.
function timing(starts,end,pause) {
  const movie = starts[3], verb = starts[7];
  return {starts,end,pause,phrases:[[0,pause ?? movie],[movie,verb],[verb,end]]};
}
export const voices = {
  ...Object.fromEntries(Object.entries(nemo.voices).map(([name,{starts,end,pause}]) =>
    [name,timing(starts,end,pause)])),
  relaxed: timing([.104,.267,.453,.546,.650,.697,.871,.998,1.173,1.300,1.440],1.800),
  neutral: timing([.081,.244,.430,.522,.639,.708,.894,.998,1.149,1.277,1.382],1.672),
  movie: timing([.081,.209,.372,.917,1.045,1.103,1.277,1.370,1.498,1.591,1.695],1.950,.453),
};

const patterns = [
  ['昨日','きのう',0,'平板型','Adverbial'],
  ['昨日','きのう',2,'中高型','Often nominal'],
  ['映画','えいが',0,'平板型',''],
  ['映画','えいが',1,'頭高型','Also standard'],
  ['見ました','みました',2,'中高型','Drop after ま'],
];

export function showAccents(root) {
  root.replaceChildren();
  for (const [word,kana,n,type,note] of patterns) {
    const row = document.createElement('div');
    const label = document.createElement('div');
    label.textContent = word;
    if (note) {
      const info = document.createElement('small');
      info.textContent = note;
      label.append(info);
    }
    const diagram = document.createElement('span');
    diagram.lang = 'ja';
    const levels = [];
    [...kana].forEach((k,i) => {
      const mora = document.createElement('b');
      mora.textContent = k;
      const high = n === 1 ? i === 0 : i > 0 && (!n || i < n);
      if (high) mora.className = 'high';
      levels.push(k+(high ? ' high' : ' low'));
      diagram.append(mora);
    });
    diagram.setAttribute('role','img');
    diagram.setAttribute('aria-label',levels.join(', '));
    row.append(label,diagram,'['+n+'] '+type);
    root.append(row);
  }
}
