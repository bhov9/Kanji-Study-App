import { kanjiReference } from '../kanji-reference.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { primaryWritingDeck } from '../writing-deck.js';
import { freshProgress, parseProgress } from '../study.js';
import { normalizePreferences, legacyPreferences, nextTerm, readingPair, primaryTerm, commonTerms,
  mostFrequent, termState, editTerm } from '../writing-preferences.js';

const defaults = normalizePreferences();
const terms = commonTerms('省', defaults);
const rare = terms.find(word => word.spelling === '省みる');
const common = terms.find(word => word.spelling === '帰省');

test('legacy choices migrate by spelling and reading and survive backups', () => {
  const preferences = legacyPreferences({
    'kanji-practice.primary-word.省': JSON.stringify(rare),
    'kanji-practice.writing-mode': 'multiple',
    getItem(key) { return this[key]; },
  });
  assert.equal(preferences.mode, 'multiple');
  const saved = editTerm(preferences, '省', common, 'testable');
  const backup = parseProgress(JSON.stringify({ ...freshProgress(), writingPreferences: saved }));
  assert.deepEqual(normalizePreferences(backup.writingPreferences), saved);
  assert.equal(primaryTerm('省', saved).id, rare.id);
  assert.equal(normalizePreferences({ primary: { 省: 'missing' }, excluded: { 省: [null] } }).limit, 20000);
  assert.deepEqual(normalizePreferences({ primary: { 省: 'missing' } }), defaults);
});

test('selection protects the primary, respects limits, preserves exclusions and rotates', () => {
  const selected = editTerm(defaults, '省', rare, 'primary');
  assert.equal(nextTerm('省', selected, []), rare);
  assert.equal(editTerm(selected, '省', rare, 'testable'), selected);
  const excluded = editTerm(selected, '省', common, 'testable');
  assert.equal(termState('省', common, { ...excluded, limit: 5000 }), 'outside');
  assert.equal(termState('省', common, excluded), 'excluded');
  assert.deepEqual(editTerm(excluded, '省', common, 'testable'), selected);
  const multi = { ...excluded, mode: 'multiple' };
  const available = terms.filter(word => ['included', 'primary'].includes(termState('省', word, multi)));
  const history = [];
  for (const word of available) {
    const next = nextTerm('省', multi, history);
    history.push({ character: '省', wordId: next.id });
  }
  assert.deepEqual(new Set(history.map(review => review.wordId)), new Set(available.map(word => word.id)));
  assert.equal(nextTerm('省', multi, history), rare);
});

test('bulk assignment uses lowest rank, preserves exclusions and retains unranked terms', () => {
  const before = editTerm(editTerm(defaults, '省', rare, 'primary'), '省', common, 'testable');
  const { next, changed, missing } = mostFrequent(before);
  assert.equal(termState('省', common, next), 'excluded');
  assert.equal(primaryTerm('省', before), rare);
  let retained = 0;
  let count = 0;
  for (const { studyTargets: [character] } of primaryWritingDeck) {
    const word = primaryTerm(character, next);
    const ranks = commonTerms(character, before).map(term => term.frequencyRank).filter(Boolean);
    if (ranks.length) assert.equal(word.frequencyRank, Math.min(...ranks));
    else {
      retained++;
      assert.equal(word, primaryTerm(character, before));
    }
    if (word.id !== primaryTerm(character, before).id) count++;
    assert.ok(word.spelling.includes(character) && word.meaning && word.reading);
  }
  assert.equal(count, changed);
  assert.equal(retained, missing);
  assert.equal(mostFrequent(next).changed, 0);
});

test('paired clues keep the scheduled term, respect exclusions and survive a backup', () => {
  const character = '整';
  const word = primaryTerm(character, defaults);
  const pair = prefs => readingPair(character, word, prefs, kanjiReference[character]);
  assert.equal(pair(defaults), null);
  const settings = normalizePreferences({ paired: true });
  const backup = parseProgress(JSON.stringify({ ...freshProgress(), writingPreferences: settings }));
  const restored = normalizePreferences(backup.writingPreferences);
  const [kun, on] = pair(restored);
  assert.deepEqual([kun.label, kun.word.reading, on.label, on.word.reading], ['訓読み', 'ととのえる', '音読み', 'ちょうせい']);
  assert.equal(on.word, word);
  const excluded = editTerm(restored, character, kun.word, 'testable');
  assert.equal(pair(excluded)[0].word.reading, 'ととのう');
  assert.equal(pair({ ...excluded, limit: 5000 }), null);
  assert.equal(readingPair(character, kun.word, settings, kanjiReference[character])[1].word.id, word.id);
  assert.equal(readingPair(character, word, settings, {}), null);
});
