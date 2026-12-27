// Regression test for the ask box: right answer when the bank covers it,
// an honest fallback when it does not, and no confident answer to nonsense.
import { readFileSync } from 'node:fs'
import { buildIndex, search } from '../src/lib/bm25.js'

const pack = JSON.parse(readFileSync(new URL('../public/packs/ch01/pack.json', import.meta.url)))
const docs = []
for (const s of pack.sections) for (const p of s.source) {
  docs.push({ id: `passage:${p.id}`, kind: 'passage', text: p.text })
}
for (const q of pack.qa) {
  docs.push({ id: `qa:${q.id}`, kind: 'qa', text: [q.q_hi, q.q_roman, q.q_en, q.a_hi].join(' ') })
}
for (const p of pack.practice) {
  docs.push({ id: `pr:${p.id}`, kind: 'practice', text: [p.q_hi, p.q_en, p.worked_hi].join(' ') })
}
const index = buildIndex(docs)

function decide(query) {
  const hits = search(index, query, 5)
  const qa = hits.find((h) => h.doc.kind === 'qa')
  const pas = hits.find((h) => h.doc.kind === 'passage')
  if (qa && qa.coverage >= 0.5) return { kind: 'bank', id: qa.doc.id, cov: +qa.coverage.toFixed(2) }
  if (pas && pas.coverage >= 0.34) return { kind: 'passage', id: pas.doc.id, cov: +pas.coverage.toFixed(2) }
  return { kind: 'none', cov: 0 }
}

const cases = [
  ['विसरण क्या है?', 'bank'],
  ['पदार्थ किसे कहते हैं?', 'bank'],
  ['क्वथनांक क्या है', 'bank'],
  ['ठोस, द्रव और गैस में क्या अंतर है?', 'bank'],
  ['padarth kise kehte hain', 'bank'],
  ['what is diffusion', 'bank'],
  ['मंगल ग्रह पर जीवन है क्या', 'not-bank'],
  ['मुझे आज खाना खाना है', 'not-bank'],
  ['who won the cricket match yesterday', 'not-bank'],
  ['', 'none']
]

let bad = 0
for (const [q, want] of cases) {
  const got = decide(q)
  const ok = want === 'bank' ? got.kind === 'bank'
    : want === 'not-bank' ? got.kind !== 'bank'
    : got.kind === 'none'
  if (!ok) bad++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${q || '(empty)'}  ->  ${got.kind} ${got.id || ''} cov=${got.cov}`)
}
console.log(bad === 0 ? 'ALL PASS' : `${bad} FAILED`)
process.exit(bad === 0 ? 0 : 1)
