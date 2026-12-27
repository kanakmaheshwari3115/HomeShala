# HomeShala

**The chapter in your language, from anywhere, with no internet.**

HomeShala is an offline study app for students who read in Hindi but study from an
English textbook. It takes a chapter of an NCERT book and turns it into a small
pack a phone can keep: the chapter explained in simple Hindi at two reading levels,
read aloud, with a glossary, doubts answered from the book, practice questions and a
short test before and after reading.

The pack is built once on a computer and installed over school wifi. After that the
phone needs no internet, no login and no server.

---

## Who it is for

Class 9 students in government schools that teach Science in English. They speak
Hindi at home, they read English well below the level of their textbook, and their
phones have little or no data.

Finding the chapter was never the problem. Reading it is. So the app takes the
language and the network out of the way: the content is prepared in Hindi ahead of
time and installed once, and after that the phone needs neither.

---

## What a student does

- Pick a name and set a six-digit PIN to keep track of progress. Several students can
  share one phone this way.
- Choose **आसान हिंदी** (simple Hindi) or **थोड़ी विस्तृत हिंदी** (fuller Hindi), press
  play, and read. Playback runs at 0.8×, 1× or 1.25×.
- Tap any word that has a glossary entry to see its meaning in place.
- Type a doubt in Hindi, Roman Hindi or English. The answer comes from a prepared
  bank, and the sentence of the chapter it rests on is shown beside it. If the
  question is not covered, the app says so and shows the closest paragraph from the
  book instead.
- Work through practice questions that come with the full working and the textbook
  line behind it.
- Take ten questions before reading and the same ten ideas after, with the time per
  question recorded.
- Read the original English paragraph under the Hindi, for a teacher or for
  comparison.
- Finish a section to see progress and whichever badge just unlocked: first section
  read, three doubts asked, all practice done, a better score in the after test.

The teacher view shows the class averages, the average time per question, the ideas
that were got wrong most often, and a JSON download.

---

## How it works

![HomeShala architecture](assets/architecture.png)

**Nothing is generated on the phone.** There is no model in the app, no API key, no
inference and no network call after install. The app is a React PWA that reads one
JSON pack, plays pre-rendered audio files, and stores everything in IndexedDB.

**Every answer, worked answer and glossary definition carries a `source_quote`.** The
pipeline checks that the quote appears in the chapter text word for word, after
normalising whitespace, quotes and dashes, and drops anything that cannot be traced
back to the book. The shipped pack passes with 31 checked items, 20 answers and 11
practice questions, and no problems.

**The doubt box retrieves rather than invents.** Questions are matched with BM25 over the
pack's question bank and paragraph index, and a match has to clear a coverage
threshold or the app says it does not know. That is why it works offline, and why it
will not answer something the chapter never covers.

**Audio is pre-rendered**, one Hindi clip per section per reading level by a local neural
voice. Nothing is synthesised at runtime.

**Offline install.** A service worker caches the app and the pack, so after one load over `https://` the app opens with the network off.

---

## Tech stack

| Layer | What it uses |
|---|---|
| Interface | React 18 and Vite 5, plain CSS, no UI or component library |
| Offline | A service worker with a precache manifest written at build time, and IndexedDB for profiles, progress and logs |
| Doubt matching | BM25, written for this project, tokenised so Devanagari vowel signs stay inside their words |
| Audio | Piper, an offline neural voice; every clip is rendered at build time, none at runtime |
| Chapter pipeline | Python 3, standard library only |
| Content generation | Ollama running qwen2.5:7b on the same machine, the only network call in the project |
| Type | Baloo 2 for headings and Noto Sans Devanagari for reading, both bundled with the app |
| Hosting | Any static host, GitHub Pages by default. No backend, no database, no API keys |

---

## The app

The built app sits in `docs/` as a complete static site with a relative base path, so
it can be served from any folder.

To publish it on GitHub Pages: **Settings → Pages → Source: Deploy from a branch**,
branch `main`, folder `/docs`. It then lives at
`https://kanakmaheshwari3115.github.io/HomeShala/`.

On a phone, open that address once and let it load, then use **Add to Home Screen**.
A service worker needs `https` or `localhost`, which is why that first load has to
happen over the network.

---

## Adding a chapter

A chapter is a single source file, `content/source/<chapter>.json`, holding the textbook paragraphs
in order. Running the pipeline produces `packs/<chapter>/`, holding the pack and its
audio, and the app reads whichever pack it is given.

```bash
# check only: writes nothing, prints what it verified
python scripts/build_pack.py --check

# one chapter: generate the teaching content, validate it, voice it, emit the pack
python scripts/build_pack.py --chapter ch02 --generate ollama --audio piper --save-authored
```

That second command is the whole job for a new chapter. It reads the source, writes
the explanations, glossary, question bank, practice questions and test, checks every
quote against the chapter text, renders the audio and writes `packs/<chapter>/pack.json`.

| Stage | What happens |
|---|---|
| load | reads the chapter and any authored content |
| generate | optional: a local Ollama model writes the teaching content, nothing leaves the machine |
| validate | every quote checked against the chapter, failures reported and dropped |
| audio | one Hindi clip per section per reading level, offline |
| emit | writes the pack and copies it into the app |

---

## Repository layout

```
content/source/<chapter>.json   the textbook chapter, paragraph by paragraph
content/authored/               Hindi explanations, glossary, questions, answers, test
scripts/build_pack.py           the pipeline: load, generate, validate, voice, emit
packs/<chapter>/                built packs, each with its audio
app/                            the React + Vite PWA
  src/views/                    one screen per file
  src/components/               the guide character, glossary popover, particle lab
  src/lib/bm25.js               offline question matching
  src/lib/db.js                 IndexedDB: profiles, progress, logs
  public/sw.js                  the service worker
  scripts/test-ask.mjs          regression test for the doubt box
docs/                           the built app, ready to publish
assets/                         diagrams used in this README
```

---

## Development

```bash
cd app
npm install      # first time only
npm run dev      # local dev server
npm run build    # writes docs/, which is what gets published
```

Node 18 or newer. The build takes about five seconds.

---

## Accessibility

- Semantic headings and landmarks, a skip link, and visible focus rings.
- `lang="hi"` on Hindi content and `lang="en"` on the English original, so a screen
  reader pronounces both correctly.
- Text size in three steps, remembered between visits.
- A dark theme, and a reduce-motion setting that stops every animation.
- Audio for every section, with a keyboard-operable player and playback speed.
- Tap targets of at least 46px, nothing that depends on hover, and answers announced
  through an aria-live region.

---

## Privacy

No account, no server, no analytics and no network call after install. Profiles,
PINs, progress and logs live in IndexedDB on that device. The only way anything leaves
is the teacher pressing download, which saves a JSON file. The PIN keeps students on a
shared phone apart from each other.

---

## Credits

**Contributors:** Kanak Maheshwari & Hardik Garg (Delhi Technological University, B.Tech. CSE - 4th year)

- Chapter text: NCERT Class IX Science, Chapter 1, "Matter in Our Surroundings", and
  Chapter 2, "Is Matter Around Us Pure?". Both texts remain the copyright of NCERT
  and are included for non-commercial educational use. Figures, activity boxes and
  footnotes are left out.
- Typefaces: Baloo 2 and Noto Sans Devanagari, both under the SIL Open Font License
  1.1, bundled with the app so it works offline.
- The guide character, the particle lab and every other drawing are inline SVG
  written for this project. No icon set or stock illustration is used.
