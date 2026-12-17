import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { nextCard, gradeCard, vocabularyProgress } from '../ranked-progress.js';

const load = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const cards = load('../ranked/cards.json');
const sentences = load('../ranked/sentences.json');
const report = load('../scripts/ranked-coverage.json');

test('every frequency rank is accounted for, with source-linked examples and valid transcriptions', () => {
  const ranks = cards.map(c => c.rank);
  assert.deepEqual(ranks, [...ranks].sort((a,b) => a-b));
  assert.equal(cards.length, report.mapped);
  assert.deepEqual([...ranks, ...report.unmatched.map(r => r[0])].sort((a,b) => a-b),
    Array.from({length:10000}, (_,i) => i+1));
  assert.deepEqual(cards.filter(c => !c.examples.length).map(c => [c.rank,c.lemma]), report.uncovered);
  assert.equal(new Set(cards.map(c => [c.entry,c.lemma,c.reading].join(':'))).size,cards.length);
  for (const c of cards) {
    assert(c.pos.length && c.categories.length && c.reading && c.gloss && c.per_million > 0);
    for (const [ja,en,surface] of c.examples) {
      assert(sentences[ja][1].includes(surface));
      for (const id of [ja,en]) {
        const [sid,text,author,license] = sentences[id];
        assert.equal(id,sid);
        assert(text && author && ['CC0','CC BY 2.0 FR'].includes(license));
      }
    }
  }
  for (const row of Object.values(sentences).filter(row => row[4])) {
    assert.equal(row[4].replace(/\[([^\]|]+)\|[^\]]+\]/g,'$1'),row[1]);
    assert(row[5]);
  }
  assert.equal(cards[0].lemma,'の');
  assert(cards[0].categories.includes('Particles'));
});

test('ascending introductions, spaced reviews, memorization and distinct-item retries', () => {
  const pool = Array.from({length:13},(_,i) => ({id:'w'+i}));
  const states = {};
  gradeCard(states,'w0','incorrect',0);
  for (let i=1;i<=9;i++) {
    assert.equal(nextCard(pool,states,0).id,'w'+i);
    gradeCard(states,'w'+i,'correct',0);
  }
  gradeCard(states,'w1','correct',1);
  assert.equal(states.w0.due,null);
  gradeCard(states,'w10','memorized',2);
  assert.equal(nextCard(pool,states,2).id,'w0');
  gradeCard(states,'w0','correct',2);
  assert.equal(states.w0.due,2+86400000);
  gradeCard(states,'w0','correct',states.w0.due);
  assert.equal(states.w0.due,2+4*86400000);
  assert.equal(nextCard(pool,states,3).id,'w11');
});

test('legacy known IDs, atomic backup validation and persisted overrides', async () => {
  const values = new Map([['kanji-practice.vocabulary.known.old','1']]);
  const storage = {get length(){return values.size},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const store = vocabularyProgress([{id:'word',lemma:'海',reading:'うみ',entry:'1'}],
    [{id:'old',spelling:'海',reading:'うみ',jmdictId:'1'},{id:'different',spelling:'海',reading:'うみ',jmdictId:'2'}],storage);
  assert(store.read().states.word.memorized);
  await store.change(data => { data.states.word=null; });
  assert.equal(store.read().states.word,null);
  assert.equal(storage.getItem('kanji-practice.vocabulary.known.old'),'1');
  await store.restore({type:'kanji-practice.vocabulary',known:['different']});
  assert.deepEqual(store.known(store.read()),['different']);
  const snapshot = store.read();
  const backup = {type:'kanji-practice.vocabulary',version:2,ranked:snapshot,known:['different']};
  await store.restore(backup);
  assert.deepEqual(store.read(),snapshot);
  assert.throws(()=>store.restore({...backup,ranked:{...snapshot,states:{word:{memorized:'wrong'}}}}));
  assert.deepEqual(store.read(),snapshot);
});

test('an ambiguous legacy spelling without an entry ID keeps its legacy known status', () => {
  const oldKey = 'kanji-practice.vocabulary.known.old';
  const storage = { length: 1, key: () => oldKey, getItem: key => key === oldKey ? '1' : null };
  const store = vocabularyProgress([{id:'ranked', lemma:'海', reading:'うみ', entry:'1', ambiguousForm:true}],
    [{id:'old', spelling:'海', reading:'うみ'}], storage);
  const progress = store.read();
  assert.deepEqual(store.known(progress), ['old']);
  assert.equal(progress.states.ranked, undefined);
});
