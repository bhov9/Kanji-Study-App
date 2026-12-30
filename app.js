import { setupHiragana } from './kids/hiragana/board.js';
import { setupVocabulary } from './vocabulary.js';
import { sectionPlans } from './section-plans.js';
import { openPronunciation } from './pronunciation/practice.js';
import { kanjiNotes } from './data.js';
import { primaryWritingDeck } from './writing-deck.js';
import { legacyPreferences, limits, mostFrequent, nextTerm, normalizePreferences } from './writing-preferences.js';
import { setupKanjiBrowser } from './browser.js';
import { curriculumGrades, groups } from './curriculum.js';
import { exampleFor, renderExample } from './examples.js';
import { characterFeedback, feedbackForm, readFeedback, setupFeedbackSummary, validateFeedback, withRestoredFeedback } from './feedback.js';
import { setupHandwriting } from './handwriting.js';
import { createPracticeArea } from './practice-area.js';
import { kanjiReference } from './kanji-reference.js';
import { readingCue } from './reading-cue.js';
import { wordFuriganaParts } from './word-furigana.js';
import { appendDictionaryReadings } from './dictionary-readings.js';
import { setupProgressEditor } from './progress-editor.js';
import {
  applyMemorization, chooseWord, freshProgress, isDue, lastGradeLabel, markMemorized, minimumIncorrectSeparation,
  parseProgress, advancementStats, progressForecast, streakLevels, reactivate, startOfDay, submitWord, unlockedGrade, skipWord,
} from './study.js';

const byId = id => document.getElementById(id);
const storageKey = 'kanji-practice.progress';
const writingModeSelect = byId('writing-word-mode');
const frequencySelect = byId('writing-frequency');
for (const limit of limits) frequencySelect.add(new Option(`Top ${limit.toLocaleString('en-US')} words`, limit));

function renderSettings() {
  const { mode, limit } = progress.writingPreferences;
  writingModeSelect.value = mode;
  frequencySelect.value = limit;
  byId('frequency-setting').hidden = mode !== 'multiple';
}

const labels = { correct: 'Correct', incorrect: 'Incorrect', memorized: 'Memorized' };
const memorizedPercent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
const studyableCharacters = new Set(primaryWritingDeck.flatMap(word => word.studyTargets));
let progress = freshProgress();
let storedProgress;
let storageReadable = true;
let current;
let submitting = false;
let view = 'menu';
const selections = new Map();
const handwriting = setupHandwriting();
const renderFeedbackSummary = setupFeedbackSummary();

function message(id, text) {
  const element = byId(id);
  element.textContent = text;
  element.hidden = !text;
}

function loadProgress() {
  try {
    storedProgress = localStorage.getItem(storageKey);
    progress = storedProgress === null ? freshProgress() : parseProgress(storedProgress);
    progress.writingPreferences = progress.writingPreferences == null
      ? legacyPreferences(localStorage) : normalizePreferences(progress.writingPreferences);
    renderSettings();
    storageReadable = true;
    message('status', '');
  } catch {
    storageReadable = false;
    message('status', 'Saved progress could not be read. Restore a valid backup to continue.');
  }
}

async function save(next, feedback, preferencesOnly = false) {
  const expected = storedProgress;
  const write = () => {
    if (localStorage.getItem(storageKey) !== expected) return false;
    const raw = JSON.stringify(next);
    withRestoredFeedback(feedback, () => localStorage.setItem(storageKey, raw));
    storedProgress = raw;
    progress = next;
    storageReadable = true;
    message('status', '');
    updateStats();
    return true;
  };
  try {
    const saved = navigator.locks ? await navigator.locks.request(storageKey, write) : write();
    if (saved) return true;
    loadProgress();
    if (preferencesOnly) return false;
    showWord();
    message('status', 'Progress changed in another window. The study prompt has been refreshed.');
  } catch {
    message('status', 'Progress could not be saved. Check that browser storage is available, then retry.');
  }
  return false;
}

function updateStats() {
  byId('open-progress-editor').disabled = !storageReadable;
  const now = Date.now();
  const startOfToday = startOfDay(now);
  const states = [...curriculumGrades.keys()].filter(character => progress.characters[character]);
  const introduced = states.filter(character => !progress.characters[character].browserOnly).length;
  const due = states.filter(character => {
    const state = progress.characters[character];
    return studyableCharacters.has(character) && isDue(state, now);
  }).length;
  const memorized = states.filter(character => progress.characters[character].memorized).length;
  byId('introduced').textContent = introduced;
  byId('menu-due').textContent = due;
  byId('due').textContent = due;
  byId('menu-memorized').textContent = memorized;
  const today = advancementStats(progress, startOfToday, now);
  byId('advancements').textContent = today.net;
  byId('today').textContent = today.reviewed;
  byId('coverage').textContent = `${introduced} of ${curriculumGrades.size.toLocaleString()} kanji introduced.`;
  if (byId('progress').open) {
    renderGradeProgress();
    if (!byId('forecast-panel').hidden) renderForecast();
  }
}

const practiceAreas = new Map();

function showWord(focus = false) {
  updateStats();
  for (const area of practiceAreas.values()) area.selectWrite();
  practiceAreas.clear();
  selections.clear();
  byId('answer').hidden = true;
  byId('study-tools').open = false;
  byId('study-tools-content').replaceChildren();
  byId('word-answer').hidden = true;
  byId('reading').hidden = false;
  byId('characters').replaceChildren();
  byId('word-example').hidden = true;
  message('tested-positions', '');
  byId('next').disabled = true;
  byId('skip-word').disabled = true;
  if (view !== 'study') {
    current = null;
    handwriting.reset([]);
    return;
  }
  const now = Date.now();
  // Schedule the kanji first so extra words never increase its review weight.
  current = storageReadable ? chooseWord(primaryWritingDeck, progress, now) : null;
  if (current) {
    const word = nextTerm(current.targets[0], progress.writingPreferences, progress.reviews);
    current.word = { ...word, studyTargets: current.targets };
  }
  handwriting.reset(current?.targets ?? []);
  byId('show-answer').hidden = !current;
  byId('skip-word').hidden = !current;
  byId('skip-word').disabled = !current;
  byId('check-reviews').hidden = Boolean(current || !storageReadable);
  const reading = byId('reading');
  if (current) {
    reading.lang = 'ja';
    const cue = readingCue(current.word, current.targets);
    reading.replaceChildren(...cue.parts.map(({ text, tested }) =>
      tested ? node('u', text) : document.createTextNode(text)));
    message('tested-positions', cue.hint);
    byId('meaning').textContent = current.word.meaning;
    renderExample(byId('word-example'), exampleFor(current.word.id), current.word, false);
  } else {
    reading.removeAttribute('lang');
    reading.textContent = storageReadable ? 'No kanji ready for review' : 'Progress unavailable';
    const waiting = Object.values(progress.characters).some(state =>
      !state.memorized && state.lastGrade === 'incorrect' && state.due === null);
    byId('meaning').textContent = storageReadable
      ? (waiting ? `Missed kanji need ${minimumIncorrectSeparation} other distinct kanji graded before they can return.` :
        'Return later for scheduled reviews.')
      : 'Open Progress to restore a backup.';
  }
  if (focus) reading.focus();
}

const hiragana = setupHiragana(byId('hiragana-view'));
document.querySelectorAll('[data-kids-nav]').forEach(button =>
  button.addEventListener('click', () => navigate(button.dataset.kidsNav)));

let closePronunciation;
window.addEventListener('pagehide', () => {
  if (closePronunciation) navigate('menu');
});
function navigate(nextView) {
  closePronunciation?.();
  closePronunciation = null;
  if (view === 'hiragana') hiragana.stop();
  if (view === 'study') {
    for (const area of practiceAreas.values()) area.selectWrite();
  }
  view = nextView;
  for (const name of ['menu', 'section', 'study', 'browser', 'history', 'sources', 'feedback', 'kids', 'hiragana', 'settings']) byId(`${name}-view`).hidden = name !== view;
  window.scrollTo(0, 0);
  updateStats();
  if (view === 'menu') byId('menu-title').focus({ preventScroll: true });
  if (view === 'study') {
    byId('study-controls').open = false;
    if (!selections.size && !handwriting.hasDraft()) showWord(true);
    else byId(byId('answer').hidden ? 'reading' : 'word-answer').focus();
  }
  if (view === 'hiragana') hiragana.open();
  if (view === 'kids' || view === 'hiragana') byId(view + '-title').focus({ preventScroll: true });
  if (view === 'browser') browser.open();
  if (view === 'settings') byId('settings-title').focus({ preventScroll: true });
  if (view === 'history') byId('history-title').focus({ preventScroll: true });
  if (view === 'sources') byId('sources-title').focus({ preventScroll: true });
  if (view === 'feedback') {
    renderFeedbackSummary();
    byId('feedback-title').focus({ preventScroll: true });
  }
}

function refreshAfterStatusChange(character) {
  if ((!selections.size && !handwriting.hasDraft()) || current?.targets.includes(character)) {
    const hadDraft = selections.size > 0 || handwriting.hasDraft();
    showWord();
    if (hadDraft) message('status', 'The draft was discarded because a kanji in that review changed status.');
  }
}

let studyVocabularyForKanji;
const browser = setupKanjiBrowser(() => progress, () => storageReadable, async (character, memorized) => {
  const next = memorized ? markMemorized(progress, character) : reactivate(progress, character);
  if (!await save(next)) return false;
  refreshAfterStatusChange(character);
  return true;
}, character => studyVocabularyForKanji?.(character));

setupProgressEditor(() => progress, () => storageReadable, async changes => {
  const next = applyMemorization(progress, changes);
  if (!await save(next)) return false;
  const grade = unlockedGrade(next.characters);
  const invalidated = current?.targets.some(character => changes.has(character) ||
    (!next.characters[character] && curriculumGrades.get(character) !== grade));
  if ((!selections.size && !handwriting.hasDraft()) || invalidated) {
    showWord();
  }
  browser.refresh();
  return true;
});

const openVocabulary = setupVocabulary(browser.openDetails);
studyVocabularyForKanji = character => {
  openSection('Vocabulary');
  openVocabulary.studyKanji(character);
};
function openSection(section) {
  navigate('section');
  byId('section-title').textContent = section;
  byId('kanji-section').hidden = section !== 'Kanji';
  byId('vocabulary-section').hidden = section !== 'Vocabulary';
  const placeholder = byId('section-placeholder');
  placeholder.hidden = ['Kanji', 'Vocabulary', 'Pronunciation'].includes(section);
  if (section === 'Pronunciation') closePronunciation = openPronunciation(byId('pronunciation'));
  placeholder.textContent = placeholder.hidden ? '' : 'Reviewed lessons are planned for this section.';
  const items = sectionPlans[section] ?? [];
  byId('section-plan').hidden = !items.length;
  byId('plan-title').textContent = section + ' plan';
  byId('plan-items').replaceChildren(...items.map(item => node('li', item)));
  if (section === 'Vocabulary') openVocabulary.browse();
  byId('section-title').focus();
}
document.querySelectorAll('[data-section]').forEach(button =>
  button.addEventListener('click', () => openSection(button.dataset.section)));
byId('section-plan').onclick = () => byId('plan-dialog').showModal();
async function showComponents(trigger, character) {
  try {
    const { openComponents } = await import('./components.js');
    if (trigger.isConnected && !byId('components-dialog').open) openComponents(character);
  } catch (error) {
    console.warn('Components unavailable', error);
    window.alert('Components could not load. Reconnect and reopen the app.');
  }
}
byId('open-components').onclick = event => showComponents(event.currentTarget);
byId('section-progress').onclick = () => byId('open-progress').click();
byId('open-settings').addEventListener('click', () => navigate('settings'));
async function savePreferences(previous, next) {
  if (!storageReadable || previous !== progress.writingPreferences) return false;
  const saved = await save({ ...progress, writingPreferences: next }, undefined, true);
  renderSettings();
  return saved;
}

async function updateSettings(next, success = 'Saved. Changes apply to subsequent questions.') {
  const saved = await savePreferences(progress.writingPreferences, next);
  message('writing-mode-status', saved ? success : 'Could not save settings. Check storage and retry.');
}

writingModeSelect.onchange = () => updateSettings({ ...progress.writingPreferences, mode: writingModeSelect.value });
frequencySelect.onchange = () => updateSettings({ ...progress.writingPreferences, limit: Number(frequencySelect.value) });
byId('most-frequent').onclick = () => {
  if (!storageReadable || !confirm('This will replace your current primary term selections with the most frequently used eligible word for each kanji. Your learning progress will not be affected.')) return;
  const { next, changed, missing } = mostFrequent(progress.writingPreferences);
  updateSettings(next, `Changed ${changed} primary terms. Kept ${missing} without ranked candidates.`);
};
byId('start-study').addEventListener('click', () => navigate('study'));
byId('check-reviews').addEventListener('click', () => showWord(true));
function studyFeedbackContext(character) {
  return { page: 'Writing Screen', character, word: current?.word.spelling, reading: current?.word.reading };
}
byId('open-feedback').addEventListener('click', () => {
  byId('study-feedback-form').replaceChildren(feedbackForm(studyFeedbackContext()));
  byId('study-feedback').showModal();
});
byId('open-feedback-summary').addEventListener('click', () => navigate('feedback'));
byId('open-browser').addEventListener('click', () => navigate('browser'));
byId('open-history').addEventListener('click', () => navigate('history'));
for (const button of document.querySelectorAll('.open-sources')) {
  button.addEventListener('click', () => navigate('sources'));
}
for (const button of document.querySelectorAll('.return-menu')) {
  button.addEventListener('click', () => {
    button.closest('dialog')?.close();
    navigate('menu');
  });
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function renderKanjiDetails(character) {
  const details = node('details', '', 'study-kanji-details');
  details.append(node('summary', 'Kanji Details'));
  const glyph = node('p', character, 'glyph');
  glyph.lang = 'ja';
  details.append(glyph);
  const grade = curriculumGrades.get(character);
  const reference = kanjiReference[character];
  const [components, structure, mnemonic] = kanjiNotes[character] ?? [];
  const field = (heading, value, lang) => {
    if (!value) return;
    const text = node('p', value);
    if (lang) text.lang = lang;
    details.append(node('h4', heading), text);
  };
  if (grade) {
    const gradeHeading = node('h4', 'School Grade');
    const gradeName = node('p', '');
    const japanese = node('span', grade < 7 ? `小学${grade}年生` : '中学校以降');
    japanese.lang = 'ja';
    gradeName.append(japanese, grade < 7 ? ` / Grade ${grade}` : ' / Secondary School / Remaining Jōyō');
    details.append(gradeHeading, gradeName);
  }
  field('Meaning', reference?.meanings.join('; '));
  appendDictionaryReadings(details, reference, 'h4', character);
  field('Components', components);
  if (structure) details.append(node('p', structure));
  field('Mnemonic', mnemonic);
  return details;
}

function renderCharacter(character, writingBox) {
  const card = node('section', '', 'character');
  const glyph = node('button', character, 'glyph component-trigger');
  glyph.type = 'button';
  glyph.setAttribute('aria-label', 'Components of ' + character);
  glyph.setAttribute('aria-haspopup', 'dialog');
  glyph.onclick = () => showComponents(glyph, character);
  glyph.lang = 'ja';
  const meanings = kanjiReference[character]?.meanings ?? [];
  const answer = node('div', '', writingBox ? 'writing-correct' : 'character-answer');
  answer.append(glyph);
  if (current.targets.includes(character)) {
    const commonWords = node('button', 'Common Words', 'quiet common-words-trigger');
    commonWords.type = 'button';
    commonWords.setAttribute('aria-label', `Common words containing ${character}`);
    commonWords.addEventListener('click', async () => {
      commonWords.disabled = true;
      try {
        const { openCommonWords } = await import('./common-words-popup.js?v=2');
        if (commonWords.isConnected) await openCommonWords(character, kanjiReference[character], () => progress.writingPreferences, savePreferences);
      } catch (error) {
        console.warn('Common words unavailable', error);
        window.alert('Common Words could not open. Finish this card, then close all Kanji Practice windows and reopen the app.');
      } finally {
        commonWords.disabled = false;
      }
    });
    answer.append(commonWords);
  }
  if (meanings.length) answer.append(node('span', meanings.join('; '), 'character-meaning'));
  if (writingBox) {
    const area = createPracticeArea(character, writingBox, answer);
    practiceAreas.set(character, area);
    card.append(area.selector, area.comparison);
  } else {
    card.append(answer);
  }
  if (current.targets.includes(character)) {
    const controls = node('div', '', 'grades');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', `Grade ${character}`);
    for (const [outcome, label] of Object.entries(labels)) {
      const button = node('button', label);
      button.type = 'button';
      const check = node('span', '✓', 'grade-check');
      check.setAttribute('aria-hidden', 'true');
      button.prepend(check);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        if (submitting) return;
        practiceAreas.get(character)?.selectWrite();
        selections.set(character, outcome);
        for (const choice of controls.children) choice.setAttribute('aria-pressed', String(choice === button));
        byId('next').disabled = selections.size !== current.targets.length;
      });
      controls.append(button);
    }
    card.append(node('p', `Last Grade: ${lastGradeLabel(progress.characters[character])}`, 'last-grade'), controls);
  }
  return card;
}

function renderCharacterTools(character) {
  const tools = node('section', '', 'character-tools');
  tools.append(renderKanjiDetails(character), characterFeedback(studyFeedbackContext(character)));
  return tools;
}

function renderWordFurigana(word) {
  const answer = byId('word-answer');
  answer.lang = 'ja';
  answer.replaceChildren(...wordFuriganaParts(word).map(part => {
    if (part.text !== undefined) return document.createTextNode(part.text);
    const ruby = document.createElement('ruby');
    const base = document.createElement('rb');
    base.textContent = part.kanji;
    const reading = document.createElement('rt');
    reading.textContent = part.reading;
    ruby.append(base, reading);
    return ruby;
  }));
}

function revealAnswer() {
  if (!current || !byId('answer').hidden) return;
  const writingBoxes = handwriting.reveal();
  renderWordFurigana(current.word);
  byId('word-answer').hidden = false;
  byId('reading').hidden = true;
  byId('characters').replaceChildren(...current.targets.map(character =>
    renderCharacter(character, writingBoxes.get(character))));
  byId('study-tools-content').replaceChildren(...current.targets.map(renderCharacterTools));
  byId('study-tools').open = false;
  byId('answer').hidden = false;
  renderExample(byId('word-example'), exampleFor(current.word.id), current.word, true);
  byId('show-answer').hidden = true;
  byId('word-answer').focus();
}

byId('show-answer').addEventListener('click', revealAnswer);

byId('skip-word').addEventListener('click', async () => {
  if (submitting || !current) return;
  submitting = true;
  byId('skip-word').disabled = true;
  try {
    if (await save(skipWord(progress, current))) showWord(true);
  } catch {
    message('status', 'This word is no longer eligible to skip. The study prompt has been refreshed.');
    showWord();
  } finally {
    submitting = false;
    byId('skip-word').disabled = !current;
  }
});

byId('next').addEventListener('click', async () => {
  if (submitting || selections.size !== current?.targets.length) return;
  submitting = true;
  byId('next').disabled = true;
  try {
    if (await save(submitWord(progress, current, selections))) {
      showWord(true);
    }
  } catch {
    showWord();
    message('status', 'This word is no longer eligible. The study prompt has been refreshed.');
  } finally {
    submitting = false;
    byId('next').disabled = selections.size !== current?.targets.length;
  }
});

function renderGradeProgress() {
  const labels = ['No streak', ...Array.from({ length: streakLevels }, (_, i) => 'Level ' + (i + 1)), 'Memorized'];
  const mastered = labels.length - 1;
  const order = [...labels.keys()].reverse();
  const stageClass = level => level === mastered ? 'stage-memorized' : 'stage-' + level;
  const legend = node('div', '', 'grade-key');
  for (const level of order) {
    const item = node('span', labels[level].replace('Level ', ''));
    item.prepend(node('i', '', stageClass(level)));
    legend.append(item);
  }
  byId('grade-progress').replaceChildren(legend, ...groups.map(({ grade, label, characters }) => {
    const total = characters.length;
    const counts = Array(labels.length).fill(0);
    for (const character of characters) {
      const state = progress.characters[character];
      counts[state?.memorized ? mastered : (state?.correctStreak ?? 0)]++;
    }
    const memorized = counts[mastered];
    const name = grade === 7 ? 'Secondary School / Remaining Jōyō' : label;
    const row = node('div', '', 'grade-progress-row');
    const meter = node('div', '', 'grade-progress-meter');
    const bar = node('div', '', 'grade-stack');
    bar.setAttribute('role', 'img');
    const breakdown = order.map(level => labels[level] + ': ' + counts[level]).join(' · ');
    bar.setAttribute('aria-label', name + ' — ' + breakdown);
    for (const level of order) {
      if (!counts[level]) continue;
      const segment = node('div', '', stageClass(level));
      segment.style.flex = counts[level] + ' 1 0%';
      bar.append(segment);
    }
    meter.append(bar, node('span', memorizedPercent.format(memorized / total)));
    row.append(node('h4', name), meter, node('p', `${memorized.toLocaleString()} / ${total.toLocaleString()} kanji memorized`));
    return row;
  }));
}

// Progress dialog — scenario inputs never write to saved progress.
const forecastMonth = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });
const progressTabs = [...document.querySelectorAll('.progress-tabs button')];
let forecast;

function selectProgressTab(selected) {
  for (const tab of progressTabs) {
    const active = tab === selected;
    tab.tabIndex = active ? 0 : -1;
    tab.setAttribute('aria-selected', String(active));
    byId(tab.getAttribute('aria-controls')).hidden = !active;
  }
  byId('progress').scrollTop = 0;
  if (selected === byId('forecast-tab')) renderForecast();
}

for (const tab of progressTabs) {
  tab.onclick = () => selectProgressTab(tab);
  tab.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - progressTabs.indexOf(tab);
    progressTabs[index].focus();
    selectProgressTab(progressTabs[index]);
  };
}

function forecastInput(id) {
  const input = byId(id);
  return input.validity.valid && Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
}

function timeLeft(days) {
  if (days === null) return '—';
  if (!days) return 'Ready';
  if (days > 36500) return '100+ years';
  const [unit, length] = days < 14 ? ['day', 1] : days < 60 ? ['week', 7] :
    days < 730 ? ['month', 30.44] : ['year', 365.25];
  const amount = length > 365 ? Math.round(days / length * 10) / 10 : Math.round(days / length);
  return amount + ' ' + unit + (amount === 1 ? '' : 's');
}

function renderComparison() {
  const rate = forecastInput('forecast-rate');
  for (const button of byId('rate-options').children) {
    button.setAttribute('aria-pressed', String(rate === Number(button.textContent)));
  }
  byId('rate-heading').textContent = rate ? rate + '/day' : '—';
  const rows = forecast.grades.map(grade => {
    const row = node('tr', '');
    row.append(node('th', grade.label));
    for (const days of [grade.finish(forecast.pace), grade.finish(rate)]) {
      const cell = node('td', grade.complete ? '✓' : timeLeft(days));
      if (grade.complete) cell.setAttribute('aria-label', 'Complete');
      row.append(cell);
    }
    return row;
  });
  byId('forecast-rows').replaceChildren(...rows);
  const last = forecast.grades.at(-1);
  function finishDate(days) {
    if (days === null || days > 36500) return timeLeft(days);
    const date = new Date(forecast.now);
    date.setDate(date.getDate() + days);
    return forecastMonth.format(date);
  }
  byId('current-finish').textContent = finishDate(last.finish(forecast.pace));
  byId('rate-finish').textContent = rate ? finishDate(last.finish(rate)) : '—';
}

function renderGoal() {
  const months = forecastInput('goal-months');
  const date = new Date(forecast.now);
  const originalDay = date.getDate();
  date.setMonth(date.getMonth() + months + 1, 0);
  date.setDate(Math.min(originalDay, date.getDate()));
  const valid = months && Number.isFinite(date.getTime());
  const days = Math.round((date - forecast.now) / 86400000);
  const required = valid ? forecast.grades.at(-1).required(days) : null;
  byId('goal-rate').textContent = valid ? (required ?? 'Too soon') : '—';
  byId('goal-finish').textContent = required === null ? '—' : forecastMonth.format(date);
}

function renderForecast() {
  forecast = progressForecast(progress);
  const { gained, lost, learned, pace } = forecast;
  const average = value => Number(value.toFixed(2)).toString();
  byId('daily-total').textContent = average(pace) + ' net levels/day';
  byId('daily-split').textContent = average(gained) + ' gained · ' + average(lost) + ' lost';
  byId('daily-pace').textContent = average(learned) + ' memorized/day';
  renderComparison();
  renderGoal();
}

byId('forecast-rate').oninput = renderComparison;
byId('goal-months').oninput = renderGoal;
for (const button of byId('rate-options').children) {
  button.onclick = () => {
    byId('forecast-rate').value = button.textContent;
    renderComparison();
  };
}

byId('open-progress').addEventListener('click', () => {
  selectProgressTab(byId('grades-tab'));
  byId('forecast-tab').disabled = !storageReadable;
  updateStats();
  renderGradeProgress();
  byId('export').disabled = !storageReadable;
  message('backup-status', '');
  byId('progress').showModal();
});

function kanjiFile() {
  if (!storageReadable) throw new Error('Progress unavailable');
  const backup = { ...progress, feedback: readFeedback() };
  return new File([JSON.stringify(backup, null, 2)],
    `kanji-practice-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
}

function downloadBackup(file) {
  const url = URL.createObjectURL(file);
  const link = node('a', '');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

byId('export').onclick = () => {
  try { downloadBackup(kanjiFile()); }
  catch { message('backup-status', 'Could not read progress or feedback. No backup was exported.'); }
};

const email = byId('backup-email');
const remember = byId('remember-email');
const emailKey = storageKey + ':backup-email';
const emailStatus = text => message('email-status', text);
try {
  email.value = localStorage.getItem(emailKey) || '';
  remember.checked = Boolean(email.value);
} catch { remember.disabled = true; }

function saveEmail() {
  try {
    if (remember.checked && email.value && email.validity.valid) localStorage.setItem(emailKey, email.value);
    else localStorage.removeItem(emailKey);
    emailStatus('');
  } catch { emailStatus('Could not update the address in browser storage.'); }
}
remember.onchange = saveEmail;
email.oninput = saveEmail;

function validRecipient() {
  if (!email.value) {
    emailStatus('Enter a recipient email address first.');
    email.focus();
    return false;
  }
  return email.reportValidity();
}
byId('copy-email').onclick = async () => {
  if (!validRecipient()) return;
  try {
    await navigator.clipboard.writeText(email.value);
    emailStatus('Address copied. Paste it into the To field in your mail app.');
  } catch {
    email.select();
    emailStatus('Copy the selected address manually.');
  }
};
byId('email-draft').onclick = () => {
  if (!validRecipient()) return;
  location.href = 'mailto:' + encodeURIComponent(email.value).replace('%40', '@') + '?subject=Kanji%20Practice%20backup';
};

function manualEmail() {
  byId('manual-email').open = true;
  emailStatus('File sharing unavailable. Download and attach the files below.');
}
if (!navigator.share || !navigator.canShare) manualEmail();
byId('share-backup').onclick = async () => {
  if (!email.reportValidity()) return;
  let files;
  try {
    files = [kanjiFile(), await openVocabulary.vocabularyFile()];
  } catch {
    emailStatus('Could not prepare both backups. Try downloading them separately below.');
    byId('manual-email').open = true;
    return;
  }
  try {
    if (!navigator.share || !navigator.canShare?.({ files })) return manualEmail();
    await navigator.share({ files });
    emailStatus('Check your mail app to confirm both files were sent.');
  } catch (error) {
    if (error.name === 'AbortError') emailStatus('Sharing canceled.');
    else manualEmail();
  }
};
byId('download-kanji').onclick = () => {
  try { downloadBackup(kanjiFile()); }
  catch { emailStatus('Could not export Kanji progress and feedback.'); }
};
byId('download-vocab').onclick = async () => {
  try { downloadBackup(await openVocabulary.vocabularyFile()); }
  catch { emailStatus('Could not export Vocabulary progress.'); }
};

byId('import').addEventListener('click', () => byId('backup-file').click());
byId('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const { feedback, ...data } = JSON.parse(await file.text());
    const backup = parseProgress(JSON.stringify(data));
    const entries = feedback === undefined ? undefined : validateFeedback(feedback);
    const hasPreferences = data.writingPreferences != null && typeof data.writingPreferences === 'object'
      && !Array.isArray(data.writingPreferences);
    backup.writingPreferences = hasPreferences ? normalizePreferences(data.writingPreferences)
      : progress.writingPreferences ?? normalizePreferences();
    const target = 'progress' + (entries === undefined ? '' : ' and feedback') +
      (hasPreferences ? ' and writing settings' : '');
    if (!confirm(`Replace the ${target} on this device with this backup?`)) return;
    if (!await save(backup, entries)) {
      message('backup-status', 'The backup could not be saved.');
      return;
    }
    renderSettings();
    showWord();
    if (view === 'browser') browser.refresh();
    byId('export').disabled = false;
    message('backup-status', 'Backup restored.');
  } catch {
    message('backup-status', 'This file is not a valid Kanji Practice backup.');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (view === 'study' && !current) showWord();
  else updateStats();
});

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  const { writingPreferences, ...before } = progress;
  loadProgress();
  const { writingPreferences: updated, ...after } = progress;
  if (!storageReadable || JSON.stringify(before) !== JSON.stringify(after)) showWord();
  if (view === 'browser') browser.refresh();
  if (byId('progress').open) {
    byId('export').disabled = !storageReadable;
  }
});

loadProgress();
showWord();
if ('serviceWorker' in navigator) {
  function requestDictionary() {
    const worker = navigator.serviceWorker.controller;
    if (!worker) return;
    byId('dict-offline').textContent = 'Preparing dictionary for offline lookup…';
    byId('dict-retry').hidden = true;
    worker.postMessage('save-dictionary');
  }
  byId('dict-retry').onclick = requestDictionary;
  navigator.serviceWorker.addEventListener('message', event => {
    if (!['dictionary-ready','dictionary-incomplete'].includes(event.data)) return;
    const ready = event.data === 'dictionary-ready';
    byId('dict-offline').textContent = ready ? 'Dictionary available offline.' : 'Offline dictionary download incomplete. Reconnect and retry.';
    byId('dict-retry').hidden = ready;
  });
  const offlineReady = () => { byId('offline').hidden = !navigator.serviceWorker.controller; requestDictionary(); };
  navigator.serviceWorker.addEventListener('controllerchange', offlineReady);
  navigator.serviceWorker.register('./sw.js').then(offlineReady).catch(error => {
    console.warn('Offline installation failed', error);
  });
}
