import { curriculumGrades, groups } from './curriculum.js';
const hour = 60 * 60_000;
const day = 24 * hour;
const outcomes = ['correct', 'incorrect', 'memorized'];
const correctIntervals = [1, 3, 7, 14, 28, 28];
export const streakLevels = correctIntervals.length;
const maxDate = 8.64e15;

export const minimumIncorrectSeparation = 10;
export const minimumSkippedSeparation = 10;
export const freshProgress = () => ({
  version: 4, newPerDay: 5, characters: {}, reviews: [], skipped: [],
});

export function startOfDay(now) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

export function gradeSchedule(previous, outcome, at) {
  const correctStreak = outcome === 'correct' ? Math.min((previous?.correctStreak ?? 0) + 1, correctIntervals.length) : 0;
  const due = correctStreak ? Math.min(at + correctIntervals[correctStreak - 1] * day, maxDate) : null;
  return { correctStreak, lastGrade: outcome, due };
}

export function lastGradeLabel(state) {
  if (state?.lastGrade === 'incorrect') return 'Incorrect';
  if (!state?.correctStreak) return 'Not yet graded';
  return state.correctStreak === correctIntervals.length ? 'Ready to mark as memorized' : `Correct ${state.correctStreak}`;
}

export function isDue(state, now) {
  return state && !state.memorized && state.due !== null && state.due <= now;
}

function releaseMissedReviews(characters, reviews) {
  const pending = new Set(Object.entries(characters).filter(([, state]) =>
    state.lastGrade === 'incorrect' && (state.memorized ? state.pausedDue : state.due) === null).map(([character]) => character));
  if (!pending.size) return;
  // Legacy backups can retain log entries out of timestamp order.
  if (reviews.some((review, index) => index > 0 && review.at < reviews[index - 1].at)) {
    reviews = [...reviews].sort((a, b) => a.at - b.at);
  }
  const misses = new Map();
  for (const [index, review] of reviews.entries()) {
    if (!review.practice && review.outcome === 'incorrect' && pending.has(review.character)) misses.set(review.character, index);
  }
  for (const [character, index] of misses) {
    const miss = reviews[index];
    const others = new Set();
    for (let i = index + 1; i < reviews.length; i++) {
      const review = reviews[i];
      if (review.practice || review.character === character ||
        (review.at === miss.at && review.wordId === miss.wordId)) continue;
      others.add(review.character);
      if (others.size === minimumIncorrectSeparation) {
        const state = characters[character];
        const due = Math.max(miss.at, review.at);
        characters[character] = state.memorized ? { ...state, pausedDue: due } : { ...state, due };
        break;
      }
    }
  }
}

export function unlockedGrade(characters) {
  return groups.find(group => group.characters.some(character => !characters[character]))?.grade ?? groups.length;
}

const studyTargetsFor = word => word.studyTargets ?? word.characters;

// Relax spacing only when no ordinary review can ever unlock the queue.
// A partial deck must not bypass spacing for the rest of the grade.
function blockedPrompt(words, progress, now, deferred) {
  const { characters } = progress;
  if (Object.values(characters).some(state => !state.memorized && state.due > now)) return null;
  const grade = unlockedGrade(characters);
  if (groups[grade - 1].characters.some(c => !characters[c] && !deferred.has(c))) return null;
  const byTarget = new Map();
  for (const word of words) {
    for (const c of studyTargetsFor(word)) byTarget.set(c, word);
  }
  const available = c => byTarget.has(c) && (characters[c]
    ? isDue(characters[c], now) || waitingForRetry(characters[c])
    : curriculumGrades.get(c) === grade);
  let target = [...deferred].find(available);
  if (!target) {
    const missed = new Set();
    for (const review of progress.reviews) {
      if (review.practice || !waitingForRetry(characters[review.character])) continue;
      missed.delete(review.character);
      missed.add(review.character);
    }
    target = [...missed].find(available) ??
      Object.keys(characters).find(c => waitingForRetry(characters[c]) && byTarget.has(c));
  }
  return target ? { word: byTarget.get(target), targets: [target], spacingRelaxed: true } : null;
}

function waitingForRetry(state) {
  return state && !state.memorized && state.lastGrade === 'incorrect' && state.due === null;
}

export function chooseWord(words, progress, now, random = Math.random, priority = () => 0) {
  const { characters, reviews } = progress;
  const tested = progress.reviews.filter(review => !review.practice).length;
  const skipped = new Set((progress.skipped ?? []).filter(item => item.releaseAfter > tested)
    .map(item => item.character));
  const grade = unlockedGrade(characters);
  const matching = eligible => words.map(word => ({
    word, targets: studyTargetsFor(word).filter(character => eligible.has(character) && !skipped.has(character)),
  })).filter(candidate => candidate.targets.length);
  const fresh = new Set();
  const due = new Set();
  for (const character of new Set(words.flatMap(studyTargetsFor))) {
    const state = characters[character];
    if (!state && curriculumGrades.get(character) === grade) fresh.add(character);
    if (isDue(state, now)) due.add(character);
  }

  let lastReview;
  for (let index = reviews.length - 1; index >= 0; index--) {
    if (!reviews[index].practice) {
      lastReview = reviews[index];
      break;
    }
  }
  let candidates = matching(due);
  const reviewing = candidates.length > 0;
  if (!reviewing) candidates = matching(fresh);

  if (!candidates.length) return blockedPrompt(words, progress, now, skipped);
  if (reviewing) {
    // Work within an hour of the oldest due item so randomized reviews cannot
    // keep a long-overdue card behind newer reviews.
    for (const candidate of candidates) {
      candidate.due = Math.min(...candidate.targets.map(character => characters[character].due));
    }
  }

  const alternatives = candidates.filter(candidate => candidate.word.id !== lastReview?.wordId);
  if (alternatives.length) candidates = alternatives;
  if (candidates[0].due !== undefined) {
    const oldest = Math.min(...candidates.map(candidate => candidate.due));
    candidates = candidates.filter(candidate => candidate.due <= oldest + hour);
  }
  const familiar = candidates.filter(({ word }) => word.characters.every(character =>
    characters[character] || curriculumGrades.get(character) <= grade));
  if (familiar.length) candidates = familiar;
  const first = candidates[Math.floor(random() * candidates.length)];
  const alternativesForTarget = candidates.filter(c => c.targets.some(t => first.targets.includes(t)) &&
    priority(c.word) > priority(first.word));
  if (!alternativesForTarget.length) return first;
  const best = Math.max(...alternativesForTarget.map(c => priority(c.word)));
  const preferred = alternativesForTarget.filter(c => priority(c.word) === best);
  return preferred[Math.floor(random() * preferred.length)];
}

export function submitWord(progress, prompt, selections, at = Date.now()) {
  const { word, targets, practice } = prompt;
  if (practice) return progress;
  const grade = unlockedGrade(progress.characters);
  if (!targets.length || targets.some(character =>
    !outcomes.includes(selections.get(character)) ||
    (!progress.characters[character] && curriculumGrades.get(character) !== grade) ||
    (progress.characters[character] && !isDue(progress.characters[character], at) &&
      !(prompt.spacingRelaxed && waitingForRetry(progress.characters[character]))))) {
    throw new Error('The word has incomplete or expired selections');
  }
  const characters = { ...progress.characters };
  const reviews = [...progress.reviews];
  for (const character of targets) {
    const outcome = selections.get(character);
    const previous = characters[character];
    const memorized = outcome === 'memorized';
    const schedule = memorized
      ? { correctStreak: previous?.correctStreak ?? 0, lastGrade: previous?.lastGrade ?? null,
          due: null, pausedDue: previous?.due ?? null }
      : gradeSchedule(previous, outcome, at);
    characters[character] = { memorized, introducedAt: previous ? previous.introducedAt : at, ...schedule };
    reviews.push({ wordId: word.id, character, outcome, at, due: schedule.due });
  }
  releaseMissedReviews(characters, reviews);
  const tested = reviews.filter(review => !review.practice).length;
  return { ...progress, characters, reviews,
    skipped: (progress.skipped ?? []).filter(item => item.releaseAfter > tested && !targets.includes(item.character)) };
}

export function skipWord(progress, prompt, at = Date.now()) {
  if (!prompt?.targets?.length || prompt.targets.some(character =>
    !isKanji(character) || progress.characters[character] && !isDue(progress.characters[character], at))) {
    throw new Error('The word has no eligible kanji to skip');
  }
  const tested = progress.reviews.filter(review => !review.practice).length;
  const skipped = (progress.skipped ?? []).filter(item => item.releaseAfter > tested);
  const existing = new Set(skipped.map(item => item.character));
  const additions = prompt.targets.filter(character => !existing.has(character))
    .map(character => ({ character, releaseAfter: tested + minimumSkippedSeparation }));
  return { ...progress, skipped: [...skipped, ...additions] };
}

export function applyMemorization(progress, changes, now = Date.now()) {
  const characters = { ...progress.characters };
  for (const [character, memorized] of changes) {
    const previous = characters[character];
    if (Boolean(previous?.memorized) === memorized) continue;
    if (memorized) {
      const state = previous ?? { correctStreak: 0, lastGrade: null, introducedAt: null, browserOnly: true };
      characters[character] = { ...state, memorizedAt: now, due: null, pausedDue: state.due ?? null, memorized: true };
    } else if (previous.browserOnly) {
      delete characters[character];
    } else {
      const { pausedDue, memorizedAt, ...state } = previous;
      characters[character] = { ...state, due: pausedDue ?? (state.lastGrade === 'incorrect' ? null : now), memorized: false };
    }
  }
  return { ...progress, characters };
}

export function markMemorized(progress, character) {
  return applyMemorization(progress, [[character, true]]);
}

export function reactivate(progress, character, now = Date.now()) {
  return applyMemorization(progress, [[character, false]], now);
}

const validNewPerDay = value => Number.isInteger(value) && value >= 0 && value <= 20;
const isDate = value => Number.isSafeInteger(value) && value >= 0 && value <= maxDate;
const isKanji = value => typeof value === 'string' && /^\p{Script=Han}$/u.test(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function validCard(card) {
  return card === null || (card && isDate(card.due) && isDate(card.last_review) &&
    Number.isFinite(card.stability) && card.stability > 0 &&
    Number.isFinite(card.difficulty) && card.difficulty >= 1 && card.difficulty <= 10 &&
    [1, 2, 3].includes(card.state) &&
    [card.reps, card.lapses, card.elapsed_days, card.scheduled_days, card.learning_steps].every(isCount));
}

function migrateLegacy(data) {
  if (data.version === 3) {
    return { ...freshProgress(), newPerDay: data.newPerDay, characters: data.characters,
      reviews: data.reviews, skipped: [] };
  }
  const schedules = new Map();
  const introduced = new Map();
  const orderedReviews = [...data.reviews].sort((a, b) => a.at - b.at);
  for (const review of orderedReviews) {
    if (review.practice) continue;
    if (!introduced.has(review.character)) introduced.set(review.character, review.at);
    if (review.outcome !== 'memorized') {
      schedules.set(review.character, gradeSchedule(schedules.get(review.character), review.outcome, review.at));
    }
  }
  const characters = Object.fromEntries(Object.entries(data.characters).map(([character, state]) => {
    const schedule = schedules.get(character);
    const due = schedule ? schedule.due : state.due;
    return [character, {
      memorized: state.memorized,
      ...(state.memorized && isDate(state.memorizedAt) ? { memorizedAt: state.memorizedAt } : {}),
      correctStreak: schedule?.correctStreak ?? 0,
      lastGrade: schedule?.lastGrade ?? null,
      introducedAt: data.version === 1 ? introduced.get(character) ?? null : state.introducedAt,
      due: state.memorized ? null : due,
      ...(state.memorized ? { pausedDue: due } : {}),
      ...(state.browserOnly ? { browserOnly: true } : {}),
    }];
  }));
  releaseMissedReviews(characters, orderedReviews);
  return { ...data, ...freshProgress(), newPerDay: validNewPerDay(data.newPerDay) ? data.newPerDay : 5,
    characters, reviews: data.reviews };
}

function validStreak(state) {
  return isCount(state.correctStreak) && state.correctStreak <= correctIntervals.length &&
    (state.correctStreak ? state.lastGrade === 'correct' : state.lastGrade === null || state.lastGrade === 'incorrect') &&
    (state.introducedAt === null || isDate(state.introducedAt)) &&
    (state.memorized ? state.due === null && (state.pausedDue === null || isDate(state.pausedDue)) :
      state.pausedDue === undefined && (isDate(state.due) || (state.due === null && state.lastGrade === 'incorrect'))) &&
    (state.browserOnly === undefined || (state.browserOnly === true && state.memorized &&
      state.introducedAt === null && state.lastGrade === null && state.pausedDue === null));
}

export function parseProgress(raw) {
  const data = JSON.parse(raw);
  const legacy = data?.version === 1;
  const statesValid = data?.characters && typeof data.characters === 'object' &&
    !Array.isArray(data.characters) && Object.entries(data.characters).every(([character, state]) =>
      isKanji(character) && state && typeof state.memorized === 'boolean' &&
      ([3, 4].includes(data.version) ? validStreak(state) : (state.memorized ? state.due === null : isDate(state.due)) &&
      (legacy ? isCount(state.level) && state.level <= 7 :
        (state.introducedAt === null || isDate(state.introducedAt)) && validCard(state.card) &&
        (state.browserOnly === undefined || (state.browserOnly === true &&
          state.memorized && state.card === null && state.introducedAt === null)))));
  const reviewsValid = Array.isArray(data?.reviews) && data.reviews.every(review =>
    review && typeof review.wordId === 'string' && isKanji(review.character) &&
    isDate(review.at) && outcomes.includes(review.outcome) &&
    (review.practice === undefined || (!legacy && review.practice === true)) &&
    (review.outcome === 'memorized' ? review.due === null :
      isDate(review.due) || (review.due === null &&
        (review.practice === true || ([3, 4].includes(data.version) && review.outcome === 'incorrect')))));
  const skippedValid = data.version !== 4 || Array.isArray(data.skipped) &&
    data.skipped.every(item => item && isKanji(item.character) && isCount(item.releaseAfter)) &&
    new Set(data.skipped.map(item => item.character)).size === data.skipped.length;
  if ((!legacy && (![2, 3, 4].includes(data?.version) || !validNewPerDay(data.newPerDay))) ||
    !statesValid || !reviewsValid || !skippedValid) {
    throw new Error('Unrecognized progress data');
  }
  return data.version === 4 ? data : migrateLegacy(data);
}

export function advancementStats(progress, since, now) {
  // Replay earlier grades to know how many levels a reset actually costs.
  const schedules = new Map();
  const learned = new Set();
  let gained = 0, lost = 0, reviewed = 0;
  for (const { character, at, outcome, practice } of progress.reviews) {
    if (at >= since && at <= now) reviewed++;
    if (practice || at > now || !curriculumGrades.has(character)) continue;
    if (outcome === 'memorized') {
      // Only a quiz mark earns the remaining levels. An editor mark has
      // its own timestamp and must not revive an earlier, undone quiz mark.
      const state = progress.characters[character];
      if (at >= since && state?.memorized && state.memorizedAt == null) learned.add(character);
      continue;
    }
    const previous = schedules.get(character);
    const next = gradeSchedule(previous, outcome, at);
    schedules.set(character, next);
    if (at < since) continue;
    const change = next.correctStreak - (previous?.correctStreak ?? 0);
    if (change > 0) gained += change;
    else lost -= change;
  }

  // The saved streak is paused at the level reached before memorization.
  for (const character of learned) {
    gained += streakLevels - progress.characters[character].correctStreak;
  }

  return { gained, lost, net: gained - lost, learned: learned.size, reviewed };
}

// Build once per Forecast visit. Each column reuses the same cumulative workloads.
export function progressForecast(progress, now = Date.now()) {
  const levels = streakLevels;
  const days = 30;
  const start = new Date(startOfDay(now));
  const month = start.setDate(start.getDate() - days + 1);
  const { gained, lost, net, learned } = advancementStats(progress, month, now);
  const pace = net / days;
  const waits = correctIntervals.map((_, i) =>
    correctIntervals.slice(i, levels - 1).reduce((sum, interval) => sum + interval, 0));
  const work = Array(levels).fill(0);
  let earliest = 0;
  const grades = groups.map(({ grade, label, characters }) => {
    let complete = true;
    for (const character of characters) {
      const state = progress.characters[character];
      if (state?.memorized) continue;
      complete = false;
      const start = state?.correctStreak ?? 0;
      if (start === levels) continue; // Ready to mark immediately.
      const due = Math.max(0, ((state?.due ?? now) - now) / day);
      earliest = Math.max(earliest, due + waits[start]);
      // Each remaining level costs one net advancement. Resets already affect pace.
      for (let i = start; i < levels; i++) work[i]++;
    }
    let sum = 0;
    const cumulative = work.map(value => (sum += value));
    const minimumDays = earliest;
    function finish(rate) {
      if (!sum) return 0;
      if (!(rate > 0)) return null;
      return Math.ceil(Math.max(minimumDays, ...cumulative.map((count, i) =>
        count ? count / rate - 1 + waits[i] : 0)));
    }
    function required(duration) {
      if (!sum) return 0;
      if (duration < minimumDays) return null;
      return Math.ceil(Math.max(...cumulative.map((count, i) =>
        count / Math.max(1, duration + 1 - waits[i]))));
    }
    return { label: grade === 7 ? 'Secondary' : label, complete, finish, required };
  });
  return { gained: gained / days, lost: lost / days, learned: learned / days, pace, grades, now };
}
