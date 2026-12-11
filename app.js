import { setupHiragana } from './kids/hiragana/board.js';
import { setupVocabulary } from './vocabulary.js';
import { sectionPlans } from './section-plans.js';
import { kanjiNotes } from './data.js';
import { multipleWritingDeck, primaryWritingDeck } from './writing-deck.js';
import { setupKanjiBrowser } from './browser.js';
import { curriculumGrades, groups } from './curriculum.js';
import { exampleFor, renderExample } from './examples.js';
import { characterFeedback, feedbackForm, readFeedback, setupFeedbackSummary, validateFeedback, withRestoredFeedback } from './feedback.js';
import { setupHandwriting } from './handwriting.js';
import { createGuidedPractice } from './guided-practice.js';
import { kanjiReference } from './kanji-reference.js';
import { readingCue } from './reading-cue.js';
import { wordFuriganaParts } from './word-furigana.js';
import { appendDictionaryReadings } from './dictionary-readings.js';
import { createStrokeOrder } from './stroke-order.js';
import { setupProgressEditor } from './progress-editor.js';
import {
  applyMemorization, chooseWord, freshProgress, isDue, lastGradeLabel, markMemorized, minimumIncorrectSeparation,
  parseProgress, reactivate, startOfDay, submitWord, unlockedGrade, skipWord,
} from './study.js';

const byId = id => document.getElementById(id);
const storageKey = 'kanji-practice.progress';
const writingModeKey = 'kanji-practice.writing-mode';
const writingModeSelect = byId('writing-word-mode');
let writingMode = 'primary';
try {
  if (localStorage.getItem(writingModeKey) === 'multiple') writingMode = 'multiple';
} catch { /* Use the default when browser storage is unavailable. */ }
writingModeSelect.value = writingMode;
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
    storageReadable = true;
    message('status', '');
  } catch {
    storageReadable = false;
    message('status', 'Saved progress could not be read. Restore a valid backup to continue.');
  }
}

async function save(next, feedback) {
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
  byId('memorized').textContent = memorized;
  byId('today').textContent = progress.reviews.filter(review => review.at >= startOfToday && review.at <= now).length;
  byId('coverage').textContent = `${introduced} of ${curriculumGrades.size.toLocaleString()} kanji introduced.`;
  if (byId('progress').open) renderGradeProgress();
}

function showWord(focus = false) {
  updateStats();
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
  const deck = writingMode === 'multiple' ? multipleWritingDeck : primaryWritingDeck;
  current = storageReadable ? chooseWord(deck, progress, now) : null;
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

function navigate(nextView) {
  if (view === 'hiragana') hiragana.stop();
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
  placeholder.hidden = section === 'Kanji' || section === 'Vocabulary';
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
byId('section-progress').onclick = () => byId('open-progress').click();
byId('open-settings').addEventListener('click', () => navigate('settings'));
writingModeSelect.addEventListener('change', () => {
  writingMode = writingModeSelect.value;
  try {
    localStorage.setItem(writingModeKey, writingMode);
    message('writing-mode-status', selections.size || handwriting.hasDraft() ? 'This applies after the current card.' : '');
  } catch {
    message('writing-mode-status', 'This setting is active until you close or reload the app.');
  }
});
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

function katakanaToHiragana(reading) {
  return reading.replace(/[ァ-ヶ]/gu, kana => String.fromCharCode(kana.charCodeAt(0) - 96));
}

function matchesRendaku(actual, reading) {
  if (actual === reading) return true;
  const rendaku = { 'か':'が','き':'ぎ','く':'ぐ','け':'げ','こ':'ご',
    'さ':'ざ','し':'じ','す':'ず','せ':'ぜ','そ':'ぞ',
    'た':'だ','ち':'ぢ','つ':'づ','て':'で','と':'ど',
    'は':'ば','ひ':'び','ふ':'ぶ','へ':'べ','ほ':'ぼ' };
  const first = [...reading][0];
  return Boolean(rendaku[first] && actual === rendaku[first] + reading.slice(first.length));
}

function readingOccurs(wordReading, reading) {
  if (!reading) return false;
  const first = [...reading][0];
  const rendaku = { 'か':'が','き':'ぎ','く':'ぐ','け':'げ','こ':'ご',
    'さ':'ざ','し':'じ','す':'ず','せ':'ぜ','そ':'ぞ',
    'た':'だ','ち':'ぢ','つ':'づ','て':'で','と':'ど',
    'は':'ば','ひ':'び','ふ':'ぶ','へ':'べ','ほ':'ぼ' };
  const forms = [reading];
  if (rendaku[first]) forms.push(rendaku[first] + reading.slice(first.length));
  if (/[ちつ]$/u.test(reading)) forms.push(reading.slice(0, -1) + 'っ');
  return forms.some(form => wordReading.includes(form));
}

function matchesReadingPart(part, reading) {
  if (!reading) return false;
  if (part === reading || matchesRendaku(part, reading)) return true;
  return /[くつち]$/u.test(reading) && part === reading.slice(0, -1) + 'っ';
}

function compoundReadingType(character, part, wholeReading) {
  const reference = kanjiReference[character];
  const kun = (reference?.kun ?? []).map(reading => {
    const [stem, okurigana = ''] = reading.split('.');
    return { stem, full: stem + okurigana };
  });
  const on = (reference?.on ?? []).map(katakanaToHiragana);
  if (part) {
    if (kun.some(reading => matchesReadingPart(part, reading.stem) || matchesReadingPart(part, reading.full))) return 'kun';
    if (on.some(reading => matchesReadingPart(part, reading))) return 'on';
    return 'other';
  }
  const kunMatch = (reference?.kun ?? []).some(reading => {
    const [stem = '', okurigana = ''] = reading.replace(/-/gu, '').split('.');
    const full = stem + okurigana;
    if (reading.startsWith('-')) return wholeReading.endsWith(stem);
    if (reading.endsWith('-')) return wholeReading.startsWith(stem);
    return readingOccurs(wholeReading, full) || readingOccurs(wholeReading, stem);
  });
  if (kunMatch) return 'kun';
  if (on.some(reading => readingOccurs(wholeReading, reading))) return 'on';
  return 'other';
}

function compoundRuby(spelling, reading, parts) {
  const word = node('span', '', 'compound-word');
  word.lang = 'ja';
  const characters = [...spelling];
  if (!parts || parts.length !== characters.length) {
    const ruby = document.createElement('ruby');
    ruby.append(document.createTextNode(spelling), node('rt', reading));
    word.append(ruby);
    return word;
  }
  characters.forEach((character, index) => {
    if (/\p{Script=Han}/u.test(character)) {
      const ruby = document.createElement('ruby');
      ruby.append(document.createTextNode(character), node('rt', parts[index]));
      word.append(ruby);
    } else {
      word.append(document.createTextNode(character));
    }
  });
  return word;
}

let compoundRequest = 0;
async function showKanjiCompounds(character) {
  const dialog = byId('kanji-compounds');
  const content = byId('compound-content');
  const heading = byId('compound-kanji');
  if (!dialog || !content || !heading || typeof dialog.showModal !== 'function') {
    window.alert('Common words are temporarily unavailable. Reopen the app after updating.');
    return;
  }
  const request = ++compoundRequest;
  heading.textContent = character;
  content.replaceChildren(node('p', 'Loading common words…', 'muted'));
  if (!dialog.open) dialog.showModal();
  try {
    const { kanjiCompoundVocabulary, kanjiCompoundsByKanji } = await import('./kanji-vocabulary.js');
    if (request !== compoundRequest || !dialog.open) return;
    const entries = (kanjiCompoundsByKanji[character] ?? []).map(index => kanjiCompoundVocabulary[index]).filter(Boolean);
    const groups = [
      ['kun', 'Kun’yomi words'],
      ['on', 'On’yomi words'],
      ['other', 'Other or unsegmented readings'],
    ];
    content.replaceChildren();
    for (const [type, title] of groups) {
      const matching = entries.filter(([, , spelling, reading, , , parts]) => {
        const index = [...spelling].indexOf(character);
        return compoundReadingType(character, parts?.[index], reading) === type;
      });
      if (!matching.length) continue;
      const section = document.createElement('section');
      section.className = 'compound-reading-group';
      section.append(node('h3', title));
      const list = document.createElement('ol');
      list.className = 'compound-list';
      for (const [rank, , spelling, reading, meaning, , parts] of matching) {
        const item = document.createElement('li');
        const row = node('div', '', 'compound-row');
        row.append(compoundRuby(spelling, reading, parts));
        const translation = node('span', '', 'compound-translation');
        translation.append(node('span', meaning), node('small', `Frequency rank ${rank.toLocaleString()}`));
        row.append(translation);
        item.append(row);
        list.append(item);
      }
      section.append(list);
      content.append(section);
    }
    if (!entries.length) content.append(node('p', 'No ranked common-word entries are available for this kanji yet.', 'muted'));
  } catch (error) {
    if (request !== compoundRequest || !dialog.open) return;
    console.warn('Common words unavailable', error);
    content.replaceChildren(node('p', 'Common words could not be loaded. Reconnect and try again.', 'muted'));
  }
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
  const glyph = node('button', character, 'glyph kanji-compound-trigger');
  glyph.type = 'button';
  glyph.setAttribute('aria-label', `Show common words containing ${character}`);
  glyph.addEventListener('click', () => showKanjiCompounds(character));
  glyph.lang = 'ja';
  const meanings = kanjiReference[character]?.meanings ?? [];
  const answer = node('div', '', writingBox ? 'writing-correct' : 'character-answer');
  answer.append(glyph);
  if (meanings.length) answer.append(node('span', meanings.join('; '), 'character-meaning'));
  if (writingBox) {
    const comparison = node('div', '', 'writing-comparison');
    comparison.append(writingBox, answer);
    card.append(comparison);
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
  tools.append(createGuidedPractice(character), createStrokeOrder(character),
    renderKanjiDetails(character), characterFeedback(studyFeedbackContext(character)));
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
byId('compound-close')?.addEventListener('click', () => byId('kanji-compounds')?.close());
byId('kanji-compounds')?.addEventListener('close', () => { compoundRequest++; });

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
  byId('grade-progress').replaceChildren(...groups.map(({ grade, label, characters }) => {
    const total = characters.length;
    const memorized = characters.filter(character => progress.characters[character]?.memorized === true).length;
    const name = grade === 7 ? 'Secondary School / Remaining Jōyō' : label;
    const row = node('div', '', 'grade-progress-row');
    const heading = node('h4', name);
    const meter = node('div', '', 'grade-progress-meter');
    const bar = node('progress', '');
    bar.max = total;
    bar.value = memorized;
    bar.setAttribute('aria-label', `${name}: ${memorized} of ${total} kanji memorized`);
    meter.append(bar, node('span', memorizedPercent.format(memorized / total)));
    row.append(heading, meter, node('p', `${memorized.toLocaleString()} / ${total.toLocaleString()} kanji memorized`));
    return row;
  }));
}

byId('open-progress').addEventListener('click', () => {
  updateStats();
  renderGradeProgress();
  byId('export').disabled = !storageReadable;
  message('backup-status', '');
  byId('progress').showModal();
});

byId('export').addEventListener('click', () => {
  let backup;
  try {
    backup = { ...progress, feedback: readFeedback() };
  } catch {
    message('backup-status', 'Saved feedback could not be read. No backup was exported.');
    return;
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const link = node('a', '');
  link.href = url;
  link.download = `kanji-practice-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
});

byId('import').addEventListener('click', () => byId('backup-file').click());
byId('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const { feedback, ...data } = JSON.parse(await file.text());
    const backup = parseProgress(JSON.stringify(data));
    const entries = feedback === undefined ? undefined : validateFeedback(feedback);
    const target = entries === undefined ? 'progress' : 'progress and feedback';
    if (!confirm(`Replace the ${target} on this device with this backup?`)) return;
    if (!await save(backup, entries)) {
      message('backup-status', 'The backup could not be saved.');
      return;
    }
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
  loadProgress();
  showWord();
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
