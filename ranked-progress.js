import { gradeSchedule, isDue, streakLevels, minimumIncorrectSeparation } from './study.js';

const key = 'kanji-practice.vocabulary.ranked.v1';
const prefix = 'kanji-practice.vocabulary.known.';
const memorizedState = previous => ({ memorized: true, correctStreak: previous?.correctStreak ?? 0, due: null });
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8.64e15;

export function nextCard(cards, states, now = Date.now()) {
  let due, fresh;
  for (const card of cards) {
    const state = states[card.id];
    if (!state) fresh ??= card;
    if (isDue(state, now) && (!due || state.due < states[due.id].due)) due = card;
  }
  return due ?? fresh;
}

export function gradeCard(states, id, grade, now = Date.now()) {
  if (!['correct', 'incorrect', 'memorized'].includes(grade)) throw Error('Unknown grade');
  // Kanji retries unlock after ten distinct other items, including across sessions.
  for (const [other, state] of Object.entries(states)) {
    if (!state?.since || other === id || state.since.includes(id)) continue;
    state.since.push(id);
    if (state.since.length === minimumIncorrectSeparation) {
      state.due = now;
      delete state.since;
    }
  }
  if (grade === 'memorized') {
    states[id] = memorizedState(states[id]);
  } else {
    states[id] = { ...gradeSchedule(states[id], grade, now), memorized: false };
    if (grade === 'incorrect') states[id].since = [];
  }
}

export function vocabularyProgress(cards, legacyWords, storage) {
  const byForm = new Map(cards.map(card => [card.lemma + '\t' + card.reading, card]));
  const cardIds = new Set(cards.map(card => card.id));
  const aliases = new Map();
  const legacyIds = new Set(legacyWords.map(word => word.id));
  for (const word of legacyWords) {
    const card = byForm.get(word.spelling + '\t' + word.reading);
    const entry = word.jmdictId ?? word.frequencyEntryId;
    if (card && (entry ? String(entry) === card.entry : !card.ambiguousForm)) aliases.set(word.id, card.id);
  }

  function validState(s) {
    if (s === null) return true; // Explicitly returned to the new-word queue.
    if (!record(s) || typeof s.memorized !== 'boolean' ||
        !Number.isInteger(s.correctStreak) || s.correctStreak < 0 || s.correctStreak > streakLevels) return false;
    if (s.memorized) return s.due === null && s.since === undefined;
    if (s.lastGrade === 'correct') return s.correctStreak > 0 && validTime(s.due) && s.since === undefined;
    if (s.lastGrade !== 'incorrect' || s.correctStreak !== 0) return false;
    if (s.due !== null) return validTime(s.due) && s.since === undefined;
    return Array.isArray(s.since) && new Set(s.since).size === s.since.length &&
      s.since.length < minimumIncorrectSeparation && s.since.every(id => cardIds.has(id));
  }
  function validate(data) {
    if (data?.version !== 1 || !record(data.states) || !record(data.legacy) ||
        Object.entries(data.states).some(([id, s]) => !cardIds.has(id) || !validState(s)) ||
        Object.entries(data.legacy).some(([id, v]) => !legacyIds.has(id) || typeof v !== 'boolean')) {
      throw Error('Invalid vocabulary progress');
    }
    return data;
  }
  function read() {
    const raw = storage.getItem(key);
    const data = raw === null ? { version: 1, states: {}, legacy: {} } : validate(JSON.parse(raw));
    // Older single-word keys stay readable until an explicit new decision supersedes them.
    for (let i = 0; i < storage.length; i++) {
      const oldKey = storage.key(i);
      if (!oldKey?.startsWith(prefix)) continue;
      const id = oldKey.slice(prefix.length);
      if (legacyIds.has(id) && !Object.hasOwn(data.legacy, id) && storage.getItem(oldKey) === '1') data.legacy[id] = true;
    }
    for (const [id, learned] of Object.entries(data.legacy)) {
      const alias = aliases.get(id);
      if (alias && learned && !Object.hasOwn(data.states, alias)) data.states[alias] = memorizedState();
    }
    return data;
  }
  async function change(update) {
    const save = () => {
      const data = read();
      update(data);
      storage.setItem(key, JSON.stringify(validate(data)));
      return data;
    };
    return globalThis.navigator?.locks ? navigator.locks.request(key, save) : save();
  }
  function known(data) {
    return [...legacyIds].filter(id => aliases.has(id)
      ? data.states[aliases.get(id)]?.memorized : data.legacy[id]);
  }
  function setLegacy(data, id, learned) {
    data.legacy[id] = learned;
    const alias = aliases.get(id);
    if (!alias) return;
    const state = data.states[alias];
    if (learned) {
      data.states[alias] = memorizedState(state);
    } else if (state?.memorized || !state) {
      data.states[alias] = null;
    }
  }
  function restore(saved) {
    if (saved?.type !== 'kanji-practice.vocabulary' || !Array.isArray(saved.known) ||
        saved.known.some(id => !legacyIds.has(id)) || ![undefined, 2].includes(saved.version)) throw Error('Invalid backup');
    if (saved.version === 2) validate(saved.ranked);
    return change(data => {
      for (const id of saved.known) setLegacy(data, id, true);
      if (saved.version === 2) {
        Object.assign(data.states, saved.ranked.states);
        Object.assign(data.legacy, saved.ranked.legacy);
      }
    });
  }
  return { read, change, known, setLegacy, restore };
}
