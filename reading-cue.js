import { alignedParts } from './word-furigana.js';

export function readingCue(word, targets) {
  const spelling = [...word.spelling];
  const tested = new Set(targets);
  const { reading, readingParts } = word;
  if (!alignedParts(word)) {
    const positions = spelling.map(c => tested.has(c) ? '●' : /\p{Script=Han}/u.test(c) ? '○' : c);
    const complete = spelling.every(character => tested.has(character));
    return {
      parts: [{ text: reading, tested: complete }],
      hint: !complete && positions.includes('●') ? positions.join(' ') : '',
    };
  }
  const parts = [];
  for (const [index, text] of readingParts.entries()) {
    const underline = tested.has(spelling[index]);
    const previous = parts.at(-1);
    if (!underline && previous?.tested === false) previous.text += text;
    else parts.push({ text, tested: underline });
  }
  return { parts, hint: '' };
}
