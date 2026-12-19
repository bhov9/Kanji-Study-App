function readingVariants(reading) {
  const result = new Set([reading]);
  const voiced = {'か':'が','き':'ぎ','く':'ぐ','け':'げ','こ':'ご','さ':'ざ','し':'じ','す':'ず','せ':'ぜ','そ':'ぞ','た':'だ','ち':'ぢ','つ':'づ','て':'で','と':'ど','は':'ば','ひ':'び','ふ':'ぶ','へ':'べ','ほ':'ぼ'};
  if (voiced[reading[0]]) result.add(voiced[reading[0]] + reading.slice(1));
  if (/[くちつ]$/u.test(reading)) result.add(reading.slice(0,-1)+'っ');
  return result;
}

function classifyReading(character, spelling, reading, parts, reference) {
  const chars = [...spelling];
  const positions = chars.map((c,i) => c === character ? i : -1).filter(i => i >= 0);
  const normalized = value => value.replace(/[ァ-ヶ]/gu,c => String.fromCharCode(c.charCodeAt(0)-96)).replace(/-/gu,'');
  const kun = (reference?.kun ?? []).flatMap(value => {
    const [stem, suffix=''] = normalized(value).split('.');
    return [stem,stem+suffix].filter(Boolean);
  });
  const on = (reference?.on ?? []).map(normalized).filter(Boolean);
  let observed = [];
  if (Array.isArray(parts) && parts.length === chars.length && parts.join('') === reading) {
    observed = positions.map(i => parts[i]).filter(Boolean);
  } else if (chars.filter(c => /\p{Script=Han}/u.test(c)).length === 1 && positions.length === 1) {
    const i = positions[0], prefix = chars.slice(0,i).join(''), suffix = chars.slice(i+1).join('');
    if (reading.startsWith(prefix) && reading.endsWith(suffix) && reading.length > prefix.length+suffix.length)
      observed = [reading.slice(prefix.length,reading.length-suffix.length)];
  }
  if (!observed.length) return 'other';
  const matches = (part, list) => list.some(value => readingVariants(value).has(part));
  const types = observed.map(part => {
    const k = matches(part,kun), o = matches(part,on);
    return k && !o ? 'kun' : o && !k ? 'on' : 'other';
  });
  return types.every(t => t === types[0]) ? types[0] : 'other';
}

function selectEntries(character, words, index) {
  const entries = (index[character] ?? []).map(i => words[i]).filter(row => Array.isArray(row) && typeof row[2]==='string' && row[2].includes(character) && typeof row[3]==='string' && typeof row[4]==='string' && Number.isFinite(row[0]));
  entries.sort((a,b)=>a[0]-b[0]);
  const seen=new Set();
  const unique=entries.filter(row=>{const key=row[2]+'\u0000'+row[3];if(seen.has(key))return false;seen.add(key);return true;});
  return unique.slice(0,Math.max(10,unique.filter(row=>row[0]<=10000).length));
}

function makeElement(tag, text, className) {
  const el = document.createElement(tag);
  if(text) el.textContent=text;
  if(className) el.className=className;
  return el;
}

function makeRuby(spelling, reading, parts) {
  const word=makeElement('span','','common-words-japanese');
  word.lang='ja';
  const chars=[...spelling];
  const ruby=(base,rt)=>{const el=makeElement('ruby');el.append(document.createTextNode(base),makeElement('rt',rt));return el;};
  if(!Array.isArray(parts)||parts.length!==chars.length||parts.join('')!==reading){
    word.append(ruby(spelling,reading));return word;
  }
  chars.forEach((c,i)=>word.append(/\p{Script=Han}/u.test(c)?ruby(c,parts[i]):document.createTextNode(c)));
  return word;
}

async function openCommonWords(character, reference, choices) {
  const dialog=makeElement('dialog','','common-words-dialog');
  if(typeof dialog.showModal!=='function') throw new Error('Dialog unavailable');
  const header=makeElement('header','','common-words-header');
  const title=makeElement('h2',`Common words · ${character}`);
  title.id='common-words-popup-title';
  dialog.setAttribute('aria-labelledby',title.id);
  const close=makeElement('button','×','quiet common-words-close');
  close.type='button';close.setAttribute('aria-label','Close common words');
  close.addEventListener('click',()=>dialog.close());
  header.append(title,close);
  const content=makeElement('div','','common-words-content');
  content.append(makeElement('p','Loading common words…','muted'));
  dialog.append(header,content);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  try{dialog.showModal();}catch(error){dialog.remove();throw error;}
  try {
    let entries, fallback=false;
    try {
      const data=await import('./compound-popup-vocabulary.js');
      entries=selectEntries(character,data.kanjiCompoundVocabulary,data.kanjiCompoundsByKanji);
      if(!entries.length) throw new Error('No expanded entries');
    } catch(error) {
      const data=await import('./kanji-vocabulary.js');
      entries=selectEntries(character,data.frequentVocabulary,data.frequentVocabularyByKanji);
      fallback=true;
    }
    if(!dialog.open)return;
    content.replaceChildren();
    let selected = choices.selected;
    const status = makeElement('p');
    status.setAttribute('role', 'status');
    const reset = makeElement('button', 'Restore default', 'quiet');
    reset.type = 'button';
    const controls = [];
    const matches = word => word.spelling === selected.spelling && word.reading === selected.reading;
    function refresh() {
      status.textContent = `Primary word: ${selected.spelling} (${selected.reading}). Used in One primary word mode.`;
      reset.disabled = matches(choices.original);
      for (const { button, word } of controls) {
        button.disabled = matches(word);
        button.textContent = button.disabled ? 'Primary word' : 'Use for testing';
        button.setAttribute('aria-label', button.textContent + ' · ' + word.spelling + ' (' + word.reading + ')');
      }
    }
    function select(word) {
      try {
        choices.save(word);
        selected = word;
        refresh();
      } catch {
        status.textContent = 'Could not save the primary word. Check browser storage and try again.';
      }
    }
    reset.addEventListener('click', () => select(choices.original));
    content.append(status, reset);
    const groups=[['kun','Kun’yomi (訓読み)'],['on','On’yomi (音読み)'],['other','Other / uncertain readings']];
    for(const [type,label] of groups){
      const matching=entries.filter(row=>classifyReading(character,row[2],row[3],row[6],reference)===type);
      if(!matching.length)continue;
      const section=makeElement('section');
      section.append(makeElement('h3',label));
      const list=makeElement('ol','','common-words-list');
      for(const [rank,,spelling,reading,meaning,,parts] of matching){
        const item=makeElement('li');
        const translation=makeElement('div','','common-words-translation');
        translation.append(makeElement('span',meaning),makeElement('small',`Rank ${rank.toLocaleString()}`));
        const word = { spelling, reading, meaning, readingParts: parts };
        const button = makeElement('button', '', 'quiet');
        button.type = 'button';
        button.addEventListener('click', () => select(word));
        controls.push({ button, word });
        translation.append(button);
        item.append(makeRuby(spelling,reading,parts),translation);
        list.append(item);
      }
      section.append(list);content.append(section);
    }
    refresh();
    if(!entries.length)content.append(makeElement('p','No ranked words available for this kanji.','muted'));
    else if(fallback)content.append(makeElement('p','Showing the available study vocabulary. Expanded rankings are unavailable.','muted'));
  }catch(error){
    if(dialog.open)content.replaceChildren(makeElement('p','Common words could not be loaded. Reconnect and try again.','muted'));
    console.warn('Common words popup:',error);
  }
}

export { openCommonWords };
