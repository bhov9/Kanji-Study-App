export function wordFuriganaParts(word) {
  const spelling = [...(word?.spelling ?? '')];
  const mapped = Array.isArray(word?.readingParts) && word.readingParts.length === spelling.length &&
    word.readingParts.every(part => typeof part === 'string' && part.length > 0) &&
    word.readingParts.join('') === word.reading;
  if (!mapped) return [{ kanji: word.spelling, reading: word.reading }];

  const parts = [];
  for (const [index, character] of spelling.entries()) {
    if (/\p{Script=Han}/u.test(character)) {
      parts.push({ kanji: character, reading: word.readingParts[index] });
    } else {
      const previous = parts.at(-1);
      if (previous?.text !== undefined) previous.text += character;
      else parts.push({ text: character });
    }
  }
  return parts;
}
