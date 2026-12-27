// Loading the installed chapter packs and turning one into a search index.
import { buildIndex } from './bm25.js'

const PACKS_BASE = './packs'

// The manifest is the list of chapters this build has installed. Adding a
// chapter means adding its pack folder and one entry here.
export async function loadManifest() {
  const res = await fetch(`${PACKS_BASE}/manifest.json`, { cache: 'force-cache' })
  if (!res.ok) throw new Error(`chapter list not found (${res.status})`)
  const data = await res.json()
  const list = Array.isArray(data.chapters) ? data.chapters : []
  return list.filter((c) => c && c.id)
}

export async function loadPack(chapterId) {
  const res = await fetch(`${PACKS_BASE}/${chapterId}/pack.json`, { cache: 'force-cache' })
  if (!res.ok) throw new Error(`pack not found (${res.status})`)
  return res.json()
}

// Where this chapter's audio lives, so no component hardcodes a chapter.
export const packBase = (chapterId) => `${PACKS_BASE}/${chapterId}`

export function indexPack(pack) {
  const docs = []
  for (const s of pack.sections) {
    for (const p of s.source) {
      docs.push({ id: `passage:${p.id}`, kind: 'passage', section: s.id, text: p.text, para: p })
    }
  }
  for (const q of pack.qa) {
    docs.push({
      id: `qa:${q.id}`, kind: 'qa', section: q.source_section, qa: q,
      text: [q.q_hi, q.q_roman, q.q_en, q.a_hi].join(' ')
    })
  }
  for (const p of pack.practice) {
    docs.push({
      id: `pr:${p.id}`, kind: 'practice', section: p.source_section, practice: p,
      text: [p.q_hi, p.q_en, p.worked_hi].join(' ')
    })
  }
  return buildIndex(docs)
}

export function passageFor(pack, sectionId, quote) {
  const sec = pack.sections.find((s) => s.id === sectionId)
  if (!sec) return null
  const norm = (t) => t.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
  const q = norm(quote || '')
  const hit = sec.source.find((p) => norm(p.text).includes(q))
  return hit || sec.source[0]
}
