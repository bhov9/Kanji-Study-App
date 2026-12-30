# Sources and license notices

## Curriculum

- [常用漢字表 (2010 Cabinet Notification No. 2)](https://www.bunka.go.jp/kokugo_nihongo/sisaku/joho/joho/kijun/naikaku/kanji/), published by Japan’s Agency for Cultural Affairs, supplies the 2,136 characters. The app extracts the characters and regroups them in `curriculum.js`. The notice also includes official standard readings. The readings in Kanji Details come from KANJIDIC2.
- [Elementary School Course of Study (2017), grade allocation appendix](https://www.mext.go.jp/content/20230120-mxt_kyoiku02-100002604_01.pdf), published by Japan’s Ministry of Education, Culture, Sports, Science and Technology (MEXT), supplies the character assignments for Grades 1–6. The app reformats the groupings and places the remaining Jōyō characters in a seventh group.
- [The promulgation of the Gakusei](https://www.mext.go.jp/b_menu/hakusho/html/others/detail/mext_03459.html), published by MEXT, is the reference for the short, paraphrased historical note in `examples.js`.

The [Agency’s website policy](https://www.bunka.go.jp/bunkacho_homepage/) refers users to the [MEXT website reuse terms](https://www.mext.go.jp/b_menu/1351168.htm) for its content. Those terms permit redistribution and adaptation of covered materials, including commercial reuse, and ask for source credit and identification of edits. The app uses the government lists and a historical fact from these sources. Its extracted groupings and paraphrase are app edits.

The [NIER HTML grade table](https://erid.nier.go.jp/files/COFS/h29e/chap2-1.htm) and [Project X0213 code table](https://x0213.org/joyo-kanji-code/index.html) were used for cross-checking. The app distributes the character and grade data from the official government tables. It ships neither comparison file nor Project X0213’s encoding mappings.

The official example panel adapts the reading-specific example lists from the Agency’s 2010 Jōyō table under the government reuse terms above. Its stroke counts are calculated from the bundled KanjiVG paths credited below.

## Dictionary data

- [Shiberu Japanese Word Frequency List 2026](https://shiberu.app/japanese-frequency-list) supplies word ranks and per-million counts. The app retains the original 80,000-row TSV and upstream README in `frequency/`, and `scripts/build_kanji_vocabulary.py` joins the highest-ranked Jōyō-containing words to the local JMdict dictionary. Shiberu's required credit: “Shiberu Japanese Word Frequency List 2026 by Shiberu (https://shiberu.app/japanese-frequency-list), licensed under CC BY 4.0.” Source list: modern web pages, forums/Q&A/reviews, chat, subtitles/captions, and Japanese Wikipedia; the file contains counts, not source text. Its frequency values are blended counts, not a conversation-only ranking.

Copyright © James William Breen and the Electronic Dictionary Research and Development Group (EDRDG). EDRDG’s [dictionary license and attribution terms](https://www.edrdg.org/edrdg/licence.html) permit copying, redistribution, and adaptation under [Creative Commons Attribution-ShareAlike 4.0 International](licenses/CC-BY-SA-4.0.txt). The bundled adaptations below are distributed under the same license.

- [JMdict project documentation](https://www.edrdg.org/wiki/JMdict-EDICT_Dictionary_Project.html) and [upstream files](https://www.edrdg.org/pub/Nihongo/). `grade-vocabulary.js` selects spellings, readings, and English glosses from `JMdict_b.gz`, formats them as study prompts, and adds kana-to-character alignment where available. The file header records the archive’s SHA-256, and `scripts/import_grade_vocabulary.py` documents the selection and conversion.
- [KANJIDIC project documentation](https://www.edrdg.org/wiki/KANJIDIC_Project.html) and [KANJIDIC2 file documentation](https://www.edrdg.org/kanjidic/kanjd2index_legacy.html). `kanji-reference.js` filters the XML to the Jōyō characters and reformats the Japanese on and kun readings and English glosses as JavaScript. The file header records the snapshot date, and `scripts/update_kanji_reference.py` records the upstream download and conversion.

- [JmdictFurigana release 2.3.1+2026-10-25](https://github.com/Doublevil/JmdictFurigana/releases/tag/2.3.1%2B2026-10-25), by Doublevil, supplies word-specific furigana derived from JMdict. The project licenses its dataset under the same CC BY-SA terms as JMdict. `reading-mappings.js` adapts that dataset into per-character kana arrays for existing words with missing mappings and is distributed under [CC BY-SA 4.0](licenses/CC-BY-SA-4.0.txt). The MIT-licensed generator code and the separate name dataset are outside this import.

The seven added teaching forms and the word-detail layer use the English JMdict snapshot distributed by [jmdict-simplified](https://github.com/scriptin/jmdict-simplified). Glosses, sense-specific parts of speech and usage labels are restricted to the written and spoken form. Reading splits are drawn from JmdictFurigana only where each character aligns and the parts reconstruct the pronunciation. Newspaper frequency bands and form usage labels come from the production JMdict review export. The [source manifest](linguistic-review/word-detail-sources.json) records upstream versions and hashes. These dictionary data adaptations are CC BY-SA 4.0.

The full offline English dictionary is adapted from EDRDG JMdict via jmdict-simplified 3.6.2+20261123231529. Entry IDs, form and sense restrictions, English glosses and usage tags are retained in compressed records. The search and preview indexes are derived from these records. The compound examples combine JMdict common-form markers with JmdictFurigana 2.3.1+2026-10-25. These data and derived indexes are distributed under CC BY-SA 4.0. See the [pinned dictionary manifest](dictionary/3.6.2+20261123231529/manifest.json) and the [furigana source and checksum](linguistic-review/word-detail-sources.json).

`kanji-vocabulary.js` combines the Shiberu frequency ranks with common JMdict spellings and matching JMdict English senses. Unique, character-aligned readings are included only when supported by the pinned JmdictFurigana data; other entries remain usable in Vocabulary practice but are not offered as segmented writing prompts. The rank source and the JMdict-derived fields retain their respective CC BY 4.0 and CC BY-SA 4.0 attributions.

## Stroke-order data

[KanjiVG](https://github.com/KanjiVG/kanjivg#licence) is copyright © Ulrich Apel and contributors. [CC BY-SA 3.0](stroke-data/KANJIVG-LICENSE.txt) permits redistribution and adaptation with attribution and ShareAlike. `stroke-data/*.json` carries the ordered paths from the canonical Japanese SVGs, reformatted as JSON for Stroke Order and Practice Writing. Those adaptations are distributed under CC BY-SA 3.0. The [stroke data notice](stroke-data/README.md) records the source revision and conversion details.

### Kanji component study explanations

The additional component notes in `components.js` are original English explanations informed by [Kanjipedia](https://www.kanjipedia.jp/) (Kadokawa Shin Jigen), the [CUHK Multi-function Chinese Character Database](https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/), the [Taiwan MOE Variant Dictionary](https://dict.variants.moe.edu.tw/), [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), and [Dong Chinese](https://blog.dong-chinese.com/2019/07/07/character-origins.html). These sources are research references; their dictionary databases, source prose, and the development-only research audit are not bundled. KanjiVG shape data and KANJIDIC2 reference data retain their existing license notices. The notes are learner-oriented research drafts, not expert-reviewed historical entries. Component membership and similar-kanji results describe modern visual shapes, not necessarily historical semantic or phonetic relationships.

## Review scheduler

[ts-fsrs 5.2.3](https://github.com/open-spaced-repetition/ts-fsrs/tree/v5.2.3) is copyright © 2025 Open Spaced Repetition. The library from earlier releases remains in the repository with its [MIT License](vendor/ts-fsrs.LICENSE). Current GitHub Pages builds exclude the library.

## Artwork and fonts

The War-Camp Parchment illustration (`art/war-camp.webp`) and current `icons/jinchu-*.png` were generated for the project with OpenAI image generation, then resized and exported as WebP and PNG. The [OpenAI terms on output](https://openai.com/policies/terms-of-use/#content) assign OpenAI’s rights in the output, if any, to the user to the extent permitted by law. The images are credited as generated artwork.

The CSS uses fonts already installed on the device. The app ships no font files and requests no remote fonts. The three unused original green icon PNGs were drawn for the first release using the Windows Yu Gothic font. See [Microsoft’s guidance on rendered graphics and font redistribution](https://learn.microsoft.com/en-us/typography/fonts/font-faq). The legacy icons are excluded from the current Pages build.

## Hiragana soundboard recordings

[FUN Japanese Learning](https://funjapaneselearning.com/) recordings, distributed by Arsalan Anwari in [Kana Sounds, revision 6de3a8ad](https://huggingface.co/datasets/arsalan-anwari/kana-sounds/tree/6de3a8ad639b29ad2e58276e6ef51038591cb95f), under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The dataset identifies one reader. The app bundles 104 original MP3s into one offline asset and skips low-level leading and trailing silence during playback. Each entry in `kids/hiragana/clips.js` includes its original file path. Run `python kids/hiragana/build_audio.py` to rebuild the pack.

## Ranked vocabulary course

The course combines the Shiberu Japanese Word Frequency List 2026 by Shiberu ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) with adapted JMdict entry, gloss and POS data from EDRDG ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). [Shiberu source](https://shiberu.app/japanese-frequency-list) · [JMdict](https://www.edrdg.org/wiki/JMdict-EDICT_Dictionary_Project.html)

Japanese example sentences, English translations and available Japanese transcriptions come from community contributors to Tatoeba. The app credits the sentence contributors and links each text to its source ID. Examples may lack professional review. The weekly text exports carry [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). Records listed in each language's CC0 export are marked [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Reading annotations use the Tatoeba export with contributor credit. [Tatoeba downloads](https://tatoeba.org/en/downloads) · [EDRDG indexing](https://www.edrdg.org/wiki/Sentence-Dictionary_Linking.html) · [Snapshot and transformation notes](scripts/ranked-vocabulary.md)

## Pronunciation practice

The reference in [movie.wav](pronunciation/movie.wav) was synthesized locally with
[Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2) 2.5.0,
[litagin’s JVNV F1 JP-Extra model](https://huggingface.co/litagin/style_bert_vits2_jvnv/tree/main/jvnv-F1-jp)
trained on the [JVNV corpus](https://sites.google.com/site/shinnosuketakamichi/research-topics/jvnv_corpus).
The model and this generated recording are licensed under
[CC BY-SA 4.0](licenses/CC-BY-SA-4.0.txt). The recording uses Japanese,
Neutral style, normal speed and the sentence 昨日、映画を見ました。 No model weights are distributed.

[Pitchy 4.1.0](https://github.com/ianprime0509/pitchy) by Ian Johnson
([MIT](licenses/pitchy.txt)) and [fft.js 4.0.4](https://github.com/indutny/fft.js)
by Fedor Indutny ([MIT](licenses/fft.txt)) are bundled locally in pronunciation/.
The import and export statements were adapted for native browser modules.

The alternate recordings [relaxed.wav](pronunciation/relaxed.wav) and
[neutral.wav](pronunciation/neutral.wav) use the same engine and JVNV corpus,
with litagin’s F1 and [F2 JP-Extra](https://huggingface.co/litagin/style_bert_vits2_jvnv/tree/main/jvnv-F2-jp)
respectively. Both are new Neutral-style syntheses with changed punctuation,
seed and duration, distributed under [CC BY-SA 4.0](licenses/CC-BY-SA-4.0.txt).

### VOICEVOX Nemo

[female.wav](pronunciation/female.wav) and [male.wav](pronunciation/male.wav)
were generated locally using [VOICEVOX Nemo](https://voicevox.hiroshiba.jp/nemo/)
0.26.0, 女声6 and 男声1. These recordings are separate from the JVNV license above.
Use requires VOICEVOX Nemo credit and compliance with the
[VOICEVOX Nemo terms](https://voicevox.hiroshiba.jp/nemo/term/), including
the prohibition on machine learning use. Anyone granting further permission
to use these recordings must require recipients to comply with the voice
library terms and pass both obligations on to subsequent recipients.
