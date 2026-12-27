import { useEffect, useRef, useState } from 'react'
import { put, allByProfile } from '../lib/db.js'
import { conceptLabel } from '../lib/i18n.js'

const MODES = [
  { key: 'pre', label: 'startPre' },
  { key: 'post', label: 'startPost' }
]

export default function Quiz({ pack, profile, chapterId, t, lang }) {
  const [mode, setMode] = useState(null)      // null | pre | post
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState([])
  const [startedAt, setStartedAt] = useState(null)
  const [qStart, setQStart] = useState(null)
  const [done, setDone] = useState(null)
  const [history, setHistory] = useState([])
  const headingRef = useRef(null)

  useEffect(() => {
    allByProfile('quizlogs', profile.id).then((rows) => {
      const here = rows.filter((r) => (r.chapterId || 'ch01') === chapterId)
      here.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
      setHistory(here)
    })
  }, [profile.id, done, chapterId])

  const questions = mode ? pack.quiz[mode] : []

  function start(m) {
    setMode(m); setIdx(0); setAnswers([]); setDone(null)
    setStartedAt(Date.now()); setQStart(Date.now())
    window.scrollTo({ top: 0 })
  }

  function choose(optionIndex) {
    const q = questions[idx]
    const now = Date.now()
    const rec = {
      qid: q.id, concept: q.concept, chosen: optionIndex,
      correct: optionIndex === q.correct, ms: now - qStart
    }
    const next = [...answers, rec]
    setAnswers(next)
    if (idx + 1 < questions.length) {
      setIdx(idx + 1); setQStart(Date.now())
      if (headingRef.current) headingRef.current.focus()
    } else {
      finish(next, now)
    }
  }

  async function finish(list, endTime) {
    const score = list.filter((a) => a.correct).length
    const log = {
      id: `quiz-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      profileId: profile.id, profileName: profile.name, chapterId,
      mode, startedAt: new Date(startedAt).toISOString(),
      finishedAt: new Date(endTime).toISOString(),
      msTotal: endTime - startedAt,
      score, total: list.length, answers: list
    }
    await put('quizlogs', log)
    setDone(log)
    setMode(null)
    window.scrollTo({ top: 0 })
  }

  const fmt = (ms) => `${(ms / 1000).toFixed(1)} ${t('seconds')}`

  if (done) {
    return (
      <main>
        <h1>{t('result')}</h1>
        <div className="card center">
          <div className="score">{done.score} / {done.total}</div>
          <p className="muted" style={{ marginTop: '.2em' }}>{t('score')}</p>
          <p><b>{t('timeOnTask')}:</b> {Math.round(done.msTotal / 1000)} {t('seconds')}</p>
        </div>
        <div className="card">
          <h2>{t('perQuestion')}</h2>
          <table className="report">
            <thead><tr><th>#</th><th>{t('question')}</th><th>{t('seconds')}</th></tr></thead>
            <tbody>
              {done.answers.map((a, i) => (
                <tr key={a.qid}>
                  <td>{i + 1}</td>
                  <td lang="hi">{a.correct ? '✓' : '✗'} {conceptLabel(lang, a.concept)}</td>
                  <td>{fmt(a.ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn wide" onClick={() => { setDone(null); window.scrollTo({ top: 0 }) }}>{t('back')}</button>
      </main>
    )
  }

  if (!mode) {
    return (
      <main>
        <h1>{t('quizTitle')}</h1>
        <p className="muted">{t('quizHint')}</p>
        <div className="stack">
          {MODES.map((m) => (
            <button key={m.key} className="btn wide" onClick={() => start(m.key)}>{t(m.label)}</button>
          ))}
        </div>
        {history.length > 0 && (
          <div className="card" style={{ marginTop: '1em' }}>
            <h2>{t('result')}</h2>
            <table className="report">
              <thead><tr><th>{t('quizTitle')}</th><th>{t('score')}</th><th>{t('time')}</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{h.mode === 'pre' ? '1' : '2'}</td>
                    <td>{h.score} / {h.total}</td>
                    <td>{Math.round(h.msTotal / 1000)} {t('seconds')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    )
  }

  const q = questions[idx]
  return (
    <main>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="tag">{t('question')} {idx + 1} {t('of')} {questions.length}</span>
        <button className="btn ghost" onClick={() => setMode(null)}>{t('cancel')}</button>
      </div>
      <div className="progressbar" style={{ margin: '.6em 0 1em' }} aria-hidden="true">
        <i style={{ width: `${(idx / questions.length) * 100}%` }} />
      </div>

      <h1 ref={headingRef} tabIndex={-1} lang="hi" style={{ fontSize: '1.15em' }}>{q.q_hi}</h1>
      <p className="muted" lang="en" style={{ fontSize: '.85em' }}>{q.q_en}</p>

      <div role="group" aria-label={q.q_hi} style={{ marginTop: '.8em' }}>
        {q.options_hi.map((o, i) => (
          <button key={i} className="option" onClick={() => choose(i)}>
            <span className="letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
            <span lang="hi">{o}</span>
          </button>
        ))}
      </div>
    </main>
  )
}
