import assert from 'node:assert/strict';
import test from 'node:test';
import { primaryWritingDeck } from '../writing-deck.js';
import { wordFuriganaParts } from '../word-furigana.js';

test('verified reading parts align ruby with each kanji in a compound', () => {
  assert.deepEqual(wordFuriganaParts({ spelling: '農業', reading: 'のうぎょう', readingParts: ['のう', 'ぎょう'] }), [
    { kanji: '農', reading: 'のう' }, { kanji: '業', reading: 'ぎょう' },
  ]);
});

test('kana okurigana remains next to the kanji, outside its ruby', () => {
  assert.deepEqual(wordFuriganaParts({ spelling: '食べる', reading: 'たべる', readingParts: ['た', 'べ', 'る'] }), [
    { kanji: '食', reading: 'た' }, { text: 'べる' },
  ]);
});

test('missing or malformed mappings fall back to one whole-word ruby', () => {
  const word = { spelling: '今日', reading: 'きょう', readingParts: ['きょ'] };
  assert.deepEqual(wordFuriganaParts(word), [{ kanji: '今日', reading: 'きょう' }]);
});

test('all primary writing words retain their complete spelling and reading', () => {
  for (const word of primaryWritingDeck) {
    const parts = wordFuriganaParts(word);
    assert.equal(parts.map(part => part.kanji ?? part.text).join(''), word.spelling, word.id);
    assert.equal(parts.map(part => part.reading ?? part.text).join(''), word.reading, word.id);
  }
});
