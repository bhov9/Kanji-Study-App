export function alignedParts({ spelling, reading, readingParts }) {
  return Array.isArray(readingParts) && readingParts.length === [...spelling].length &&
    readingParts.every(part => typeof part === 'string' && part.length > 0) &&
    readingParts.join('') === reading ? readingParts : null;
}

export function wordFuriganaParts(word) {
  const spelling = [...word.spelling];
  const mapped = alignedParts(word);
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

export function rubyWord(spelling, reading, readingParts, className) {
  const word = document.createElement('span');
  word.className = className;
  word.lang = 'ja';
  for (const part of wordFuriganaParts({ spelling, reading, readingParts })) {
    if (part.text) word.append(part.text);
    else {
      const ruby = document.createElement('ruby');
      const rt = document.createElement('rt');
      rt.textContent = part.reading;
      ruby.append(part.kanji, rt);
      word.append(ruby);
    }
  }
  return word;
}
