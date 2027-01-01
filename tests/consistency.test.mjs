import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groups } from '../curriculum.js';
import { freshProgress, chooseWord, applyMemorization, parseProgress, skipWord, submitWord } from '../study.js';
import { primaryWritingDeck as deck } from '../writing-deck.js';
import { gradeCard, vocabularyProgress } from '../ranked-progress.js';
import { words, rankedWords } from '../data.js';
import { reviewedReadings } from '../reading-mappings.js';
import { alignedParts } from '../word-furigana.js';
import { readingCue } from '../reading-cue.js';

const now = Date.now();
const reload = data => parseProgress(JSON.stringify(data));
const memorized = characters => applyMemorization(freshProgress(), new Map(characters.map(c => [c, true])), now);

test('skipping the last available new kanji cannot lock the next grade', () => {
  const [last, ...others] = groups[0].characters;
  const initial = memorized(others);
  const saved = reload(skipWord(initial, chooseWord(deck, initial, now), now));
  const retry = chooseWord(deck, saved, now);
  assert.deepEqual(retry.targets, [last]);
  assert.equal(retry.spacingRelaxed, true);
  const after = submitWord(saved, retry, new Map([[last, 'correct']]), now);
  assert.deepEqual(after.skipped, []);
  assert.ok(groups[1].characters.includes(chooseWord(deck, after, now).targets[0]));
});

test('a final missed kanji can be graded when no other reviews can unlock it', () => {
  const [last, ...others] = groups.flatMap(g => g.characters);
  const initial = memorized(others);
  const missed = reload(submitWord(initial, chooseWord(deck, initial, now), new Map([[last, 'incorrect']]), now));
  const retry = chooseWord(deck, missed, now);
  assert.equal(retry.spacingRelaxed, true);
  const after = submitWord(missed, retry, new Map([[last, 'correct']]), now);
  assert.equal(after.characters[last].correctStreak, 1);
  assert.equal(chooseWord(deck, after, now), null);
});

test('extra vocabulary practice preserves an active schedule and pending retries', () => {
  const form = { lemma: '一緒', reading: 'いっしょ' };
  const store = vocabularyProgress([{ id: 'ranked', ...form }],
    [{ id: 'practice', spelling: form.lemma, reading: form.reading }], { getItem: () => null, length: 0 });
  const data = store.read();
  for (const grade of ['correct', 'correct', 'correct', 'incorrect']) {
    gradeCard(data.states, 'ranked', grade, now);
    const before = structuredClone(data.states);
    store.setLegacy(data, 'practice', false);
    assert.deepEqual(data.states, before);
  }
});

test('reviewed readings reach shared vocabulary and writing cues without guessing irregular splits', () => {
  const byId = new Map(words.map(w => [w.id, w]));
  for (const [id, parts] of Object.entries(reviewedReadings)) {
    const word = byId.get(id);
    assert.deepEqual(alignedParts(word), parts, id);
    assert.equal(word.readingMappingSource, 'Manually aligned');
    assert.ok(rankedWords.includes(word));
  }
  for (const { spelling, reading, target, expected } of [
    { spelling: '木綿', reading: 'もめん', target: '綿', expected: 'めん' },
    { spelling: '品質', reading: 'ひんしつ', target: '質', expected: 'しつ' },
    { spelling: '資金', reading: 'しきん', target: '資', expected: 'し' },
  ]) {
    const word = words.find(w => w.spelling === spelling && w.reading === reading);
    const cue = readingCue(word, [target]);
    assert.equal(cue.hint, '');
    assert.deepEqual(cue.parts.filter(p => p.tested).map(p => p.text), [expected]);
  }
});

test('main menu history uses unique chronological dates and app modules are cached', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const history = read('index.html').split('id="history-view"')[1].split('</section>')[0];
  const dates = [...history.matchAll(/datetime="([0-9-]+)"/g)].map(m => m[1]);
  assert.ok(dates.length);
  assert.deepEqual(dates, [...new Set(dates)].sort());
  const shell = read('sw.js');
  for (const match of read('app.js').matchAll(/(?:from |import\()'(\.\/[^']+\.js[^']*)'/g)) {
    assert.ok(shell.includes("'" + match[1] + "'"), match[1]);
  }
});

test('the header owns Main Menu and the dashboard owns the daily counts and settings', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const header = html.split('<header class="masthead">')[1].split('</header>')[0];
  assert.match(header, /Main Menu[\s\S]*id="open-progress"/);
  const dialog = html.split('<dialog id="progress"')[1].split('</dialog>')[0];
  assert.doesNotMatch(dialog, /return-menu/);
  assert.match(dialog, /id="progress-tab"[^>]*aria-selected="true"[\s\S]*id="settings-tab"/);
  const order = ['due', 'today', 'advancements', 'grades-tab', 'forecast-tab', 'settings-view'];
  let previous = -1;
  for (const id of order) {
    const token = 'id="' + id + '"';
    assert.equal(html.split(token).length, 2);
    assert.ok(dialog.indexOf(token) > previous);
    previous = dialog.indexOf(token);
  }
});

test('study actions start collapsed and the header toggle points to the quiz toolbar', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const header = html.split('<header class="masthead">')[1].split('</header>')[0];
  const toggle = header.match(/<button id="toggle-study-actions"[^>]+>/)[0];
  assert.match(toggle, /aria-expanded="false"/);
  assert.ok(header.indexOf(toggle) < header.indexOf('Main Menu'));
  const id = toggle.match(/aria-controls="([^"]+)"/)[1];
  const actions = html.split('<nav id="' + id + '"')[1].split('</nav>')[0];
  assert.match(actions.split('>')[0], /hidden/);
  assert.match(actions, /Back to Kanji[\s\S]*Skip[\s\S]*Feedback/);
});
