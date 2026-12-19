import { writingWords } from './data.js';
import { officialExamples } from './official-examples.js';
import { primaryWritingIds, writingCueOverrides } from './writing-curriculum.js';

const byId = new Map(writingWords.map(word => [word.id, word]));
const primaryTargetById = new Map(Object.entries(primaryWritingIds).map(([character, id]) => [id, character]));

export const primaryWritingDeck = Object.entries(primaryWritingIds).map(([character, id]) => ({
  ...byId.get(id),
  ...writingCueOverrides.get(id),
  studyTargets: [character],
}));

const preferencePrefix = 'kanji-practice.primary-word.';
const primaryIndexes = new Map(primaryWritingDeck.map((word, i) => [word.studyTargets[0], i]));

function preferredWord(character) {
  const original = primaryWritingDeck[primaryIndexes.get(character)];
  try {
    const saved = JSON.parse(localStorage.getItem(preferencePrefix + character));
    if (typeof saved?.spelling !== 'string' || !saved.spelling.includes(character) ||
        typeof saved.reading !== 'string' || !saved.reading || typeof saved.meaning !== 'string') return original;
    const { spelling, reading, meaning, readingParts } = saved;
    return {
      id: `primary:${character}:${spelling}:${reading}`, spelling, reading, meaning, readingParts,
      characters: [...new Set([...spelling].filter(c => /\p{Script=Han}/u.test(c)))],
      studyTargets: [character],
    };
  } catch { return original; }
}

export function primaryWordChoices(character) {
  const original = primaryWritingDeck[primaryIndexes.get(character)];
  return {
    original,
    selected: preferredWord(character),
    save(word) {
      const key = preferencePrefix + character;
      if (word.spelling === original.spelling && word.reading === original.reading) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(word));
    },
  };
}

export function preferredWritingDeck() {
  const deck = primaryWritingDeck.slice();
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(preferencePrefix)) continue;
      const character = key.slice(preferencePrefix.length);
      if (primaryIndexes.has(character)) deck[primaryIndexes.get(character)] = preferredWord(character);
    }
  } catch { /* Use curriculum words when preferences are unavailable. */ }
  return deck;
}

const asHiragana = text => text.replace(/[ァ-ヶ]/gu, kana => String.fromCharCode(kana.charCodeAt(0) - 96));

function commonTargets(word) {
  const priority = word.dictionaryPriority;
  if (priority?.usageFlags?.length || !word.readingParts || word.readingParts.join('') !== word.reading) return [];
  const spelling = [...word.spelling];
  const common = !word.id.startsWith('jmdict:') || priority?.flags?.some(flag =>
    /^(ichi[12]|news[12]|spec[12]|gai[12])$/.test(flag)) || priority?.frequencyBand <= 20;
  if (!common) return [];
  return word.characters.filter(character => {
    const index = spelling.indexOf(character);
    const part = word.readingParts[index];
    return officialExamples[character]?.examples.some(([reading]) => {
      const kana = asHiragana(reading);
      return part === kana || kana === part + spelling.slice(index + 1).join('');
    });
  });
}

export const multipleWritingDeck = writingWords.flatMap(original => {
  const word = { ...original, ...writingCueOverrides.get(original.id) };
  const primary = primaryTargetById.get(word.id);
  const studyTargets = commonTargets(word);
  if (primary && !studyTargets.includes(primary)) studyTargets.push(primary);
  return studyTargets.length ? [{ ...word, studyTargets }] : [];
});
