import { classifyReading } from './reading-types.js';
import { alignedParts } from './word-furigana.js';
import { writingWords } from './data.js';
import { primaryWritingDeck } from './writing-deck.js';

export const limits = [5000, 10000, 15000, 20000, 30000];
const defaults = new Map(primaryWritingDeck.map(word => [word.studyTargets[0], word]));
const ranked = new Map();
const byId = new Map();

function compare(a, b) {
  return a.frequencyRank - b.frequencyRank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// The same ranked candidates drive selection, rotation and the Common Words controls.
for (const word of writingWords) {
  if (!Number.isInteger(word.frequencyRank) || word.frequencyRank < 1) continue;
  if (!word.reading?.trim() || !word.meaning?.trim() || !word.spelling?.trim()) continue;
  byId.set(word.id, word);
  for (const character of new Set(word.characters)) {
    if (!defaults.has(character) || !word.spelling.includes(character)) continue;
    if (!ranked.has(character)) ranked.set(character, []);
    ranked.get(character).push(word);
  }
}
for (const list of ranked.values()) list.sort(compare);
for (const word of defaults.values()) byId.set(word.id, word);

function valid(character, id) {
  return defaults.has(character) && (defaults.get(character).id === id ||
    ranked.get(character)?.some(word => word.id === id));
}

export function normalizePreferences(value) {
  const primary = {};
  const excluded = {};
  for (const [character, id] of Object.entries(value?.primary ?? {})) {
    if (valid(character, id)) primary[character] = id;
  }
  for (const [character, ids] of Object.entries(value?.excluded ?? {})) {
    if (!Array.isArray(ids)) continue;
    const selected = primary[character] ?? defaults.get(character)?.id;
    const accepted = [...new Set(ids.filter(id => id !== selected && valid(character, id)))];
    if (accepted.length) excluded[character] = accepted;
  }
  return { mode: value?.mode === 'multiple' ? 'multiple' : 'primary',
    paired: value?.paired === true,
    limit: limits.includes(value?.limit) ? value.limit : 20000, primary, excluded };
}

export function legacyPreferences(storage) {
  const primary = {};
  const prefix = 'kanji-practice.primary-word.';
  for (const key of Object.keys(storage)) {
    if (!key.startsWith(prefix)) continue;
    const character = key.slice(prefix.length);
    let saved;
    try { saved = JSON.parse(storage.getItem(key)); } catch { continue; }
    const match = ranked.get(character)?.find(word =>
      word.spelling === saved?.spelling && word.reading === saved?.reading);
    if (match) primary[character] = match.id;
  }
  return normalizePreferences({ primary, mode: storage.getItem('kanji-practice.writing-mode') });
}

export function primaryTerm(character, preferences) {
  return byId.get(preferences.primary[character]) ?? defaults.get(character);
}

export function commonTerms(character, preferences) {
  const terms = ranked.get(character) ?? [];
  const primary = primaryTerm(character, preferences);
  return terms.some(word => word.id === primary.id) ? terms : [...terms, primary];
}

export function termState(character, word, preferences) {
  if (primaryTerm(character, preferences).id === word.id) return 'primary';
  if (!(word.frequencyRank <= preferences.limit)) return 'outside';
  return preferences.excluded[character]?.includes(word.id) ? 'excluded' : 'included';
}

// All eligible words are included by default. Only exclusions need storage.
function include(preferences, character, id) {
  const ids = preferences.excluded[character]?.filter(other => other !== id);
  if (ids?.length) preferences.excluded[character] = ids;
  else delete preferences.excluded[character];
}

export function editTerm(preferences, character, word, mode) {
  if (!valid(character, word.id)) return preferences;
  const state = termState(character, word, preferences);
  if (state === 'primary' || (mode !== 'primary' && state === 'outside')) return preferences;
  const next = structuredClone(preferences);
  if (mode === 'primary') next.primary[character] = word.id;
  if (mode === 'primary' || state === 'excluded') include(next, character, word.id);
  else (next.excluded[character] ??= []).push(word.id);
  return next;
}

export function mostFrequent(preferences) {
  const next = structuredClone(preferences);
  let changed = 0;
  let missing = 0;
  for (const character of defaults.keys()) {
    const best = ranked.get(character)?.[0];
    if (!best) {
      missing++;
      continue;
    }
    if (primaryTerm(character, preferences).id === best.id) continue;
    next.primary[character] = best.id;
    include(next, character, best.id);
    changed++;
  }
  return { next, changed, missing };
}

export function nextTerm(character, preferences, reviews) {
  const primary = primaryTerm(character, preferences);
  if (preferences.mode === 'primary') return primary;
  const choices = [primary, ...(ranked.get(character) ?? []).filter(word =>
    termState(character, word, preferences) === 'included')];
  if (choices.length === 1) return primary;
  const remaining = new Set(choices.map(word => word.id));
  for (let i = reviews.length - 1; i >= 0 && remaining.size > 1; i--) {
    const review = reviews[i];
    if (!review.practice && review.character === character) remaining.delete(review.wordId);
  }
  return choices.find(word => remaining.has(word.id));
}

// The scheduled word owns the review. Its companion is only a second clue.
export function readingPair(character, word, preferences, reference) {
  if (!preferences.paired) return null;
  const typeOf = term => alignedParts(term)
    ? classifyReading(character, term.spelling, term.reading, term.readingParts, reference)
    : 'other';
  const type = typeOf(word);
  if (type === 'other') return null;
  const opposite = type === 'kun' ? 'on' : 'kun';
  const companion = commonTerms(character, preferences).find(term => {
    if (term.reading === word.reading) return false;
    const state = termState(character, term, preferences);
    return (state === 'included' || state === 'primary') && typeOf(term) === opposite;
  });
  if (!companion) return null;
  const terms = { [type]: word, [opposite]: companion };
  return [{ label: '訓読み', word: terms.kun }, { label: '音読み', word: terms.on }];
}
