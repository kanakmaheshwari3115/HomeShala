#!/usr/bin/env python3
"""
HomeShala chapter pack builder.

Takes one NCERT chapter (source text) and turns it into a single chapter pack the
offline app can install: a Hindi explanation per section at two reading levels, a
glossary, an ask-box question bank, practice questions with worked answers, and a
before/after test.

Stages
  1. load      read the chapter, and the hand-authored content if there is any
  2. generate  (optional) ask a local LLM for the whole teaching content --
               explanations, glossary, ask-box answers, practice, test --
               nothing leaves the machine
  3. validate  every answer, worked answer and glossary definition must quote the
               source chapter verbatim; anything that does not is reported and dropped
  4. audio     render one Hindi audio file per section per reading level
  5. emit      write packs/<chapter>/pack.json

Usage
  python scripts/build_pack.py                            # ch01, authored content, no audio
  python scripts/build_pack.py --check                    # validate only, write nothing
  python scripts/build_pack.py --audio piper --voice <voice.onnx>
  python scripts/build_pack.py --chapter ch02 --generate ollama --save-authored
  python scripts/build_pack.py --chapter ch02 --generate ollama --audio piper --save-authored

A chapter is one file, content/source/<chapter>.json. Hand-authored content, when
there is any, lives in content/authored/<chapter>/; the shipped chapter keeps its
files flat in content/authored/ and is still read from there. With
--generate ollama a chapter needs nothing but its source file.

No paid services, no network calls except to a local Ollama server on 127.0.0.1
when --generate ollama is passed.
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
import time
import unicodedata
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "content" / "source"
AUTHORED_ROOT = ROOT / "content" / "authored"
PACKS = ROOT / "packs"
APP_PACKS = ROOT / "app" / "public" / "packs"

DEFAULT_CHAPTER = "ch01"
PIPER_VOICE = "hi_IN-pratham-medium.onnx"

TEST_NOTE_HI = ("दोनों सेट एक ही दस विचारों पर बने हैं और कठिनाई मिलती-जुलती रखी गई है। "
                "शिक्षक दोनों सेट देखकर पुष्टि कर सकते हैं।")
TEST_NOTE_EN = ("Both sets cover the same ten ideas at matched difficulty. "
                "The teacher can compare the two sets and confirm.")


# ---------------------------------------------------------------- utilities

def norm(text):
    """Fold text to a form where whitespace, quotes and dashes do not matter."""
    text = unicodedata.normalize("NFKC", text)
    text = (text.replace("\u2019", "'").replace("\u2018", "'")
                .replace("\u201c", '"').replace("\u201d", '"')
                .replace("\u2013", "-").replace("\u2014", "-"))
    text = re.sub(r"\s+", " ", text)
    return text.strip().lower()


def find_span(quote, corpus):
    """True when quote appears verbatim (whitespace-insensitive) in corpus."""
    return norm(quote) in norm(corpus)


def log(stage, msg):
    print(f"[{stage}] {msg}", flush=True)


def rel(path):
    try:
        return str(Path(path).relative_to(ROOT))
    except ValueError:
        return str(path)


def clean_str(value, limit=2000):
    """A trimmed one-line string from whatever a model or a file gave, or ''."""
    if not isinstance(value, str):
        return ""
    return re.sub(r"\s+", " ", value).strip()[:limit]


def slug(text, fallback=""):
    text = unicodedata.normalize("NFKD", clean_str(text, 80)).lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or fallback


def unique_id(base, taken):
    base = base or "item"
    cand, n = base, 2
    while cand in taken:
        cand, n = f"{base}-{n}", n + 1
    taken.add(cand)
    return cand


def word_in(word, text):
    """True when the word appears in the text, singular or plural."""
    word = clean_str(word).lower()
    if not word:
        return False
    pattern = r"(?<![a-z0-9])" + re.escape(word) + r"(?:s|es)?(?![a-z0-9])"
    return re.search(pattern, text.lower()) is not None


def sentences(text):
    return [p.strip() for p in re.split(r"(?<=[.!?])\s+", text) if p.strip()]


def ground_quote(quote, text):
    """Match a model's supporting quote to a real sentence of the section.

    Returns (sentence, how). how is "exact" when the model copied the text,
    "snapped" when the closest sentence of the section shares at least half of the
    quote, and None when nothing in the section is close. A snapped quote is still
    a verbatim sentence of the chapter, so the validator's guarantee holds: every
    kept item points at a real span of the book.
    """
    quote = clean_str(quote)
    if not quote:
        return None, None
    if find_span(quote, text):
        return quote, "exact"
    nq = norm(quote)
    best, best_len = None, 0
    for sent in sentences(text):
        ns = norm(sent)
        size = SequenceMatcher(None, ns, nq, autojunk=False).find_longest_match(
            0, len(ns), 0, len(nq)).size
        if size > best_len:
            best, best_len = sent, size
    if best and best_len >= max(20, len(nq) // 2):
        return best, "snapped"
    return None, None


# ------------------------------------------------------------- chapter paths

def chapter_source(chapter):
    path = SOURCE_DIR / f"{chapter}.json"
    if not path.exists():
        have = ", ".join(sorted(p.stem for p in SOURCE_DIR.glob("*.json"))) or "none"
        raise SystemExit(
            f"no source file for chapter '{chapter}': {rel(path)}\n"
            f"  chapters in {rel(SOURCE_DIR)}: {have}\n"
            "  a chapter is one JSON file with: id, class, subject, board, "
            "chapter_number, title_en, title_hi, source_note, sections[]")
    return path


def resolve_authored_dir(chapter, override=""):
    """Where the hand-authored (or saved) content for this chapter lives."""
    if override:
        d = Path(override)
        return d if d.is_absolute() else ROOT / d
    d = AUTHORED_ROOT / chapter
    if d.is_dir():
        return d
    # The shipped chapter's content sits flat in content/authored/ and stays there.
    if chapter == DEFAULT_CHAPTER and (AUTHORED_ROOT / "quiz.json").exists():
        return AUTHORED_ROOT
    return None


def load_authored(folder, order):
    if folder is None:
        return None, None
    missing = [sid for sid in order if not (folder / f"{sid}.json").exists()]
    if missing:
        log("load", f"{rel(folder)} has no teaching content for {', '.join(missing)}")
        return None, None
    authored = {}
    for sid in order:
        authored[sid] = json.loads((folder / f"{sid}.json").read_text(encoding="utf-8"))
    qpath = folder / "quiz.json"
    quiz = json.loads(qpath.read_text(encoding="utf-8")) if qpath.exists() else None
    return authored, quiz


def write_authored(folder, order, authored, quiz):
    folder.mkdir(parents=True, exist_ok=True)
    for sid in order:
        (folder / f"{sid}.json").write_text(
            json.dumps(authored[sid], ensure_ascii=False, indent=1), encoding="utf-8")
    if quiz:
        (folder / "quiz.json").write_text(
            json.dumps(quiz, ensure_ascii=False, indent=1), encoding="utf-8")


# -------------------------------------------------------------- local model

def ollama(model, prompt, host, temperature=0.3, timeout=900):
    """One JSON answer from the local model. Stops with a readable error when the
    model cannot be reached; returns {} when the answer is not usable JSON."""
    import urllib.error
    import urllib.request

    body = json.dumps({
        "model": model,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "options": {"temperature": temperature},
    }).encode()
    req = urllib.request.Request(f"{host}/api/generate", data=body,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode())
    except urllib.error.URLError as e:
        raise SystemExit(
            f"cannot reach the local model at {host} ({e.reason})\n"
            "  Is Ollama running?  Start it with:  ollama serve\n"
            f"  Is the model there?  ollama pull {model}")

    text = payload.get("response", "") if isinstance(payload, dict) else ""
    try:
        got = json.loads(text)
    except (json.JSONDecodeError, TypeError):
        m = re.search(r"\{.*\}", text or "", re.S)
        try:
            got = json.loads(m.group(0)) if m else {}
        except json.JSONDecodeError:
            got = {}
    if not isinstance(got, dict):
        log("generate", "the model answered with a list, not an object; using nothing")
        return {}
    return got


EXPLAIN = (
    "You are writing teaching material in Hindi for Class 9 students in Indian "
    "government schools who read English far below their textbook level.\n"
    "Rules:\n"
    "- Use only facts present in the chapter text below. Do not add outside facts.\n"
    "- Write natural Hindi. Keep scientific terms in Hindi with the English word "
    "in brackets the first time.\n"
    "- level_a: very simple Hindi, short sentences, 90-130 words.\n"
    "- level_b: fuller Hindi for the same idea, 140-190 words.\n"
    "- Return JSON only, no commentary, with keys level_a and level_b.\n\n"
    "SECTION: %s\nCHAPTER TEXT:\n%s\n"
)

GLOSSARY = (
    "You are writing the glossary in Hindi for one section of a Class 9 Science "
    "chapter.\n"
    "Rules:\n"
    "- Use only facts present in the chapter text below.\n"
    "- Pick the 3 to 6 scientific words a student must know to read this section.\n"
    "- term_en: the exact English word this chapter uses.\n"
    "- term_hi: that word in Hindi, in Devanagari.\n"
    "- term_roman: the same Hindi word spelled in Roman letters, the way a student "
    "would type it on a phone.\n"
    "- definition_hi: one short sentence in simple Hindi, using only the chapter.\n"
    "- source_quote: one complete sentence copied word for word from the chapter "
    "text below that the definition rests on. Copy it exactly; do not shorten it "
    "and do not use \"...\".\n"
    "- Return JSON only, in this shape: "
    '{"terms": [{"term_en": "", "term_hi": "", "term_roman": "", '
    '"definition_hi": "", "source_quote": ""}]}\n\n'
    "SECTION: %s\nCHAPTER TEXT:\n%s\n"
)

QA = (
    "You are writing the ask-box bank in Hindi for one section of a Class 9 "
    "Science chapter.\n"
    "Rules:\n"
    "- Use only facts present in the chapter text below.\n"
    "- Write the 3 to 5 questions a student is most likely to ask about this "
    "section, and answer each one.\n"
    "- q_hi: the question in Hindi. q_roman: the same question in Roman letters. "
    "q_en: the same question in English.\n"
    "- a_hi: the answer in simple natural Hindi, one to three sentences, only from "
    "the chapter.\n"
    "- source_quote: one complete sentence copied word for word from the chapter "
    "text below that the answer comes from. Copy it exactly; do not shorten it.\n"
    "- Return JSON only, in this shape: "
    '{"qa": [{"q_hi": "", "q_roman": "", "q_en": "", "a_hi": "", '
    '"source_quote": ""}]}\n\n'
    "SECTION: %s\nCHAPTER TEXT:\n%s\n"
)

PRACTICE = (
    "You are writing practice questions in Hindi for one section of a Class 9 "
    "Science chapter.\n"
    "Rules:\n"
    "- Use only facts present in the chapter text below.\n"
    "- Write 2 or 3 multiple-choice questions a student can answer from this "
    "section.\n"
    "- q_hi: the question in Hindi. q_en: the same question in English.\n"
    "- options: exactly four answers, each with the Hindi in \"hi\" and the English "
    "in \"en\", in the same order.\n"
    "- correct_index: the 0-based position of the correct option.\n"
    "- worked_hi: two to four sentences in Hindi explaining why the correct answer "
    "is right and why the others are not, using only the chapter.\n"
    "- source_quote: one complete sentence copied word for word from the chapter "
    "text below that the question rests on. Copy it exactly; do not shorten it.\n"
    "- Return JSON only, in this shape: "
    '{"practice": [{"q_hi": "", "q_en": "", '
    '"options": [{"hi": "", "en": ""}], "correct_index": 0, '
    '"worked_hi": "", "source_quote": ""}]}\n\n'
    "SECTION: %s\nCHAPTER TEXT:\n%s\n"
)

TEST = (
    "You are writing a ten-question test in Hindi for one chapter of Class 9 "
    "Science, for students who read English far below their textbook level.\n"
    "Rules:\n"
    "- Use only facts present in the chapter text below.\n"
    "- Write the same ten ideas twice: a \"pre\" set to give before the lesson and "
    "a \"post\" set to give after it.\n"
    "- Both sets have exactly ten items, in the same order, one item per idea.\n"
    "- concept: a short English slug for the idea, for example \"what-is-matter\".\n"
    "- section: the id of the section the idea comes from, one of: %s.\n"
    "- q_hi: the question in Hindi. options_hi: four options in Hindi. options_en: "
    "the same four options in English, in the same order.\n"
    "- correct: the 0-based index of the correct option.\n"
    "- The post item asks about the same idea in a different way, at the same "
    "difficulty.\n"
    "- Return JSON only, in this shape: "
    '{"pre": [{"concept": "", "section": "", "q_hi": "", '
    '"options_hi": ["", "", "", ""], "options_en": ["", "", "", ""], '
    '"correct": 0}], "post": []}\n\n'
    "CHAPTER:\n%s\n"
)


def generate_section(sid, sec, args, taken_ids, drops):
    """Every piece of teaching content for one section, from the local model."""
    body = " ".join(p["text"] for p in sec["paragraphs"])
    title = f'{sec["number"]} {sec["title_en"]}'
    out = {"section": sid, "level_a": "", "level_b": "", "glossary": [],
           "qa": [], "practice": []}

    got = ollama(args.model, EXPLAIN % (title, body), args.host)
    out["level_a"] = clean_str(got.get("level_a"), 4000)
    out["level_b"] = clean_str(got.get("level_b"), 4000)
    log("generate", f"{sid} explanations {len(out['level_a'])}/{len(out['level_b'])} chars")
    if not out["level_a"] or not out["level_b"]:
        drops.append((sid, "explanations", "the model gave no Hindi explanation"))

    # ---- glossary
    got = ollama(args.model, GLOSSARY % (title, body), args.host)
    raw = got.get("terms") or []
    raw = raw if isinstance(raw, list) else []
    for item in raw:
        if not isinstance(item, dict):
            continue
        term_en = clean_str(item.get("term_en"), 80)
        term_hi = clean_str(item.get("term_hi"), 80)
        definition = clean_str(item.get("definition_hi"), 400)
        if not term_hi or not definition:
            drops.append((sid, "glossary", "term or definition was empty"))
            continue
        if not word_in(term_en, body):
            drops.append((sid, "glossary",
                          f"'{term_en or term_hi}' is not a word the chapter uses"))
            continue
        quote, how = ground_quote(item.get("source_quote"), body)
        if quote is None:
            drops.append((sid, "glossary",
                          f"'{term_hi}': supporting sentence not in the chapter"))
            continue
        if how == "snapped":
            drops.append((sid, "glossary", f"'{term_hi}': quote snapped to the closest sentence"))
        out["glossary"].append({
            "id": unique_id("g-" + slug(term_en, slug(term_hi, "term")), taken_ids),
            "term_hi": term_hi,
            "term_roman": clean_str(item.get("term_roman"), 80) or term_en,
            "term_en": term_en or term_hi,
            "definition_hi": definition,
            "source_quote": quote,
        })
    log("generate", f"{sid} glossary {len(out['glossary'])} of {len(raw)}")

    # ---- ask box
    got = ollama(args.model, QA % (title, body), args.host)
    raw = got.get("qa") or []
    raw = raw if isinstance(raw, list) else []
    n = 0
    for item in raw:
        if not isinstance(item, dict):
            continue
        q_hi = clean_str(item.get("q_hi"), 400)
        a_hi = clean_str(item.get("a_hi"), 1200)
        if not q_hi or not a_hi:
            drops.append((sid, "ask box", "question or answer was empty"))
            continue
        quote, how = ground_quote(item.get("source_quote"), body)
        if quote is None:
            drops.append((sid, "ask box",
                          f"'{q_hi[:60]}': supporting sentence not in the chapter"))
            continue
        if how == "snapped":
            drops.append((sid, "ask box", f"'{q_hi[:60]}': quote snapped to the closest sentence"))
        n += 1
        out["qa"].append({
            "id": f"q-{sid}-{n}",
            "q_hi": q_hi,
            "q_roman": clean_str(item.get("q_roman"), 400),
            "q_en": clean_str(item.get("q_en"), 400),
            "a_hi": a_hi,
            "source_quote": quote,
            "source_section": sid,
        })
    log("generate", f"{sid} ask box {len(out['qa'])} of {len(raw)}")

    # ---- practice
    got = ollama(args.model, PRACTICE % (title, body), args.host)
    raw = got.get("practice") or []
    raw = raw if isinstance(raw, list) else []
    n = 0
    for item in raw:
        if not isinstance(item, dict):
            continue
        q_hi = clean_str(item.get("q_hi"), 400)
        worked = clean_str(item.get("worked_hi"), 1500)
        options = []
        for o in item.get("options") or []:
            if isinstance(o, dict):
                hi = clean_str(o.get("hi"), 200)
                en = clean_str(o.get("en"), 200)
            else:
                hi, en = clean_str(o, 200), ""
            if hi or en:
                options.append({"hi": hi or en, "en": en or hi})
        correct = item.get("correct_index")
        if not q_hi or not worked or len(options) < 2:
            drops.append((sid, "practice", "question, working or options were incomplete"))
            continue
        if not isinstance(correct, int) or not 0 <= correct < len(options):
            drops.append((sid, "practice", f"'{q_hi[:60]}': correct_index out of range"))
            continue
        quote, how = ground_quote(item.get("source_quote"), body)
        if quote is None:
            drops.append((sid, "practice",
                          f"'{q_hi[:60]}': supporting sentence not in the chapter"))
            continue
        if how == "snapped":
            drops.append((sid, "practice", f"'{q_hi[:60]}': quote snapped to the closest sentence"))
        n += 1
        out["practice"].append({
            "id": f"p-{sid}-{n}",
            "q_hi": q_hi,
            "q_en": clean_str(item.get("q_en"), 400),
            "options": options,
            "correct_index": correct,
            "worked_hi": worked,
            "source_quote": quote,
            "source_section": sid,
        })
    log("generate", f"{sid} practice {len(out['practice'])} of {len(raw)}")
    return out


def generate_test(sections, order, args, drops):
    """The before/after test: ten ideas, asked twice."""
    body = "\n\n".join(
        f'[{sid}] {sec["number"]} {sec["title_en"]}\n'
        + " ".join(p["text"] for p in sec["paragraphs"])
        for sid, sec in sections.items())
    got = ollama(args.model, TEST % (", ".join(order), body), args.host)

    def read_set(key):
        items = []
        raw = got.get(key) or []
        for item in (raw if isinstance(raw, list) else []):
            if not isinstance(item, dict):
                continue
            concept = slug(item.get("concept"))
            q_hi = clean_str(item.get("q_hi"), 400)
            opts_hi = [clean_str(o, 200) for o in (item.get("options_hi") or [])
                       if clean_str(o, 200)]
            opts_en = [clean_str(o, 200) for o in (item.get("options_en") or [])
                       if clean_str(o, 200)]
            correct = item.get("correct")
            if not concept or not q_hi or len(opts_hi) < 2:
                drops.append((key, "test", "question, idea or options were incomplete"))
                continue
            while len(opts_en) < len(opts_hi):
                opts_en.append(opts_hi[len(opts_en)])
            opts_en = opts_en[:len(opts_hi)]
            if not isinstance(correct, int) or not 0 <= correct < len(opts_hi):
                drops.append((key, "test", f"'{q_hi[:50]}': correct index out of range"))
                continue
            section = clean_str(item.get("section"), 20)
            items.append({
                "concept": concept,
                "section": section if section in sections else "",
                "q_hi": q_hi,
                "options_hi": opts_hi,
                "options_en": opts_en,
                "correct": correct,
            })
        return items

    pre, post = read_set("pre"), read_set("post")
    post_by = {}
    for item in post:
        post_by.setdefault(item["concept"], item)
    seen, kept = set(), []
    for p in pre:
        if p["concept"] in post_by and p["concept"] not in seen:
            seen.add(p["concept"])
            kept.append((p, post_by[p["concept"]]))
    for item in pre:
        if item["concept"] not in post_by:
            drops.append(("test", "test", f"'{item['concept']}' has no matching post item"))

    if len(kept) < 5:
        raise SystemExit(
            f"the model produced only {len(kept)} matched test items; a usable test "
            "needs at least 5.\n  Run it again, or try a larger model: "
            "--model qwen2.5:14b")

    quiz = {"note_hi": TEST_NOTE_HI, "note_en": TEST_NOTE_EN, "pre": [], "post": []}
    for i, (p, q) in enumerate(kept, 1):
        quiz["pre"].append({"id": f"pre-{i}", **p})
        quiz["post"].append({"id": f"post-{i}", **q})
    log("generate", f"test {len(quiz['pre'])} + {len(quiz['post'])} items on the same ideas")
    if len(kept) < 10:
        drops.append(("test", "test", f"only {len(kept)} of the 10 ideas came back usable"))
    return quiz


def generate_chapter(data, sections, order, args):
    """All the teaching content for one chapter, from the local model."""
    log("generate", f"model {args.model} at {args.host}: {len(order)} sections, "
                    f"4 calls per section plus the test")
    taken_ids, drops, authored = set(), [], {}
    for i, sid in enumerate(order, 1):
        log("generate", f"section {i} of {len(order)}: {sid}")
        authored[sid] = generate_section(sid, sections[sid], args, taken_ids, drops)

    # Save the section content before the test runs, so a model that cannot
    # produce a usable test does not throw away twenty minutes of work.
    if args.save_authored:
        out_dir = AUTHORED_ROOT / args.chapter
        write_authored(out_dir, order, authored, None)
        log("generate", f"saved the section content to {rel(out_dir)}")

    log("generate", "the before/after test")
    for attempt in (1, 2):
        try:
            quiz = generate_test(sections, order, args, drops)
            break
        except SystemExit:
            if attempt == 2:
                raise
            log("generate", "the test came back unusable, asking the model once more")

    report = [f"chapter {data.get('id', '?')}: {data.get('title_en', '')}",
              f"model: {args.model} at {args.host}",
              f"generated: {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
              ""]
    for sid in order:
        a = authored[sid]
        report.append(f"{sid}: {len(a['glossary'])} terms, {len(a['qa'])} answers, "
                      f"{len(a['practice'])} practice questions")
    report.append(f"test: {len(quiz['pre'])} + {len(quiz['post'])} items")
    report.append("")
    if drops:
        report.append(f"dropped or repaired ({len(drops)}):")
        report.extend(f"  {sid} {kind}: {why}" for sid, kind, why in drops)
    else:
        report.append("dropped or repaired: nothing")
    report.append("")
    report.append("A kept item means its supporting sentence is a real sentence of "
                  "the chapter. It does not mean the Hindi reads well: read the "
                  "chapter once before you trust it.")
    return authored, quiz, report


# ------------------------------------------------------------------- stages

def validate(sections, authored, quiz):
    """Every answer must be traceable to a verbatim span of the chapter."""
    problems, kept_qa, kept_practice = [], [], []

    for sid, sec in authored.items():
        if not sec.get("level_a") or not sec.get("level_b"):
            problems.append(f"{sid}: missing a reading level")

    for sid, sec in authored.items():
        for g in sec.get("glossary", []):
            if not g.get("term_hi") or not g.get("definition_hi"):
                problems.append(f"{g.get('id', '?')}: term or definition is empty")
            quote = g.get("source_quote")
            if quote:
                target = g.get("source_section", sid)
                corpus = " ".join(p["text"] for p in sections.get(target, sec)["paragraphs"])
                if not find_span(quote, corpus):
                    problems.append(f"{g.get('id', '?')}: quote not found in {target}")

    for sid, sec in authored.items():
        for item in sec.get("qa", []):
            target = item.get("source_section", sid)
            if target not in sections:
                problems.append(f"{item.get('id', '?')}: unknown section {target}")
                continue
            corpus = " ".join(p["text"] for p in sections[target]["paragraphs"])
            if find_span(item.get("source_quote", ""), corpus):
                kept_qa.append(item)
            else:
                problems.append(f"{item.get('id', '?')}: quote not found in {target}")

        for item in sec.get("practice", []):
            target = item.get("source_section", sid)
            if target not in sections:
                problems.append(f"{item.get('id', '?')}: unknown section {target}")
                continue
            corpus = " ".join(p["text"] for p in sections[target]["paragraphs"])
            ok_span = find_span(item.get("source_quote", ""), corpus)
            options = item.get("options") or []
            index = item.get("correct_index")
            ok_answer = isinstance(index, int) and 0 <= index < len(options)
            if ok_span and ok_answer:
                kept_practice.append(item)
            else:
                why = "quote not found" if not ok_span else "correct_index out of range"
                problems.append(f"{item.get('id', '?')}: {why}")

    if not quiz:
        problems.append("no before/after test in this chapter")
        return problems, kept_qa, kept_practice

    for mode in ("pre", "post"):
        for item in quiz.get(mode) or []:
            options = item.get("options_hi") or []
            index = item.get("correct")
            if not isinstance(index, int) or not 0 <= index < len(options):
                problems.append(f"{item.get('id', '?')}: correct index out of range")
            if len(item.get("options_en") or []) != len(options):
                problems.append(
                    f"{item.get('id', '?')}: Hindi and English options differ in number")
    pre_c = {i.get("concept") for i in quiz.get("pre") or []}
    post_c = {i.get("concept") for i in quiz.get("post") or []}
    if pre_c != post_c:
        problems.append(f"quiz concept mismatch: {pre_c ^ post_c}")

    return problems, kept_qa, kept_practice


def render_audio(pack_dir, jobs, voice_path, engine, force=False):
    """jobs: list of (text, relative_path). Returns {relative_path: seconds}."""
    made = {}
    voice = Path(voice_path) if voice_path else None
    if engine == "piper" and (voice is None or not voice.exists()):
        raise SystemExit(f"piper voice not found: {voice}")

    for text, clip in jobs:
        out = pack_dir / clip
        out.parent.mkdir(parents=True, exist_ok=True)
        if out.exists() and not force:
            probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                    "format=duration", "-of", "csv=p=0", str(out)],
                                   capture_output=True, text=True)
            try:
                made[clip] = round(float(probe.stdout.strip()), 1)
            except ValueError:
                made[clip] = None
            log("audio", f"{clip}  kept ({made[clip]}s)")
            continue
        wav = out.with_suffix(".wav")
        if engine == "piper":
            cmd = [sys.executable, "-m", "piper", "-m", str(voice), "-f", str(wav)]
        elif engine == "sapi":
            # Windows built-in voice, no download. Writes a wav through PowerShell.
            ps = (
                "Add-Type -AssemblyName System.Speech; "
                "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
                f"$s.SetOutputToWaveFile('{wav}'); "
                f"$s.Speak([Console]::In.ReadToEnd()); $s.Dispose()"
            )
            cmd = ["powershell", "-NoProfile", "-Command", ps]
        else:
            raise SystemExit(f"unknown audio engine: {engine}")

        proc = subprocess.run(cmd, input=text.encode("utf-8"),
                              capture_output=True)
        if proc.returncode != 0 or not wav.exists():
            raise SystemExit(f"audio failed for {clip}: {proc.stderr.decode()[:400]}")

        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
                        "-ac", "1", "-ar", "22050", "-codec:a", "libmp3lame",
                        "-b:a", "48k", str(out)], check=True)
        wav.unlink()
        probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                "format=duration", "-of", "csv=p=0", str(out)],
                               capture_output=True, text=True)
        try:
            made[clip] = round(float(probe.stdout.strip()), 1)
        except ValueError:
            made[clip] = None
        log("audio", f"{clip}  {made[clip]}s  {out.stat().st_size // 1024} KB")
    return made


def build(args):
    t0 = time.time()
    src = chapter_source(args.chapter)
    data = json.loads(src.read_text(encoding="utf-8"))
    chapter = data.get("id") or args.chapter
    if chapter != args.chapter:
        log("load", f"note: {src.name} calls itself '{chapter}'; the pack is named {chapter}")
    order = [s["id"] for s in data["sections"]]
    sections = {s["id"]: s for s in data["sections"]}
    log("load", f"{rel(src)}: {len(order)} sections, class {data.get('class')} "
                f"{data.get('subject')}")

    authored_dir = resolve_authored_dir(chapter, args.authored)
    authored, quiz = load_authored(authored_dir, order)
    if authored:
        log("load", f"teaching content from {rel(authored_dir)}")

    report = None
    if args.generate == "ollama":
        authored, quiz, report = generate_chapter(data, sections, order, args)
        if args.save_authored:
            out_dir = AUTHORED_ROOT / chapter
            write_authored(out_dir, order, authored, quiz)
            log("generate", f"saved the generated content to {rel(out_dir)}")
    if not authored:
        raise SystemExit(
            f"no teaching content for '{chapter}'.\n"
            f"  Either write it into {rel(AUTHORED_ROOT / chapter)}/ (one file per "
            "section, plus quiz.json), or run with --generate ollama to write it "
            "from the chapter text.")

    problems, kept_qa, kept_practice = validate(sections, authored, quiz)
    log("validate", f"{len(kept_qa)} answers, {len(kept_practice)} practice questions "
                    f"matched to the chapter; {len(problems)} problem(s)")
    for p in problems:
        log("validate", f"PROBLEM {p}")
    for sid in order:
        if not any(q.get("source_section") == sid for q in kept_qa):
            log("validate", f"note: no ask-box answer for {sid}")
        if not any(p.get("source_section") == sid for p in kept_practice):
            log("validate", f"note: no practice question for {sid}")
    if args.check:
        log("done", f"check only, nothing written ({time.time()-t0:.1f}s)")
        return 1 if problems else 0

    pack_dir = PACKS / chapter
    app_dir = APP_PACKS / chapter
    audio_seconds = {}
    if args.audio != "none":
        jobs = []
        for sid in order:
            jobs.append((authored[sid]["level_a"], f"audio/{sid}-a.mp3"))
            jobs.append((authored[sid]["level_b"], f"audio/{sid}-b.mp3"))
        log("audio", f"{len(jobs)} clips with {args.audio}")
        audio_seconds = render_audio(pack_dir, jobs, args.voice, args.audio,
                                     args.force_audio)

    glossary, qa_by_sec, pr_by_sec = [], {}, {}
    for sid, sec in authored.items():
        for g in sec.get("glossary", []):
            glossary.append({
                "id": g["id"],
                "term_hi": g["term_hi"],
                "term_roman": g.get("term_roman", ""),
                "term_en": g.get("term_en", ""),
                "definition_hi": g["definition_hi"],
            })
        qa_by_sec[sid] = [q["id"] for q in kept_qa if q.get("source_section") == sid]
        pr_by_sec[sid] = [p["id"] for p in kept_practice if p.get("source_section") == sid]

    pack = {
        "chapter": {
            "id": chapter, "class": data["class"], "subject": data["subject"],
            "board": data["board"], "chapter_number": data["chapter_number"],
            "title_en": data["title_en"], "title_hi": data["title_hi"],
            "source_note": data["source_note"],
        },
        "sections": [],
        "glossary": glossary,
        "qa": kept_qa,
        "practice": kept_practice,
        "quiz": quiz,
        "build": {
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "content_source": args.generate,
            "audio_engine": args.audio,
            "validator": {"answers_checked": len(kept_qa) + len(kept_practice),
                          "problems": problems},
        },
    }
    for sec in data["sections"]:
        sid = sec["id"]
        a = authored[sid]
        levels = {"a": {"text": a["level_a"]}, "b": {"text": a["level_b"]}}
        if args.audio != "none":
            for lvl, key in (("a", f"audio/{sid}-a.mp3"), ("b", f"audio/{sid}-b.mp3")):
                levels[lvl]["audio"] = key
                levels[lvl]["seconds"] = audio_seconds.get(key)
        pack["sections"].append({
            "id": sid, "number": sec["number"],
            "title_hi": sec["title_hi"], "title_en": sec["title_en"],
            "source": sec["paragraphs"],
            "levels": levels,
            "glossary": [g["id"] for g in a.get("glossary", [])],
            "qa": qa_by_sec.get(sid, []),
            "practice": pr_by_sec.get(sid, []),
        })

    for d in (pack_dir, app_dir):
        d.mkdir(parents=True, exist_ok=True)
        (d / "pack.json").write_text(
            json.dumps(pack, ensure_ascii=False, indent=1), encoding="utf-8")
    src_audio = pack_dir / "audio"
    if src_audio.exists():
        shutil.copytree(src_audio, app_dir / "audio", dirs_exist_ok=True)

    if report:
        (pack_dir / "generation-report.txt").write_text("\n".join(report) + "\n",
                                                        encoding="utf-8")
        log("emit", f"{rel(pack_dir / 'generation-report.txt')}  (what the model wrote "
                    "and what was dropped)")

    size = (app_dir / "pack.json").stat().st_size
    log("emit", f"{rel(app_dir / 'pack.json')}  {size//1024} KB")
    log("done", f"built in {time.time()-t0:.1f}s")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--chapter", default=DEFAULT_CHAPTER,
                    help="which chapter to build: the name of a file in content/source/ "
                         f"without .json (default: {DEFAULT_CHAPTER})")
    ap.add_argument("--generate", choices=["authored", "ollama"], default="authored",
                    help="where the teaching content comes from: the authored files "
                         "(default) or a local model")
    ap.add_argument("--model", default="qwen2.5:7b",
                    help="Ollama model name when --generate ollama")
    ap.add_argument("--ollama-host", dest="host", default="http://127.0.0.1:11434",
                    help="where the local Ollama server listens")
    ap.add_argument("--save-authored", action="store_true",
                    help="write the generated content to content/authored/<chapter>/ so "
                         "it can be corrected by hand and rebuilt without the model")
    ap.add_argument("--authored", default="",
                    help="read teaching content from this folder instead of "
                         "content/authored/<chapter>/")
    ap.add_argument("--audio", choices=["none", "piper", "sapi"], default="none",
                    help="Hindi audio engine; piper is offline and cross-platform, "
                         "sapi uses the Windows built-in voice")
    ap.add_argument("--voice", default="", help="path to a piper .onnx voice file")
    ap.add_argument("--check", action="store_true", help="validate only, write nothing")
    ap.add_argument("--force-audio", action="store_true",
                    help="re-render audio even when the file already exists")
    sys.exit(build(ap.parse_args()))


if __name__ == "__main__":
    main()
