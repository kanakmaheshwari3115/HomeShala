import { useEffect, useState } from 'react'
import { all } from '../lib/db.js'
import { IconDownload } from '../components/Icons.jsx'
import { conceptLabel } from '../lib/i18n.js'

export default function Teacher({ pack, chapterId, chapterMeta, t, lang }) {
  const [logs, setLogs] = useState([])
  const [profiles, setProfiles] = useState([])

  useEffect(() => {
    Promise.all([all('quizlogs'), all('profiles')]).then(([l, p]) => {
      setLogs(l.filter((row) => (row.chapterId || 'ch01') === chapterId))
      setProfiles(p)
    })
  }, [chapterId])

  const byProfile = new Map()
  for (const log of logs) {
    if (!byProfile.has(log.profileId)) byProfile.set(log.profileId, { name: log.profileName, pre: [], post: [] })
    byProfile.get(log.profileId)[log.mode].push(log)
  }

  const rows = [...byProfile.entries()].map(([id, v]) => {
    const avg = (arr) => arr.length ? arr.reduce((n, x) => n + x.score / x.total, 0) / arr.length : null
    const times = [...v.pre, ...v.post].flatMap((x) => x.answers.map((a) => a.ms))
    return {
      id, name: v.name,
      pre: avg(v.pre), post: avg(v.post),
      n: v.pre.length + v.post.length,
      avgMs: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null
    }
  })

  const withPre = rows.filter((r) => r.pre !== null)
  const withPost = rows.filter((r) => r.post !== null)
  const mean = (arr, key) => arr.length ? arr.reduce((n, r) => n + r[key], 0) / arr.length : null
  const avgPre = mean(withPre, 'pre')
  const avgPost = mean(withPost, 'post')
  const allTimes = logs.flatMap((l) => l.answers.map((a) => a.ms))
  const avgMs = allTimes.length ? allTimes.reduce((a, b) => a + b, 0) / allTimes.length : null

  // which questions the class got wrong most often
  const byConcept = new Map()
  for (const log of logs) {
    for (const a of log.answers) {
      if (!byConcept.has(a.concept)) byConcept.set(a.concept, { right: 0, total: 0 })
      const c = byConcept.get(a.concept)
      c.total += 1
      if (a.correct) c.right += 1
    }
  }
  const hard = [...byConcept.entries()]
    .map(([k, v]) => ({ concept: k, rate: v.total ? v.right / v.total : 1, total: v.total }))
    .filter((x) => x.rate < 0.5)
    .sort((a, b) => a.rate - b.rate)

  const pct = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`)

  function download() {
    const payload = {
      exportedAt: new Date().toISOString(),
      chapterId,
      chapter: pack.chapter,
      profiles: profiles.map((p) => ({ id: p.id, name: p.name })),
      logs
    }
    const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `homeshala-results-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main>
      <h1>{t('teacherTitle')}</h1>
      <p className="chapterline">
        <b>{chapterMeta ? chapterMeta.title_hi : pack.chapter.title_hi}</b>
        <span> · {chapterId} · Class {pack.chapter.class} {pack.chapter.subject}</span>
      </p>
      <p className="muted">{t('teacherHint')}</p>

      <div className="stats">
        <div className="card center">
          <div className="score">{rows.length}</div>
          <div className="muted">{t('students')}</div>
        </div>
        <div className="card center">
          <div className="score">{pct(avgPre)}</div>
          <div className="muted">{t('avgPre')}</div>
        </div>
        <div className="card center">
          <div className="score">{pct(avgPost)}</div>
          <div className="muted">{t('avgPost')}</div>
        </div>
        <div className="card center">
          <div className="score">{avgMs ? (avgMs / 1000).toFixed(1) : '—'}</div>
          <div className="muted">{t('avgTime')} ({t('seconds')})</div>
        </div>
      </div>

      {logs.length === 0 && <p className="muted">{t('noData')}</p>}

      {rows.length > 0 && (
        <div className="card">
          <h2>{t('students')}</h2>
          <table className="report">
            <thead><tr><th></th><th>{t('before')}</th><th>{t('after')}</th><th>{t('time')}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{pct(r.pre)}</td>
                  <td>{pct(r.post)}</td>
                  <td>{r.avgMs ? (r.avgMs / 1000).toFixed(1) + ' ' + t('seconds') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {hard.length > 0 && (
        <div className="card">
          <h2>{t('needHelp')}</h2>
          <table className="report">
            <thead><tr><th>{t('idea')}</th><th>{t('score')}</th></tr></thead>
            <tbody>
              {hard.map((h) => (
                <tr key={h.concept}><td lang="hi">{conceptLabel(lang, h.concept)}</td><td>{Math.round(h.rate * 100)}%</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button className="btn wide secondary" onClick={download} disabled={logs.length === 0}>
<IconDownload /> {t('exportData')}
      </button>
    </main>
  )
}
