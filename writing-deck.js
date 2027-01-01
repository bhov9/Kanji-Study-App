import { writingWords } from './data.js';
import { primaryWritingIds } from './writing-curriculum.js';

const byId = new Map(writingWords.map(word => [word.id, word]));

export const primaryWritingDeck = Object.entries(primaryWritingIds).map(([character, id]) => ({
  ...byId.get(id),
  studyTargets: [character],
}));
