import { alignedParts } from './word-furigana.js';

function readingVariants(reading) {
  const result = new Set([reading]);
  const voiced = {'か':'が','き':'ぎ','く':'ぐ','け':'げ','こ':'ご','さ':'ざ','し':'じ','す':'ず','せ':'ぜ','そ':'ぞ','た':'だ','ち':'ぢ','つ':'づ','て':'で','と':'ど','は':'ば','ひ':'び','ふ':'ぶ','へ':'べ','ほ':'ぼ'};
  if (voiced[reading[0]]) result.add(voiced[reading[0]] + reading.slice(1));
  if (/[くちつ]$/u.test(reading)) result.add(reading.slice(0,-1)+'っ');
  return result;
}

export function classifyReading(character, spelling, reading, parts, reference) {
  const chars = [...spelling];
  const positions = chars.map((c,i) => c === character ? i : -1).filter(i => i >= 0);
  const normalized = value => value.replace(/[ァ-ヶ]/gu,c => String.fromCharCode(c.charCodeAt(0)-96)).replace(/-/gu,'');
  const kun = (reference?.kun ?? []).flatMap(value => {
    const [stem, suffix=''] = normalized(value).split('.');
    return [stem,stem+suffix].filter(Boolean);
  });
  const on = (reference?.on ?? []).map(normalized).filter(Boolean);
  let observed = [];
  if (alignedParts({ spelling, reading, readingParts: parts })) {
    observed = positions.map(i => parts[i]).filter(Boolean);
  } else if (chars.filter(c => /\p{Script=Han}/u.test(c)).length === 1 && positions.length === 1) {
    const i = positions[0], prefix = chars.slice(0,i).join(''), suffix = chars.slice(i+1).join('');
    if (reading.startsWith(prefix) && reading.endsWith(suffix) && reading.length > prefix.length+suffix.length)
      observed = [reading.slice(prefix.length,reading.length-suffix.length)];
  }
  if (!observed.length) return 'other';
  const matches = (part, list) => list.some(value => readingVariants(value).has(part));
  const types = observed.map(part => {
    const k = matches(part,kun), o = matches(part,on);
    return k && !o ? 'kun' : o && !k ? 'on' : 'other';
  });
  return types.every(t => t === types[0]) ? types[0] : 'other';
}
