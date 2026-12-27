import { useMemo, useState } from 'react'
import { passageFor } from '../lib/pack.js'
import { put } from '../lib/db.js'
import { ping } from '../lib/stats.js'

export default function Practice({ pack, profile, chapterId, t }) {
  const [sectionId, setSectionId] = useState(pack.sections[0].id)
  const [chosen, setChosen] = useState({})

  const items = useMemo(() => pack.practice.filter((p) => p.source_section === sectionId), [pack, sectionId])
  const section = pack.sections.find((s) => s.id === sectionId)

  return (
    <main>
      <h1>{t('practiceTitle')}</h1>
      <p className="muted">{t('practiceHint')}</p>

      <label htmlFor="secpick" className="sr-only">{t('sections')}</label>
      <select
        id="secpick" value={sectionId} onChange={(e) => setSectionId(e.target.value)}
        className="selectfield"
      >
        {pack.sections.map((s) => (
          <option key={s.id} value={s.id}>{s.number} {s.title_hi}</option>
        ))}
      </select>

      {items.length === 0 && <p className="muted">—</p>}

      {items.map((p, i) => {
        const picked = chosen[p.id]
        const answered = picked !== undefined
        return (
          <div className="card" key={p.id}>
            <p className="muted" style={{ marginBottom: '.4em' }}>
              {section.number} · {t('question')} {i + 1}
            </p>
            <h3 lang="hi">{p.q_hi}</h3>
            <p className="muted" lang="en" style={{ fontSize: '.85em' }}>{p.q_en}</p>

            <div role="group" aria-label={p.q_hi} style={{ marginTop: '.6em' }}>
              {p.options.map((o, idx) => {
                const isCorrect = idx === p.correct_index
                const cls = !answered ? '' : isCorrect ? 'correct' : idx === picked ? 'wrong' : ''
                return (
                  <button
                    key={idx} className={`option ${cls}`} disabled={answered}
                    aria-pressed={picked === idx}
                    onClick={() => {
                      setChosen({ ...chosen, [p.id]: idx })
                      if (profile) {
                        put('practice', {
                          id: `${profile.id}:${chapterId}:${p.id}`,
                          profileId: profile.id,
                          chapterId,
                          qid: p.id,
                          correct: idx === p.correct_index,
                          at: new Date().toISOString()
                        }).then(ping).catch(() => {})
                      }
                    }}
                  >
                    <span className="letter" aria-hidden="true">{String.fromCharCode(65 + idx)}</span>
                    <span lang="hi">{o.hi}</span>
                  </button>
                )
              })}
            </div>

            {answered && (
              <div style={{ marginTop: '.6em' }}>
                <p className={picked === p.correct_index ? 'ok' : 'error'} style={{ marginBottom: '.4em' }}>
                  {picked === p.correct_index ? `✓ ${t('correct')}` : `✗ ${t('notQuite')}`}
                </p>
                <h3 style={{ fontSize: '1em' }}>{t('worked')}</h3>
                <p lang="hi">{p.worked_hi}</p>
                {(() => {
                  const pass = passageFor(pack, p.source_section, p.source_quote)
                  return pass ? (
                    <div className="passage" lang="en"><b>{t('passage')}</b>{pass.text}</div>
                  ) : null
                })()}
                <button className="btn ghost" style={{ marginTop: '.7em' }} onClick={() => {
                  const next = { ...chosen }; delete next[p.id]; setChosen(next)
                }}>{t('tryAgain')}</button>
              </div>
            )}
          </div>
        )
      })}
    </main>
  )
}
