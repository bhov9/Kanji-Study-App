# Kanji-Study-App

[Project coding instructions (AGENTS.md)](AGENTS.md) · Edit History is in the app’s main menu.

Japanese kanji writing practice

An offline Japanese study app with Vocabulary, Kanji, Grammar and Pronunciation sections. The Kanji browser covers all 2,136 Jōyō kanji. Its details show up to 15 matched high-frequency words per kanji, ordered by Shiberu's 2026 blended frequency rank. Those matched words are also included in Vocabulary practice; Multiple Common Terms rotates eligible ranked words within the selected frequency limit. Section plans live in `section-plans.js`. Vocabulary recall records known words by stable word ID in its own local storage namespace. In study mode, write the word from its hiragana and English cue, reveal the spelling, then grade each new or due kanji. A kanji shares one review schedule across all words. The history also records the word shown at each review.

## Offline dictionary

Vocabulary opens a local search index of 219,205 English JMdict entries. The service worker saves the compressed dictionary separately from the study shell and resumes partial downloads. Wait for “Dictionary available offline” before disconnecting. Lookup uses the browser's gzip DecompressionStream API. Opening an entry does not create a study card.

To reproduce the release, run `python scripts/build_dictionary.py PATH_TO_PINNED_JMDICT_TGZ` and `python scripts/build_dictionary_compounds.py PATH_TO_PINNED_JMDICTFURIGANA_JSON` from the repository root. Both commands check input hashes. The versioned dictionary manifest lists the archive, checksum, entry count, tags and compressed shards. When updating the release, update the pinned version, checksum, client and service-worker directory together, regenerate the assets, and update the displayed entry count. The compound panel uses common written and reading forms with an attested character breakdown; the five-example cap is for display.

## Project files

| Files | Purpose |
| --- | --- |
| `index.html`, `style.css`, `app.js` | Study screen, progress, and backup controls |
| `data.js` | Vocabulary and reusable kanji breakdowns |
| `curriculum.js` | The official Jōyō repertoire and seven grade groups |
| `kanji-reference.js`, `browser.js`, `kanji-vocabulary.js` | Reference readings and meanings, ranked vocabulary, grade browser, and detail panels |
| `examples.js` | Optional example sentences keyed by stable vocabulary IDs |
| `study.js` | Scheduling and versioned progress format |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installation and offline caching |

GitHub Pages builds the static site with Jekyll. For a local preview that renders the build timestamp and service worker, use [GitHub Pages’ local Jekyll setup](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/testing-your-github-pages-site-locally-with-jekyll).

## Review rules

- Select an outcome for each review target. You can change it up to the moment you press **Next Word**, which saves the final grades together.
- Due kanji come first. The app randomizes among words covering the oldest batch of due characters and avoids repeating the previous word when an alternative is eligible.
- A grade opens once each character in the previous grades has been introduced or marked Memorized. Previously introduced cards remain eligible for review at every grade.
- In **Browse Kanji → Edit Progress**, you can change individual or whole-grade Memorized statuses. **Confirm Changes** saves the pending changes together and keeps existing streaks and review history.
- New kanji enter in grade order while cards await review, with no daily introduction or review cap.
- Consecutive Correct grades schedule reviews after 1, 3, 7, 14, and 28 elapsed days. Six Correct grades make a kanji ready for manual memorization. Further Correct grades keep that status and schedule another review in 28 days.
- Incorrect resets the streak and queues the kanji until 10 distinct other kanji have been graded. Only then does it receive a due date. Kanji in the same submission as the miss and optional practice do not count.
- **Guided Writing** opens per tested kanji after revealing the answer. Tracing does not change grades or review dates.
- Memorized suspends the kanji across the deck. Use Progress to reactivate it for immediate review.
- Progress and feedback stay in separate local storage records. A backup includes both. Restoring an older backup replaces progress and retains current feedback. Keep word IDs stable when editing the deck so earlier review events retain their vocabulary context.

The app reads earlier and current backups. It reconstructs streaks and recalculates active due dates from recorded grades. It preserves the original review history and Memorized statuses. The first successful save writes the updated format under the same browser storage key.

Browse Kanji includes the entire curriculum. Study selects from the vocabulary in `data.js`. Memorizing a kanji from the browser updates its status without adding a vocabulary review. Reactivating a previously studied kanji restores its schedule. A browser-only kanji returns to Not Started when reactivated.

Run the curriculum, grading, scheduling, and migration tests with `node --test tests/*.test.mjs` from this directory.

## Publish to GitHub Pages

1. Commit the contents of this directory to the root of the repository.
2. In repository **Settings → Pages**, select **Deploy from a branch**, choose the branch you committed to (usually `main`), select **/(root)**, and save.
3. When Pages shows the site as live, open it in iPhone Safari. Use **Share → Add to Home Screen** and enable **Open as Web App** if shown.
4. Open the Home Screen app while online and wait for **Ready for offline study**. Grade a kanji, close the app, turn on airplane mode, then reopen it to confirm the deck loads and the grade persists.

Each Pages build stamps **Last app update** in Japan time and uses the same build time in its offline cache revision. Close all open app windows after an update downloads so the new service worker can take over on the next launch.

## Content references

See [Sources and license notices](THIRD-PARTY-NOTICES.md) for the bundled assets, how the source material was adapted, and the applicable redistribution terms. The app includes offline credits under **Sources & Licenses**.

- [MEXT elementary curriculum and grade assignments](https://www.mext.go.jp/component/a_menu/education/micro_detail/__icsFiles/afieldfile/2019/09/26/1413522_001.pdf)
- [National Institute for Educational Policy Research HTML transcription of the official grade table](https://erid.nier.go.jp/files/COFS/h29e/chap2-1.htm)
- [Agency for Cultural Affairs official Jōyō list](https://www.bunka.go.jp/kokugo_nihongo/sisaku/joho/joho/kijun/naikaku/kanji/index.html) and [JIS-to-Unicode cross-reference](https://x0213.org/joyo-kanji-code/index.html)
- [EDRDG JMdict dictionary project](https://www.edrdg.org/wiki/JMdict-EDICT_Dictionary_Project.html)
- [KanjiVG structure reference](https://kanjivg.tagaini.net/)

The ranked kanji vocabulary is built from the 2026 Shiberu Japanese Word Frequency List, matched to common written forms and English senses in the pinned JMdict dictionary. To reproduce it, download the pinned [JmdictFurigana JSON release](https://github.com/Doublevil/JmdictFurigana/releases/download/2.3.1%2B2026-10-25/JmdictFurigana.json) and run `python scripts/build_kanji_vocabulary.py frequency/ja-frequency-2026.tsv PATH_TO_JmdictFurigana.json`. The script checks the source hashes. It writes `kanji-vocabulary.js`; the shared reading table supplements missing splits. Indivisible readings use a position marker in writing practice. See `frequency/README.txt` and [Sources and license notices](THIRD-PARTY-NOTICES.md) for methodology and attribution.

The 2,136 extracted character entries from the Agency for Cultural Affairs PDF match the Unicode cross-reference. The first six groups follow the official MEXT appendix. It lists both 埼 and 崎 in Grade 4, a distinction corrected from the NIER HTML transcription.

The breakdowns describe visible writing forms. Memory aids are original stories created for recall.

`kanji-reference.js` adapts the Japanese on and kun readings and English glosses from [KANJIDIC2](https://www.edrdg.org/kanjidic/kanjd2index_legacy.html), copyright James William Breen and the Electronic Dictionary Research and Development Group. The adapted dictionary data is licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) under the [EDRDG dictionary license](https://www.edrdg.org/edrdg/licence.html). Refresh it from the latest source with `python scripts/update_kanji_reference.py` during content updates.

Add future vocabulary and structural notes to `data.js`. Keep word IDs stable and use the curriculum characters as keys so progress and existing review history continue to match.

The supplemental deck in `grade-vocabulary.js` gives every curriculum character a vocabulary prompt. It uses Japanese spellings, readings, and English glosses from [JMdict](https://www.edrdg.org/wiki/JMdict-EDICT_Dictionary_Project.html), copyright EDRDG and James William Breen, under [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html). The import selects common, grade-appropriate spellings where possible. To reproduce it, download `JMdict_b.gz` from [EDRDG](https://www.edrdg.org/pub/Nihongo/) and run `python scripts/import_grade_vocabulary.py PATH_TO_JMdict_b.gz`.

## Adding example sentences

See [linguistic review exports](linguistic-review/README.md) for the current deck, reading mappings, and selection logic.

Study prompts underline the kana belonging to the tested kanji. When adding vocabulary, the optional fifth field holds reading parts in written character order, including any kana. Store reviewed splits in reviewedReadings in reading-mappings.js. For indivisible readings, leave the split absent. A filled circle indicates the tested kanji and hollow circles show its neighbors.

After revealing the answer, each tested kanji has a Stroke Order panel. The PWA caches the complete curriculum’s KanjiVG path data in 32 small bundles (about 1.9 MB total before compression). A panel reads only the bundle for its character. See the [source and license notice](stroke-data/README.md) or regenerate the bundles with `python scripts/import_kanjivg.py PATH_TO_KANJIVG_CHECKOUT`.

Add records under the vocabulary ID in `examples.js`. Each sentence uses a list of plain Japanese strings, furigana segments such as `{ ruby: '明治', reading: 'めいじ' }`, and exactly one `{ target: true }` slot. The app takes the kana and kanji for the slot from the vocabulary entry. Keep all target characters out of the other segments. Use furigana for difficult or above-grade kanji.

Optional `translation` starts collapsed. A `historicalNote` and its `sources` become available after reveal. Keep drafts out of study until their Japanese has been reviewed and historical claims have been checked against sources. The app displays the first entry marked `reviewed` or `source-checked`, with no empty example frame for words without one.

### Regenerating the pronunciation sample

Use a separate Python 3.11 environment outside the published site. Download the
three F1 files linked in [the notices](THIRD-PARTY-NOTICES.md) to MODEL_DIR
and the tokenizer, config and safetensors from
[Japanese DeBERTa](https://huggingface.co/ku-nlp/deberta-v2-large-japanese-char-wwm)
to BERT_DIR. The first run may download the Open JTalk dictionary.

~~~sh
python -m pip install style-bert-vits2==2.5.0 torch==2.5.1 transformers==4.46.3 "numpy<2" "setuptools<81" scipy soundfile sentencepiece
python scripts/generate-pronunciation.py MODEL_DIR BERT_DIR pronunciation/movie.wav
node --test tests/pronunciation.test.mjs
~~~

Use --text for a different sentence and recheck graph label timing after generation.
[Mecari](https://google.github.io/mecari/) and [OJAD Suzuki-kun](https://www.gavo.t.u-tokyo.ac.jp/ojad/phrasing)
both predicted downsteps after の in 昨日 and ま in 見ました. Mecari predicted
an initial accent for 映画 while OJAD kept 映画を unaccented. The blue curve
measures the bundled recording. Pitch similarity is an experimental comparison
of voiced frames and cannot identify words or assess individual sounds.

For the additional takes, pass --preset relaxed with the F1 model directory or
--preset neutral with the F2 JP-Extra directory. Use relaxed.wav and neutral.wav
respectively. The onset times in pronunciation/sentence.js come from JP-Extra
phoneme durations. The app runs Pitchy on the selected audio locally.

Guided and Shadow use the selected speed and a three-second countdown.
Free uses the learner’s natural tempo. Similarity allows 0.35 semitones of
variation per matched frame. Dictionary variants shown in Accent details may
differ from the reference. The app cannot reliably separate a speaker echo
from the learner, so Shadow provides a visual comparison without a score.

### VOICEVOX Nemo teaching recordings

Start the [Nemo CPU engine](https://github.com/VOICEVOX/voicevox_nemo_engine)
locally. With Node 24 run these commands from the project root. NEMO_PORT
defaults to 50121. The first command replaces the two Nemo WAVs and nemo.js.

~~~sh
node scripts/generate-nemo.mjs
node scripts/check-nemo.mjs
node --test tests/pronunciation.test.mjs
~~~

The generator checks the returned 3/4/2 accents, 11 morae and devoiced し
before synthesis. Both voices use the same LHH / LHHH / LHLL pattern.
Default global speed, intonation and pitch scales are retained. Per-mora
pitch targets and minimum vowel durations are adjusted for clarity, with
a 160 ms pause. The timing map uses the engine’s phoneme frame counts.
Both graphs share mora columns. The acoustic graph uses a fixed ±7 semitone
range around each speaker’s median. Gaps indicate unreliable or absent F0.

Pitchy measurements on the 24 kHz WAV files, in relative semitones, are
shown below. The diagnostic groups frame centers by synthesis boundaries.
A window near し can include the end of ま. No pitch is required for し.

| VOICEVOX Nemo | き | の | う | え | い | が | を | み | ま | し | た |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 女声6 | −2.8 | 0.5 | 0.1 | −0.7 | 0.7 | 0.6 | 0.2 | −3.3 | 0.1 | — | −3.6 |
| 男声1 | −2.2 | 0.4 | 0.5 | −4.6 | 0.7 | 0.8 | 0.4 | −2.3 | −0.1 | 0.1 | −3.4 |

These measurements support the intended rises and the lower final た.
They do not establish an exclusive correct pronunciation. See the
[adverbial and nominal readings of 昨日](https://www.ytv.co.jp/michiura_time/contents/202011/21wumtp2hhbuvk95.html)
and [variants of 映画](https://www.ytv.co.jp/announce/kotoba/back/1401-1500/1416.html).
