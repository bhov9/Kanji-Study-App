# Ranked vocabulary build

The course reads ranks 1–10,000 of the repository's Shiberu TSV and the English entry shards under `dictionary/3.6.2+20261123231529/`. The builder verifies consecutive input ranks and keeps original ranks when some lemmas lack a suitable dictionary record. The kanji-specific teaching list is used only to recognize existing learner progress. The browser loads two local JSON assets, both included in the offline app shell.

## Reproduce the snapshot

Run `python scripts/build_ranked_vocabulary.py PATH_TO_EXPORT_DIRECTORY` from the checkout with Python 3.10 or newer. Use a separate directory containing these nine downloads. The 2026-12-12 Tatoeba weekly exports and 2026-12-16 EDRDG file were used for this build. Updated upstream files can produce different results. Compare SHA-256 values with [the build report](ranked-coverage.json) before treating a rebuild as the same snapshot.

- [EDRDG English JMdict with sense-linked examples](https://www.edrdg.org/pub/Nihongo/JMdict_e_examp.gz)
- [Japanese word indices and linked translation IDs](https://downloads.tatoeba.org/exports/jpn_indices.tar.bz2)
- [Japanese sentences and contributors](https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences_detailed.tsv.bz2) and [English sentences and contributors](https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences_detailed.tsv.bz2)
- [Japanese CC0 IDs](https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences_CC0.tsv.bz2) and [English CC0 IDs](https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences_CC0.tsv.bz2)
- [Sentence reviews](https://downloads.tatoeba.org/exports/users_sentences.csv), [tags](https://downloads.tatoeba.org/exports/tags.tar.bz2) and [Japanese transcriptions](https://downloads.tatoeba.org/exports/per_language/jpn/jpn_transcriptions.tsv.bz2)

The repository also contains the [Shiberu source notes](../frequency/README.txt) and [pinned dictionary manifest](../dictionary/3.6.2+20261123231529/manifest.json).

## Matching and teaching senses

Match exact written forms or kana readings. Respect reading and sense restrictions. Exclude obsolete, archaic, derogatory, offensive and vulgar senses. Explicit entry choices in `PIN` resolve high-frequency homographs such as the topic particle は. Other candidates prefer the adjacent same-frequency spelling/reading evidence described by Shiberu, common forms, kana usage, dictionary form order, then indexed example frequency. Entry ID breaks remaining ties. A frequency lemma does not identify a sense by itself. The report lists ranks with competing entry candidates for editorial review.

The answer gives up to three glosses from the first applicable sense. If only a later sense has an example, the answer also identifies that sense's gloss. Categories use all applicable senses. Raw POS and usage codes accompany each record. The mapping in `categories()` assigns noun and pronoun tags to Nouns, conjugating verb classes to Verbs, and the verbal-noun tag `vs` to both. The adjective classes include i- and na-adjectives. Adverb, particle and conjunction tags map to their namesakes. The usage label `on-mim` adds the mimetic category. Auxiliaries, copulas, affixes, expressions, counters, numbers, interjections and explicitly unclassified words use Other / mixed. Transitivity modifies verbs. Unrecognized POS codes appear in the audit report.

## Example selection and attribution

EDRDG examples require matching entry ID, sense number, English gloss sequence and both current Tatoeba texts. The official Japanese indices supplement those links. An index must identify one entry by headword, reading or explicit ID and resolve a numbered sense or a single-sense entry. Explicit index readings must match the card reading. Both sentence IDs must have attributed text, and the indexed surface must occur in the Japanese sentence. The English sentence comes from the linked translation ID.

Exclude negative community reviews on either side, flagged tags and selected sensitive English terms. Limit Japanese and English lengths to 85 and 180 characters. Prefer curated or checked links, positive reviews and compact sentences. Keep up to two distinct Japanese sentences for the selected sense. These filters are automatic. Human review of every pair is outstanding.

Example references contain Japanese ID, English ID, indexed surface and link source. The sentence table stores each selected text once with ID, contributor and license. Sentence URLs use `https://tatoeba.org/en/sentences/show/{id}`. Reviewed Tatoeba transcription markup is rendered as ruby only when removing the annotations reproduces the source sentence exactly. Each language's CC0 designation is checked separately.

## Learner state and rollback

Vocabulary grades use a separate local storage record. Ordinary practice prioritizes the oldest due item, breaking ties by rank, then introduces the lowest available new rank. Correct intervals use the kanji scheduler function. Misses count ten distinct other graded words before returning automatically. Retry incorrect explicitly revisits a miss sooner. Memorization is available immediately, as in kanji grading. A correct answer while explicitly reviewing a memorized word keeps it learned.

Legacy known IDs are recognized by spelling, reading and available entry ID. Ambiguous forms without a legacy entry ID keep their original known status in the legacy vocabulary pool. Version 2 backups contain the legacy known-ID list and ranked progress. Imports validate the complete payload before a single storage write. Existing legacy local storage keys are retained. Browser Web Locks serialize concurrent edits where supported.

Before merging, switch back to the base branch to remove the feature. After merging, revert the feature commit to roll back the interface. Keep vocabulary backup files for restoring ranked decisions when using the feature again.
