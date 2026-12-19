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
