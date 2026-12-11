import assert from 'node:assert/strict';
import test from 'node:test';
import { curriculumGrades } from '../curriculum.js';
import { chooseWord, freshProgress } from '../study.js';
import { primaryWritingDeck, multipleWritingDeck } from '../writing-deck.js';

test('every Jōyō kanji has one distinct primary spelling and one writing target', () => {
  assert.equal(primaryWritingDeck.length, curriculumGrades.size);
  assert.equal(new Set(primaryWritingDeck.map(word => word.spelling)).size, curriculumGrades.size);
  const covered = new Set();
  for (const { id, spelling, reading, readingParts, studyTargets } of primaryWritingDeck) {
    assert.ok(id && reading);
    assert.equal(studyTargets.length, 1);
    assert.ok(spelling.includes(studyTargets[0]));
    if (readingParts) {
      assert.equal(readingParts.length, [...spelling].length);
      assert.equal(readingParts.join(''), reading);
    }
    covered.add(studyTargets[0]);
  }
  assert.deepEqual(covered, new Set(curriculumGrades.keys()));
});

test('an existing review for 開 uses 開く in primary mode and can use 開発 in multiple mode', () => {
  const now = new Date(2026, 10, 30).getTime();
  const progress = freshProgress();
  progress.characters.開 = { memorized: false, due: now };
  const primary = chooseWord(primaryWritingDeck, progress, now, () => 0);
  assert.equal(primary.word.spelling, '開く');
  assert.equal(primary.word.reading, 'ひらく');
  assert.deepEqual(primary.targets, ['開']);
  const alternate = multipleWritingDeck.find(word => word.spelling === '開発' && word.studyTargets.includes('開'));
  assert.ok(alternate);
  assert.deepEqual(chooseWord([alternate], progress, now, () => 0).targets, ['開']);
  assert.ok(multipleWritingDeck.some(word => word.spelling === '太陽' && word.studyTargets.includes('太')));
  assert.ok(multipleWritingDeck.every(word => word.spelling !== '十' || word.reading === 'じゅう'));
});

test('宮 uses the common standalone reading みや as its primary writing prompt', () => {
  const prompt = primaryWritingDeck.find(word => word.studyTargets.includes('宮'));
  assert.ok(prompt);
  assert.equal(prompt.spelling, '宮');
  assert.equal(prompt.reading, 'みや');
  assert.deepEqual(prompt.readingParts, ['みや']);
});
