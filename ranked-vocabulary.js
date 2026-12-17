import { curriculumGrades } from './curriculum.js';
import { gradeCard, nextCard, vocabularyProgress } from './ranked-progress.js';

const categories = ['All words', 'Nouns', 'Verbs', 'Adjectives', 'Adverbs', 'Particles',
  'Onomatopoeia / mimetic words', 'Conjunctions', 'Other / mixed'];
const el = (tag, text = '') => Object.assign(document.createElement(tag), { textContent: text });
function button(label, action) {
  const b = el('button', label);
  b.type = 'button';
  b.onclick = action;
  return b;
}
function link(label, url) {
  const a = el('a', label);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

function sentence([japaneseId, englishId], sentences) {
  const ja = sentences[japaneseId], en = sentences[englishId];
  const block = el('div');
  const text = el('p');
  text.lang = 'ja';
  if (ja[4]) {
    let end = 0;
    for (const match of ja[4].matchAll(/\[([^\]|]+)\|([^\]]+)\]/g)) {
      text.append(ja[4].slice(end, match.index));
      const ruby = el('ruby', match[1]);
      ruby.append(el('rt', match[2]));
      text.append(ruby);
      end = match.index + match[0].length;
    }
    text.append(ja[4].slice(end));
  } else text.textContent = ja[1];
  const translation = el('details');
  translation.append(el('summary', 'English translation'), el('p', en[1]));
  const credit = el('small');
  for (const [i, row] of [ja, en].entries()) {
    if (i) credit.append(' · ');
    credit.append(link(row[2] + ' (' + row[3] + ')', 'https://tatoeba.org/en/sentences/show/' + row[0]));
  }
  if (ja[5]) credit.append(' · Reading by ' + ja[5]);
  block.append(text, translation, credit);
  return block;
}

export async function loadRankedCourse(words, openKanji, back) {
  const load = async name => {
    const response = await fetch(new URL('./ranked/' + name + '.json', import.meta.url));
    if (!response.ok) throw Error('Ranked vocabulary unavailable');
    return response.json();
  };
  const [cards, sentences] = await Promise.all([load('cards'), load('sentences')]);
  for (const card of cards) card.id = 'frequency:' + card.entry + ':' + card.lemma + ':' + card.reading;
  const store = vocabularyProgress(cards, words, localStorage);
  const root = document.getElementById('ranked-course');
  const status = document.getElementById('vocab-status');
  let category = categories[0], page = 0, filter = 'All', data;
  let current, review = [], reviewing = false, busy = false;
  const selection = () => category === categories[0] ? cards : cards.filter(c => c.categories.includes(category));
  const known = c => !!data.states[c.id]?.memorized;
  const missed = c => data.states[c.id]?.lastGrade === 'incorrect' && !known(c);

  function header(title) {
    root.replaceChildren(button('Back to vocabulary', back), el('h3', title));
  }
  function showAnswer(card, area) {
    const reading = el('p', card.reading);
    reading.lang = 'ja';
    area.append(reading, el('p', card.gloss));
    if (card.exampleGloss) area.append(el('p', 'In the examples · ' + card.exampleGloss));
    if (card.examples.length) {
      area.append(sentence(card.examples[0], sentences));
      if (card.examples.length > 1) {
        const more = el('details');
        more.append(el('summary', 'Another example'), sentence(card.examples[1], sentences));
        area.append(more);
      }
    } else area.append(el('p', 'No example found yet'));
    for (const c of new Set(card.lemma)) {
      if (curriculumGrades.has(c)) area.append(button(c, () => openKanji(c)));
    }
  }
  function dashboard() {
    data = store.read();
    header('Ranked vocabulary');
    const group = el('div');
    group.className = 'ranked-categories';
    group.setAttribute('role','group');
    group.setAttribute('aria-label','Part of speech');
    for (const name of categories) {
      const b = button(name, () => { category = name; page = 0; dashboard(); });
      b.setAttribute('aria-pressed', String(name === category));
      group.append(b);
    }
    const pool = selection(), mastered = pool.filter(known);
    root.append(group, el('p', mastered.length.toLocaleString() + ' / ' + pool.length.toLocaleString() + ' memorized'));
    const actions = el('div');
    actions.className = 'ranked-actions';
    function start(list) {
      reviewing = !!list;
      review = list ? [...list] : [];
      draw();
    }
    actions.append(button('Study ' + category.toLowerCase(), () => start()));
    if (mastered.length) actions.append(button('Review memorized', () => start(mastered)));
    const retry = pool.filter(missed);
    if (retry.length) actions.append(button('Retry incorrect', () => start(retry)));
    root.append(actions);
    if (mastered.length === pool.length) root.append(el('p','Selection complete'));
    const browse = el('details');
    browse.append(el('summary', 'Browse ranked words'));
    const list = el('div');
    const select = el('select');
    const label = el('label','Show ');
    for (const name of ['All','Unmemorized','Memorized']) select.append(el('option',name));
    select.value = filter;
    select.onchange = () => { filter = select.value; page = 0; rows(); };
    label.append(select);
    browse.append(label, list);
    root.append(browse);
    function rows() {
      const filtered = pool.filter(c => filter === 'All' || known(c) === (filter === 'Memorized'));
      page = Math.min(page, Math.max(0, Math.ceil(filtered.length / 25) - 1));
      const start = page * 25;
      list.replaceChildren(el('p', filtered.length ? (start+1) + '–' + Math.min(start+25, filtered.length) + ' of ' + filtered.length : 'No words'));
      for (const card of filtered.slice(start,start+25)) {
        const row = el('div');
        row.className = 'ranked-row';
        const details = el('details');
        details.append(el('summary', '#' + card.rank + '　' + card.lemma));
        details.ontoggle = () => { if (details.open && details.children.length === 1) showAnswer(card, details); };
        const toggle = button(known(card) ? 'Memorized ✓' : 'Mark memorized', async () => {
          const wasKnown = known(card);
          await save(card, states => { states[card.id] = wasKnown ? null : { memorized: true, correctStreak: 0, due: null }; }, () => {
            dashboard();
            root.querySelector('details').open = true;
          });
        });
        row.append(details, toggle);
        list.append(row);
      }
      if (page) list.append(button('Previous 25', () => { page--; rows(); }));
      if (start + 25 < filtered.length) list.append(button('Next 25', () => { page++; rows(); }));
    }
    browse.ontoggle = () => { if (browse.open) rows(); };
  }

  async function save(card, update, done) {
    if (busy) return;
    busy = true;
    const before = JSON.stringify(data.states[card.id]);
    try {
      data = await store.change(latest => {
        if (before !== JSON.stringify(latest.states[card.id])) throw Error('changed');
        update(latest.states);
      });
      status.textContent = '';
      done();
    } catch (error) {
      if (error.message === 'changed') dashboard();
      status.textContent = error.message === 'changed' ? 'Progress changed in another tab. Choose a word again.' : 'Could not save vocabulary progress.';
    } finally { busy = false; }
  }
  function draw() {
    const pool = selection();
    current = reviewing ? review.shift() : nextCard(pool, data.states);
    root.replaceChildren(button('Back to categories', dashboard),
      el('p', category + ' · ' + pool.filter(known).length + ' / ' + pool.length + ' memorized'));
    if (!current) {
      root.append(el('h3', reviewing || pool.every(known) ? 'Selection complete' : 'No words due now'));
      return;
    }
    const card = current;
    const title = el('h3', card.lemma);
    title.lang = 'ja';
    title.tabIndex = -1;
    root.append(el('p', 'Frequency rank ' + card.rank.toLocaleString()), title);
    title.focus({preventScroll:true});
    const reveal = button('Show Answer', () => {
      reveal.remove();
      showAnswer(card,root);
      const grades = el('div');
      grades.className = 'grades';
      for (const label of ['Correct','Incorrect','Memorized']) {
        grades.append(button(label, () => save(card, states => {
          // Correct in an explicit memorized review keeps the word learned.
          if (!(known(card) && label === 'Correct')) gradeCard(states, card.id, label.toLowerCase());
        }, draw)));
      }
      root.append(grades);
    });
    reveal.className = 'primary';
    root.append(reveal);
  }
  return { dashboard, store };
}
