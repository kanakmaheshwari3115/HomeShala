// Loading the installed chapter pack and turning it into a search index.
import { buildIndex } from './bm25.js'

const PACK_URL = './packs/ch01/pack.json'

export async function loadPack() {
  const res = await fetch(PACK_URL, { cache: 'force-cache' })
  if (!res.ok) throw new Error(`pack not found (${res.status})`)
  return res.json()
}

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
