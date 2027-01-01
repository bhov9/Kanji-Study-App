import { readingNotes } from './teaching.js';
import { officialExamples } from './official-examples.js';

export function splitKunReading(reading) {
  const [stem, okurigana = ''] = reading.split('.');
  return { stem, okurigana };
}

export function appendDictionaryReadings(container, reference, headingTag, character) {
  const field = (title, text) => {
    const heading = document.createElement(headingTag);
    heading.textContent = title;
    const value = document.createElement('p');
    value.textContent = text;
    container.append(heading, value);
  };
  const official = officialExamples[character];
  if (official) {
    field('Stroke count', String(official.strokes));
  }
  const note = readingNotes.get(character);
  if (note) field(...note);
  const title = document.createElement(headingTag);
  title.textContent = 'Dictionary readings';
  container.append(title);
  for (const [title, readings] of [
    ['On’yomi', reference?.on], ['Kun’yomi', reference?.kun], ['Name readings (nanori)', reference?.names],
  ]) {
    if (!readings?.length) continue;
    const heading = document.createElement(headingTag);
    heading.textContent = title;
    const value = document.createElement('p');
    value.lang = 'ja';
    readings.forEach((reading, index) => {
      if (index) value.append('、');
      const { stem, okurigana } = splitKunReading(reading);
      const kanjiPart = document.createElement('span');
      kanjiPart.className = 'reading-kanji-part';
      kanjiPart.textContent = stem;
      value.append(kanjiPart);
      if (okurigana) {
        const suffix = document.createElement('span');
        suffix.className = 'okurigana';
        suffix.textContent = okurigana;
        value.append(suffix);
      }
    });
    container.append(heading, value);
  }
}
