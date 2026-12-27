// BM25 over the prepared answer bank and the chapter passages.
// Runs on the phone, no model call, no network.

const K1 = 1.4
const B = 0.75

// Devanagari vowel signs and viram are marks (M), not letters, so they have to
// stay inside a token or every Hindi word would be cut into pieces.
const TOKEN = /[\p{L}\p{M}\p{N}]+/gu

export function tokenize(text) {
  const out = []
  const t = (text || '').normalize('NFKC').toLowerCase()
  for (const m of t.matchAll(TOKEN)) {
    const w = m[0]
    if (w.length > 1 || /[\u0900-\u097F]/.test(w)) out.push(w)
  }
  return out
}

export function buildIndex(docs) {
  const df = new Map()
  const prepared = docs.map((d) => {
    const tf = new Map()
    for (const w of tokenize(d.text)) tf.set(w, (tf.get(w) || 0) + 1)
    for (const w of tf.keys()) df.set(w, (df.get(w) || 0) + 1)
    return { ...d, tf, len: tokenize(d.text).length }
  })
  const N = prepared.length || 1
  const avgdl = prepared.reduce((n, d) => n + d.len, 0) / N || 1
  const idf = new Map()
  for (const [w, n] of df) idf.set(w, Math.log(1 + (N - n + 0.5) / (n + 0.5)))
  return { docs: prepared, idf, avgdl, N }
}

export function search(index, query, limit = 6) {
  const terms = [...new Set(tokenize(query))]
  if (!terms.length) return []
  // A word the chapter never uses still has to count against a match,
  // otherwise an unrelated question scores well on words like "is" and "what".
  const unseenIdf = Math.log(1 + (index.N + 0.5) / 0.5)
  const results = []
  for (const d of index.docs) {
    let score = 0
    let matchedIdf = 0
    let totalIdf = 0
    for (const w of terms) {
      const idf = index.idf.get(w) ?? unseenIdf
      totalIdf += idf
      const f = d.tf.get(w) || 0
      if (f > 0) {
        matchedIdf += idf
        const norm = f * (K1 + 1) / (f + K1 * (1 - B + B * (d.len / index.avgdl)))
        score += idf * norm
      }
    }
    if (score > 0) {
      results.push({ doc: d, score, coverage: totalIdf ? matchedIdf / totalIdf : 0 })
    }
  }
  results.sort((a, b) => b.score - a.score || b.coverage - a.coverage)
  return results.slice(0, limit)
}
