"""Build ranked Jōyō vocabulary from Shiberu counts and the pinned JMdict assets.

Usage: python scripts/build_kanji_vocabulary.py FREQUENCY_TSV JMDICTFURIGANA_JSON
"""
from collections import defaultdict
import csv
import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import sys

from build_dictionary import ROOT, VERSION

FREQUENCY_SHA256 = "e167c8559e8407d842e3b56cbf24d5749ed3498518e44dc0e44f00bd23cc558c"
FURIGANA_SHA256 = "57c2afa7d153d42df97811d4a44865d10fb9104f6a7bacbbe32a0bf0c38e5abc"
PER_KANJI_LIMIT = 15
COMPOUND_FREQUENCY_CUTOFF = 10_000
EXCLUDED_LABELS = {"archaic", "dated term", "historical term", "rare", "obsolete term"}


def aligned_parts(entry):
    parts = []
    for segment in entry["furigana"]:
        spelling = segment["ruby"]
        if "rt" in segment:
            if len(spelling) != 1 or not segment["rt"]:
                return None
            parts.append(segment["rt"])
        else:
            parts.extend(spelling)
    if "".join(segment["ruby"] for segment in entry["furigana"]) == entry["text"] and \
            "".join(parts) == entry["reading"]:
        return parts
    return None


def supports(form, spelling):
    return "*" in form.get("appliesToKanji", ["*"]) or spelling in form.get("appliesToKanji", [])


def sense_glosses(entry, spelling, reading):
    senses = []
    for sense in entry["sense"]:
        if not supports(sense, spelling):
            continue
        if "*" not in sense.get("appliesToKana", ["*"]) and reading not in sense["appliesToKana"]:
            continue
        labels = set(sense.get("misc", [])) | set(sense.get("field", []))
        if labels & EXCLUDED_LABELS or "n-pr" in sense.get("partOfSpeech", []):
            continue
        glosses = [gloss["text"] for gloss in sense["gloss"] if gloss["lang"] == "eng"]
        if glosses:
            senses.append(glosses[0])
    return senses


def build(frequency_file, furigana_file):
    for source, expected, label in (
        (frequency_file, FREQUENCY_SHA256, "Shiberu 2026 frequency list"),
        (furigana_file, FURIGANA_SHA256, "pinned JmdictFurigana release"),
    ):
        if hashlib.sha256(source.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Expected the {label}")

    joyo = set(json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {curriculumGrades} from './curriculum.js'; console.log(JSON.stringify([...curriculumGrades.keys()]));"],
        cwd=ROOT, encoding="utf8")))

    furigana = defaultdict(set)
    for item in json.loads(furigana_file.read_text(encoding="utf-8-sig")):
        parts = aligned_parts(item)
        if parts is not None:
            furigana[(item["text"], item["reading"])].add(tuple(parts))

    dictionary = defaultdict(list)
    for shard in sorted((ROOT / "dictionary" / VERSION).glob("e*.bin")):
        for entry in json.loads(gzip.decompress(shard.read_bytes())):
            for form in entry["kanji"]:
                if form["common"] and not form["tags"]:
                    dictionary[form["text"]].append(entry)

    ranked = defaultdict(list)
    with frequency_file.open(encoding="utf8", newline="") as stream:
        for row in csv.DictReader(stream, delimiter="\t"):
            spelling = row["lemma"]
            chars = [character for character in dict.fromkeys(spelling) if character in joyo]
            if not chars or len(spelling) < 2:
                continue
            options = []
            for entry in dictionary.get(spelling, []):
                kanji_forms = [form for form in entry["kanji"] if form["text"] == spelling and
                               form["common"] and not form["tags"]]
                if not kanji_forms:
                    continue
                for reading in entry["kana"]:
                    if not reading["common"] or reading["tags"] or not supports(reading, spelling):
                        continue
                    glosses = sense_glosses(entry, spelling, reading["text"])
                    if not glosses:
                        continue
                    parts_options = furigana.get((spelling, reading["text"]), set())
                    parts = list(next(iter(parts_options))) if len(parts_options) == 1 else None
                    priority = (0 if parts else 1, int(entry["id"]))
                    options.append((priority, entry, reading["text"], glosses[0], parts))
            if not options:
                continue
            _, entry, reading, meaning, parts = min(options, key=lambda option: option[0])
            for character in chars:
                ranked[character].append((int(row["rank"]), float(row["per_million"]), spelling, reading,
                                          meaning, entry["id"], parts))

    selected = {}
    selected_compounds = {}
    for character, items in ranked.items():
        unique = {}
        for item in sorted(items, key=lambda value: (value[0], value[1], value[2])):
            unique.setdefault(item[1], item)
        ordered = list(unique.values())
        study_items = [item for item in ordered if len(item[2]) <= 5]
        selected[character] = study_items[:PER_KANJI_LIMIT]
        within_cutoff = [item for item in ordered if item[0] <= COMPOUND_FREQUENCY_CUTOFF]
        selected_compounds[character] = within_cutoff if len(within_cutoff) > 10 else ordered[:10]

    words = []
    indices = {}
    by_kanji = {}
    for character in sorted(selected):
        by_kanji[character] = []
        for rank, per_million, spelling, reading, meaning, entry_id, parts in selected[character]:
            key = (spelling, reading, entry_id)
            if key not in indices:
                indices[key] = len(words)
                words.append([rank, per_million, spelling, reading, meaning, entry_id, parts])
            by_kanji[character].append(indices[key])

    compound_words = []
    compound_indices = {}
    compounds_by_kanji = {}
    for character in sorted(selected_compounds):
        compounds_by_kanji[character] = []
        for rank, per_million, spelling, reading, meaning, entry_id, parts in selected_compounds[character]:
            key = (spelling, reading, entry_id)
            if key not in compound_indices:
                compound_indices[key] = len(compound_words)
                compound_words.append([rank, per_million, spelling, reading, meaning, entry_id, parts])
            compounds_by_kanji[character].append(compound_indices[key])

    generated = [
        "// Ranked from Shiberu Japanese Word Frequency List 2026 and matched to JMdict.",
        "// Shiberu data: CC BY 4.0; JMdict and JmdictFurigana-derived fields: CC BY-SA 4.0.",
        "export const frequentVocabulary = " + json.dumps(words, ensure_ascii=False, separators=(",", ":")) + ";",
        "export const frequentVocabularyByKanji = " + json.dumps(by_kanji, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";",
        "export const kanjiCompoundVocabulary = " + json.dumps(compound_words, ensure_ascii=False, separators=(",", ":")) + ";",
        "export const kanjiCompoundsByKanji = " + json.dumps(compounds_by_kanji, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";",
        "",
    ]
    (ROOT / "kanji-vocabulary.js").write_text("\n".join(generated), encoding="utf8")
    print(f"Generated {len(words)} unique study entries and {len(compound_words)} compound entries for {len(by_kanji)} Jōyō kanji.")
    for character in ("食", "水", "人", "学"):
        print(character, [(item[0], item[2], item[3]) for item in selected.get(character, [])[:10]])


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
