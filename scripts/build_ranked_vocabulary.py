"""Build the ranked course offline: python scripts/build_ranked_vocabulary.py EXPORT_DIR."""
import bz2
from collections import Counter, defaultdict
import csv
import gzip
import hashlib
import io
from itertools import islice
import json
from pathlib import Path
import re
import sys
import tarfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
DICT = ROOT / "dictionary/3.6.2+20261123231529"
OUT = ROOT / "ranked"
OUT.mkdir(exist_ok=True)
# High-frequency grammatical homographs need an explicit entry choice.
PIN = dict(zip("の だ に て は を が た する と で ない も か です いる てる ん ある".split(),
               "1469800 2089020 2028990 2654270 2028920 2029010 2028930 2654250 1157170 1008490 2028980 2257550 2028940 2028970 1628500 1577980 2831062 2441300 1296400".split()))
TOKEN = re.compile(r"([^({\[~|]+)(?:\(([^)]+)\))?(?:\[(\d+)\])?(?:\{([^}]+)\})?(~)?(?:\|\d+)?")
PIN["ます"] = "2210290"
PIN.update({"人":"1580640", "時":"1315840", "とき":"1315840", "方":"1516930",
            "ほう":"1516930", "もの":"1502390", "せる":"2568020", "とこ":"1343100"})
SENSITIVE = re.compile(r"\b(fuck\w*|shit\w*|sex\w*|rape\w*|suicid\w*|murder\w*|kill\w*|asshole|porn\w*|naked|breasts?|bitch|terroris\w*)\b", re.I)
SKIP = {"vulg", "derog", "offens", "obs", "arch"}
unknown = Counter()


def rows(name):
    path = SOURCE / name
    if name.endswith(".tar.bz2"):
        with tarfile.open(path) as tar:
            with io.TextIOWrapper(tar.extractfile(tar.getmembers()[0]), encoding="utf8") as stream:
                for line in stream:
                    yield line.rstrip("\r\n").split("\t")
    else:
        opener = bz2.open if name.endswith(".bz2") else open
        with opener(path, "rt", encoding="utf8") as stream:
            for line in stream:
                yield line.rstrip("\r\n").split("\t")


def categories(tags, misc):
    result = set()
    for t in tags:
        if t == "n" or t.startswith("n-") or t == "pn":
            result.add("Nouns")
        elif re.fullmatch(r"v(?:[125][\w-]*|[krnsz]|s-[ics]|uru|n)", t):
            result.add("Verbs")
            if t == "vs":
                result.add("Nouns")
        elif t.startswith("adj-"):
            result.add("Adjectives")
        elif t.startswith("adv"):
            result.add("Adverbs")
        elif t == "prt":
            result.add("Particles")
        elif t == "conj":
            result.add("Conjunctions")
        elif t in {"aux", "aux-v", "aux-adj", "cop", "cop-da", "int", "exp", "pref", "suf", "ctr", "num", "unc"}:
            result.add("Other / mixed")
        elif t not in {"vt", "vi"}:
            unknown[t] += 1
    if "on-mim" in misc:
        result.add("Onomatopoeia / mimetic words")
    return sorted(result)


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")


with (ROOT / "frequency/ja-frequency-2026.tsv").open(encoding="utf8") as f:
    ranked = list(islice(csv.DictReader(f, delimiter="\t"), 10000))
assert [int(r["rank"]) for r in ranked] == list(range(1, 10001))
lemmas = {r["lemma"] for r in ranked}
options = defaultdict(list)
heads = defaultdict(set)
entries = {}
for path in DICT.glob("e*.bin"):
    for e in json.load(gzip.open(path)):
        forms = [k["text"] for k in e["kanji"]]
        for form in forms or [k["text"] for k in e["kana"]]:
            heads[form].add(e["id"])
        for kana in e["kana"]:
            reading = kana["text"]
            allowed = [k for k in e["kanji"] if "*" in kana["appliesToKanji"] or k["text"] in kana["appliesToKanji"]]
            for form in [kana, *allowed]:
                lemma = form["text"]
                if lemma not in lemmas:
                    continue
                senses = [(n, s) for n, s in enumerate(e["sense"], 1)
                          if ("*" in s["appliesToKanji"] or lemma in s["appliesToKanji"])
                          and ("*" in s["appliesToKana"] or reading in s["appliesToKana"])
                          and not SKIP.intersection(s["misc"]) and s["gloss"]]
                if not senses:
                    continue
                n, s = senses[0]
                score = (PIN.get(lemma) == e["id"], form["common"], kana["common"],
                         lemma != reading or not forms or "uk" in s["misc"],
                         form == (allowed or [kana])[0], kana == e["kana"][0])
                options[lemma].append((score, e["id"], reading, senses))
                entries[e["id"]] = e

indices = list(rows("jpn_indices.tar.bz2"))
needed = {r[0] for r in indices} | {r[1] for r in indices}
bad, good = set(), set()
for _, sid, rating, *_ in rows("users_sentences.csv"):
    if sid in needed:
        if rating == "-1":
            bad.add(sid)
        if rating == "1":
            good.add(sid)
for sid, label in rows("tags.tar.bz2"):
    if re.search(r"vulgar|offensive|profan|obscene|sexual|adult content|needs verification|check translation|possibly wrong|sensitive|slur|machine.translat|@check", label, re.I):
        bad.add(sid)
texts = {}
for lang in ["eng", "jpn"]:
    cc0 = {r[0] for r in rows(f"{lang}_sentences_CC0.tsv.bz2") if r[0] in needed}
    for sid, _, sentence, author, *_ in rows(f"{lang}_sentences_detailed.tsv.bz2"):
        if sid in needed and sid not in bad and author not in {"", r"\N"} and not SENSITIVE.search(sentence):
            texts[sid] = [sid, sentence, author, "CC0" if sid in cc0 else "CC BY 2.0 FR"]
examples = defaultdict(list)
frequency = Counter()
for ja, en, tokens in indices:
    if ja not in texts or en not in texts or len(texts[ja][1]) > 85 or len(texts[en][1]) > 180:
        continue
    for token in tokens.split():
        parsed = TOKEN.fullmatch(token)
        if not parsed:
            continue
        head, reading, sense, surface, checked = parsed.groups()
        ids = heads.get(head, set())
        if reading and reading.startswith("#"):
            ids = ids & {reading[1:]}
        elif reading:
            ids = {i for i in ids if i in entries and any(k["text"] == reading for k in entries[i]["kana"])}
            # Reading may disambiguate entries outside the deck as well.
            if len(heads[head]) > 1 and any(i not in entries for i in heads[head]):
                continue
        if len(ids) != 1:
            continue
        ident = next(iter(ids))
        if ident not in entries or (surface or head) not in texts[ja][1]:
            continue
        if not sense and len(entries[ident]["sense"]) != 1:
            continue
        n = int(sense or 1)
        frequency[ident] += 1
        score = (not checked, ja not in good and en not in good, abs(len(texts[ja][1])-16), int(ja))
        examples[ident, n].append((score, ja, en, surface or head, reading or "", "index"))

# Cross-snapshot sense numbers alone do not establish identity. Require the
# same entry, gloss sequence and both current Tatoeba texts for the indexed pair.
translations = defaultdict(list)
for ja, en, _ in indices:
    if ja in texts and en in texts:
        translations[ja].append(en)
lang = "{http://www.w3.org/XML/1998/namespace}lang"
with gzip.open(SOURCE / "JMdict_e_examp.gz") as xml:
    context = ET.iterparse(xml, events=("start", "end"))
    _, root = next(context)
    for event, item in context:
        if event != "end" or item.tag != "entry":
            continue
        ident = item.findtext("ent_seq")
        if ident in entries:
            for n, sense in enumerate(item.findall("sense"), 1):
                if n > len(entries[ident]["sense"]):
                    continue
                glosses = [g.text for g in sense.findall("gloss") if g.get(lang, "eng") == "eng"]
                if glosses != [g["text"] for g in entries[ident]["sense"][n-1]["gloss"]]:
                    continue
                for ex in sense.findall("example"):
                    ja = ex.findtext("ex_srce")
                    lines = {line.get(lang): line.text for line in ex.findall("ex_sent")}
                    surface = ex.findtext("ex_text")
                    if ja not in texts or lines.get("jpn") != texts[ja][1] or len(lines["jpn"]) > 85:
                        continue
                    for en in translations[ja]:
                        if lines.get("eng") == texts[en][1] and len(lines["eng"]) <= 180 and surface and surface in lines["jpn"]:
                            score = (False, ja not in good and en not in good, abs(len(lines["jpn"])-16), int(ja))
                            examples[ident,n].append((score,ja,en,surface,"","JMdict"))
        root.clear()

cards, unmatched, missing, selected = [], [], [], {}
ambiguous = []
for row in ranked:
    lemma, rank = row["lemma"], int(row["rank"])
    choices = options.get(lemma)
    if not choices:
        unmatched.append([rank, lemma])
        continue
    # Shiberu assigns the same per-million score to paired kana/kanji spellings.
    neighbors = [r["lemma"] for r in ranked[max(0,rank-3):rank+2]
                 if r["lemma"] != lemma and r["per_million"] == row["per_million"]]
    compatible = {(c[1],c[2]) for neighbor in neighbors for c in options.get(neighbor, [])}
    choices.sort(key=lambda c: (c[0][0], (c[1],c[2]) in compatible, c[0][1:],
                                frequency[c[1]], -int(c[1])), reverse=True)
    score, ident, reading, senses = choices[0]
    if len({c[1] for c in choices}) > 1 and not score[0]:
        ambiguous.append(rank)
    def aligned(number):
        return (x for x in examples[ident, number] if not x[4] or x[4].startswith("#") or x[4] == reading)
    n, first = next(((n, s) for n, s in senses if next(aligned(n), None)), senses[0])
    tags = sorted({t for _, s in senses for t in s["partOfSpeech"]})
    misc = sorted({t for _, s in senses for t in s["misc"]})
    refs = []
    for _, ja, en, surface, _reading, source in sorted(aligned(n)):
        if any(ref[0] == ja for ref in refs):
            continue
        selected[ja], selected[en] = texts[ja], texts[en]
        refs.append([ja, en, surface, source])
        if len(refs) == 2:
            break
    if not refs:
        missing.append([rank, lemma])
    cards.append(dict(rank=rank, lemma=lemma, reading=reading, per_million=float(row["per_million"]),
                      entry=ident, sense=n, gloss="; ".join(g["text"] for g in senses[0][1]["gloss"][:3]),
                      pos=tags, usage=misc, categories=categories(tags,misc), examples=refs))
    if n != senses[0][0]:
        cards[-1]["exampleGloss"] = "; ".join(g["text"] for g in first["gloss"][:3])
    if any(other_id != ident and other_reading == reading for _, other_id, other_reading, _ in choices):
        cards[-1]["ambiguousForm"] = True

for sid, _, script, author, transcription in rows("jpn_transcriptions.tsv.bz2"):
    if sid in selected and script == "Hrkt" and author not in {"", r"\N"}:
        plain = re.sub(r"\[([^]|]+)\|[^]]+\]", r"\1", transcription)
        if plain == selected[sid][1] and "[" in transcription:
            selected[sid] = selected[sid][:4] + [transcription, author]
dump(OUT / "cards.json", cards)
dump(OUT / "sentences.json", selected)
report = dict(mapped=len(cards), usablePOS=sum(bool(c["categories"]) for c in cards),
              categories=dict(Counter(t for c in cards for t in c["categories"])),
              covered=len(cards)-len(missing), uncovered=missing, unmatched=unmatched,
              ambiguousRanks=ambiguous, unmappedPOS=dict(unknown),
              sourceHashes={p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(SOURCE.iterdir())
                            if p.suffix in {".bz2", ".csv", ".gz"}})
(ROOT / "scripts/ranked-coverage.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf8")
print({k:v for k,v in report.items() if k not in {"uncovered","unmatched","ambiguousRanks","sourceHashes"}})
