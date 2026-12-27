// Finding glossary terms inside the Hindi chapter text.
//
// Hindi inflects the end of a word (पदार्थ -> पदार्थों, अवस्था -> अवस्थाएँ), so a word
// counts as a term when it is the term itself, or the term plus a short ending.
// The longest matching term wins, so a short term never swallows a longer one that
// starts the same way.

const DEVANAGARI_WORD = /[\u0900-\u097F]+/g
const MAX_END = 3

export function matchTerm(word, terms) {
  let best = null
  for (const term of terms) {
    const base = term.term_hi
    if (!base) continue
    if (word === base) return term
    const extra = word.length - base.length
    if (extra > 0 && extra <= MAX_END && word.startsWith(base)) {
      if (!best || base.length > best.term_hi.length) best = term
    }
  }
  return best
}

// Splits a paragraph into plain runs and term runs, keeping the original order.
export function splitByTerms(text, terms) {
  const parts = []
  let last = 0
  for (const m of text.matchAll(DEVANAGARI_WORD)) {
    const word = m[0]
    const term = matchTerm(word, terms)
    if (!term) continue
    if (m.index > last) parts.push({ text: text.slice(last, m.index) })
    parts.push({ text: word, term })
    last = m.index + word.length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
