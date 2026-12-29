import { setupDictionary } from './dictionary.js';
import { words } from './data.js';
import { frequentVocabulary, frequentVocabularyByKanji } from './kanji-vocabulary.js';
import { exampleFor } from './examples.js';

const byId = id => document.getElementById(id);
function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function details(word, container) {
  container.replaceChildren(element('h3', word.spelling), element('p', word.reading + ' · ' + word.meaning));
  if (word.senses?.length) {
    const senses = element('ol', '');
    for (const sense of word.senses) {
      const item = element('li', sense.glosses.join('; '));
      const labels = [...sense.pos, ...sense.labels];
      if (labels.length) item.append(element('small', labels.join(' · ')));
      senses.append(item);
    }
    container.append(senses);
  }
  const parts = word.verifiedParts ?? word.readingParts;
  if (parts) {
    container.append(element('p', [...word.spelling].map((c,i) =>
      c === parts[i] ? c : c + '（' + parts[i] + '）').join(' ')));
  }
  const priority = word.dictionaryPriority;
  if (priority?.frequencyBand) container.append(element('p', 'JMdict newspaper frequency band · ' + priority.frequencyBand));
  if (priority?.usageFlags.length) container.append(element('p', priority.usageFlags.join(' · ')));
  if (word.frequencyRank) container.append(element('p', `Shiberu frequency rank ${word.frequencyRank.toLocaleString()} · ${word.frequencyPerMillion.toLocaleString()} per million words`));
  if (word.jmdictId) container.append(element('small', 'JMdict entry ' + word.jmdictId));
  const example = exampleFor(word.id);
  if (example) {
    container.append(element('p', example.parts.map(p => typeof p === 'string' ? p : p.target ? word.spelling : p.ruby).join('')),
      element('p', example.translation));
  }
}

export function setupVocabulary(openKanji) {
  const openDictionary = setupDictionary(openKanji);
  let queue = [];
  let current;
  const known = new Set();
  let loading, ranked, navigation = 0;
  function course() {
    loading ??= import('./ranked-vocabulary.js')
      .then(module => module.loadRankedCourse(words, openKanji, browse))
      .then(result => ranked = result)
      .catch(error => { loading = undefined; throw error; });
    return loading;
  }
  function read() {
    known.clear();
    for (const id of ranked.store.known(ranked.store.read())) known.add(id);
  }
  function failure() {
    byId('vocab-status').textContent = 'Vocabulary data or storage is unavailable. Reopen online or check device storage.';
  }
  const counts = () => {
    byId('vocab-coverage').textContent = words.length.toLocaleString() + ' study words · ' + known.size.toLocaleString() + ' marked known';
  };
  function showDetails(word, container) {
    details(word, container);
    for (const char of word.characters) {
      const button = element('button', char);
      button.setAttribute('aria-label', 'Kanji details · ' + char);
      button.onclick = () => openKanji(char);
      container.append(button);
    }
  }
  function draw() {
    current = queue.shift();
    byId('vocab-front').textContent = current?.spelling ?? 'Session complete';
    byId('vocab-answer').replaceChildren();
    byId('vocab-answer').hidden = true;
    byId('vocab-grade').hidden = true;
    byId('vocab-reveal').hidden = !current;
    counts();
  }
  async function grade(remembered) {
    if (!current) return;
    try {
      const word = current;
      current = undefined;
      await ranked.store.change(data => ranked.store.setLegacy(data, word.id, remembered));
      if (!remembered) queue.push(word);
      read();
    } catch { failure(); browse(); return; }
    draw();
  }
  function startStudy(source, limit = 10) {
    const unknown = source.filter(w => !known.has(w.id));
    const pool = [...(unknown.length ? unknown : source)];
    queue = [];
    while (pool.length && queue.length < limit) queue.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    byId('vocab-browse').hidden = true;
    byId('vocab-session').hidden = false;
    draw();
  }
  byId('vocab-study').onclick = async () => {
    const request = ++navigation;
    try {
      const view = await course();
      if (request !== navigation) return;
      view.dashboard();
      byId('vocab-browse').hidden = true;
      byId('vocab-coverage').hidden = true;
      byId('ranked-course').hidden = false;
    } catch { failure(); }
  };
  async function studyKanji(character) {
    const request = ++navigation;
    try {
      await course();
      if (request !== navigation) return;
      read();
    } catch { failure(); return; }
    byId('vocab-coverage').hidden = false;
    counts();
    const selected = (frequentVocabularyByKanji[character] ?? []).map(index => {
      const [, , spelling, reading] = frequentVocabulary[index];
      return words.find(word => word.spelling === spelling && word.reading === reading);
    }).filter(Boolean);
    startStudy(selected, Math.min(15, selected.length));
  }
  byId('vocab-reveal').onclick = () => {
    showDetails(current, byId('vocab-answer'));
    byId('vocab-answer').hidden = false;
    byId('vocab-grade').hidden = false;
    byId('vocab-reveal').hidden = true;
  };
  byId('vocab-again').onclick = () => grade(false);
  byId('vocab-known').onclick = () => grade(true);
  function browse() {
    navigation++;
    byId('vocab-coverage').hidden = true;
    byId('ranked-course').hidden = true;
    openDictionary();
    byId('vocab-browse').hidden = false;
    byId('vocab-session').hidden = true;
  }
  async function vocabularyFile() {
    const {store} = await course();
    const data = store.read();
    const backup = { type: 'kanji-practice.vocabulary', version: 2, known: store.known(data), ranked: data };
    return new File([JSON.stringify(backup)], 'vocabulary-known.json', { type: 'application/json' });
  }

  byId('vocab-export').onclick = async () => {
    let file;
    try { file = await vocabularyFile(); } catch { failure(); return; }
    const url = URL.createObjectURL(file);
    const a = element('a', '');
    a.href = url;
    a.download = 'vocabulary-known.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  byId('vocab-import').onclick = () => byId('vocab-file').click();
  byId('vocab-file').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const saved = JSON.parse(await file.text());
      const {store} = await course();
      await store.restore(saved);
      byId('vocab-status').textContent = 'Imported vocabulary progress.';
    } catch { byId('vocab-status').textContent = 'Could not import known words. Check the backup and device storage.'; }
    browse();
  };
  byId('vocab-end').onclick = browse;
  return { browse, studyKanji, vocabularyFile };
}
