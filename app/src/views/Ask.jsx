import { useMemo, useState } from 'react'
import { search } from '../lib/bm25.js'
import { passageFor } from '../lib/pack.js'
import { put } from '../lib/db.js'
import { ping } from '../lib/stats.js'

export default function Ask({ pack, index, profile, chapterId, t, onNav }) {
  const [q, setQ] = useState('')
  const [result, setResult] = useState(null)

  const suggestions = useMemo(() => {
    const pick = []
    const seen = new Set()
    for (const item of pack.qa) {
      if (seen.has(item.source_section)) continue
      seen.add(item.source_section)
      pick.push(item)
      if (pick.length === 4) break
    }
    return pick
  }, [pack])

  function ask(text) {
    const query = (text ?? q).trim()
    if (!query) return
    const hits = search(index, query, 5)
    const bestQa = hits.find((h) => h.doc.kind === 'qa')
    const bestPassage = hits.find((h) => h.doc.kind === 'passage')

    let answer
    if (bestQa && bestQa.coverage >= 0.5) {
      const item = bestQa.doc.qa
      answer = {
        kind: 'bank',
        title: item.q_hi,
        body: item.a_hi,
        passage: passageFor(pack, item.source_section, item.source_quote)
      }
    } else if (bestPassage && bestPassage.coverage >= 0.34) {
      answer = { kind: 'passage', body: null, passage: bestPassage.doc.para }
    } else {
      answer = { kind: 'none', body: null, passage: bestPassage ? bestPassage.doc.para : null }
    }
    setResult({ query, ...answer })
    put('asklogs', {
      id: `ask-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      profileId: profile.id, chapterId, query, matched: answer.kind, at: new Date().toISOString()
    }).then(ping).catch(() => {})
  }

  return (
    <main>
      <h1>{t('askTitle')}</h1>
      <p className="muted">{t('askHint')}</p>

      <form
        className="askbox"
        onSubmit={(e) => { e.preventDefault(); ask() }}
      >
        <label htmlFor="askinput" className="sr-only">{t('askTitle')}</label>
        <input
          id="askinput" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={t('askPlaceholder')} lang="hi" autoComplete="off"
        />
        <button className="btn" type="submit">{t('askButton')}</button>
      </form>

      <div className="suggestions">
        {suggestions.map((s) => (
          <button key={s.id} lang="hi" onClick={() => { setQ(s.q_hi); ask(s.q_hi) }}>{s.q_hi}</button>
        ))}
      </div>

      <div aria-live="polite" style={{ marginTop: '1em' }}>
        {result && result.kind === 'bank' && (
          <div className="answer">
            <span className="tag">{t('answerFrom')}</span>
            <h3 lang="hi" style={{ marginTop: '.4em' }}>{result.title}</h3>
            <p lang="hi" style={{ marginBottom: 0 }}>{result.body}</p>
            {result.passage && (
              <div className="passage" lang="en">
                <b>{t('passage')}</b>
                {result.passage.text}
              </div>
            )}
          </div>
        )}

        {result && result.kind === 'passage' && (
          <div className="answer fallback">
            <span className="tag amber">{t('noAnswer')}</span>
            {result.passage && (
              <div className="passage" lang="en" style={{ marginTop: '.6em' }}>
                <b>{t('passage')}</b>
                {result.passage.text}
              </div>
            )}
            <div className="row" style={{ marginTop: '.8em' }}>
              <button className="btn ghost" onClick={() => onNav('home')}>{t('navHome')}</button>
            </div>
          </div>
        )}

        {result && result.kind === 'none' && (
          <div className="answer fallback">
            <p className="muted" style={{ marginBottom: 0 }} lang="hi">
              इस सवाल से मिलता-जुलता कुछ किताब में नहीं मिला। दूसरे शब्दों में पूछो, या अध्याय पढ़ो।
            </p>
          </div>
        )}
      </div>
    </main>
  )
}
