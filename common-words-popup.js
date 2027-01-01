import { classifyReading } from './reading-types.js';
import { rubyWord } from './word-furigana.js';
import { commonTerms, editTerm, legacyPreferences, primaryTerm, termState } from './writing-preferences.js';

function makeElement(tag, text, className) {
  const el = document.createElement(tag);
  if(text) el.textContent=text;
  if(className) el.className=className;
  return el;
}

export function openCommonWords(character, reference, getPreferences, savePreferences) {
  // A pre-management shell can fetch this module while its replacement waits to activate.
  const legacy = typeof getPreferences !== 'function' || typeof savePreferences !== 'function';
  if (legacy) {
    const snapshot = legacyPreferences(localStorage);
    getPreferences = () => snapshot;
  }
  const dialog = makeElement('dialog', '', 'common-words-dialog');
  dialog.setAttribute('aria-label', `Common words for ${character}`);
  const header = makeElement('header', '', 'common-words-header');
  const primary = makeElement('button', 'Set Primary Term', 'quiet');
  const testable = makeElement('button', 'Testable Words', 'quiet');
  const close = makeElement('button', '×', 'quiet common-words-close');
  close.setAttribute('aria-label', 'Close common words');
  if (legacy) {
    header.append(makeElement('span', 'Close all Kanji Practice windows and reopen to edit words.'));
    navigator.serviceWorker?.getRegistration().then(registration => registration?.update()).catch(console.warn);
  } else {
    header.append(primary, testable);
  }
  header.append(close);
  const status = makeElement('p', '', 'term-status');
  status.setAttribute('role', 'status');
  const content = makeElement('div', '', 'common-words-content');
  dialog.append(header, status, content);

  let mode = '';
  let saving = false;
  const rows = [];
  function refresh(proposal) {
    const preferences = getPreferences();
    primary.setAttribute('aria-pressed', mode === 'primary');
    testable.setAttribute('aria-pressed', mode === 'testable');
    status.textContent = mode === 'primary' ? 'Select the main word for this kanji.' :
      mode === 'testable' ? 'Tap words to include or exclude them from quizzes.' : '';
    for (const { row, word, note } of rows) {
      const state = termState(character, word, preferences);
      const active = state === 'primary';
      const outside = mode === 'testable' && state === 'outside';
      note.textContent = active ? '★ Primary term' : outside ? 'Outside frequency limit' : '';
      const selected = mode === 'primary' ? (proposal ? proposal === word : active)
        : mode === 'testable' && (active || state === 'included');
      row.classList.toggle('selected', selected);
      row.tabIndex = mode && !outside ? 0 : -1;
      if (mode && !outside) {
        row.setAttribute('role', 'button');
        row.setAttribute('aria-pressed', selected);
      } else {
        row.removeAttribute('role');
        row.removeAttribute('aria-pressed');
      }
    }
  }

  async function select(word) {
    if (!mode || saving) return;
    const previous = getPreferences();
    const state = termState(character, word, previous);
    if (state === 'primary') {
      if (mode === 'testable') status.textContent = 'The primary term must remain included.';
      return;
    }
    if (mode === 'testable' && state === 'outside') return;
    if (mode === 'primary') {
      refresh(word);
      const confirmation = makeElement('dialog', '', 'term-confirm');
      const old = primaryTerm(character, previous);
      const ok = makeElement('button', 'OK', 'primary');
      const cancel = makeElement('button', 'Cancel', 'quiet');
      confirmation.append(makeElement('strong', 'Set as primary term?'),
        makeElement('p', `${old.spelling} (${old.reading}) → ${word.spelling} (${word.reading})`), ok, cancel);
      dialog.append(confirmation);
      ok.onclick = () => confirmation.close('ok');
      cancel.onclick = () => confirmation.close();
      confirmation.showModal();
      await new Promise(resolve => confirmation.onclose = resolve);
      confirmation.remove();
      if (!dialog.open || confirmation.returnValue !== 'ok') return refresh();
    }
    saving = true;
    const saved = await savePreferences(previous, editTerm(previous, character, word, mode));
    saving = false;
    if (saved && mode === 'primary') mode = '';
    refresh();
    if (!saved) status.textContent = 'Could not save changes. Check storage and retry.';
  }

  const groups = [['kun', 'Kun’yomi (訓読み)'], ['on', 'On’yomi (音読み)'], ['other', 'Other / uncertain readings']];
  const terms = commonTerms(character, getPreferences());
  for (const [type, label] of groups) {
    const list = makeElement('ol', '', 'common-words-list');
    for (const word of terms) {
      const { spelling, reading, readingParts, meaning, frequencyRank } = word;
      if (classifyReading(character, spelling, reading, readingParts, reference) !== type) continue;
      const row = makeElement('li');
      const translation = makeElement('div', meaning, 'common-words-translation');
      const note = makeElement('small');
      if (frequencyRank) translation.append(makeElement('small', `Rank ${frequencyRank.toLocaleString()}`));
      translation.append(note);
      row.append(rubyWord(spelling, reading, readingParts, 'common-words-japanese'), translation);
      row.onclick = () => select(word);
      row.onkeydown = event => {
        if (mode && ['Enter', ' '].includes(event.key)) {
          event.preventDefault();
          select(word);
        }
      };
      list.append(row);
      rows.push({ row, word, note });
    }
    if (list.childElementCount) content.append(makeElement('h3', label), list);
  }

  function toggle(next) {
    if (saving) return;
    mode = mode === next ? '' : next;
    refresh();
  }
  primary.onclick = () => toggle('primary');
  testable.onclick = () => toggle('testable');
  close.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  refresh();
  document.body.append(dialog);
  dialog.showModal();
}
