import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Gate from './views/Gate.jsx'
import Home from './views/Home.jsx'
import Reader from './views/Reader.jsx'
import Ask from './views/Ask.jsx'
import Practice from './views/Practice.jsx'
import Quiz from './views/Quiz.jsx'
import Teacher from './views/Teacher.jsx'
import Celebrate from './components/Celebrate.jsx'
import { loadStats } from './lib/stats.js'
import { earnedBadges } from './lib/badges.js'
import { loadManifest, loadPack, indexPack } from './lib/pack.js'
import { all, get, put } from './lib/db.js'
import { t as tr } from './lib/i18n.js'
import { IconBook, IconChat, IconPencil, IconCheck, IconUsers } from './components/Icons.jsx'

const SCALES = [1, 1.15, 1.3]

export default function App() {
  const [chapters, setChapters] = useState([])
  const [chapterId, setChapterId] = useState(() => localStorage.getItem('hs-chapter') || null)
  const [pack, setPack] = useState(null)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState(null)
  const [view, setView] = useState('home')
  const [sectionId, setSectionId] = useState(null)
  const [progress, setProgress] = useState({})
  const [lang, setLang] = useState(() => localStorage.getItem('hs-lang') || 'hi')
  const [scaleIdx, setScaleIdx] = useState(() => Number(localStorage.getItem('hs-scale') || 0))
  const [dark, setDark] = useState(() => localStorage.getItem('hs-dark') === '1')
  const [level, setLevel] = useState(() => localStorage.getItem('hs-level') || 'a')
  const [celebrate, setCelebrate] = useState(null)
  const [stats, setStats] = useState({ asks: 0, practiceDone: 0, practiceTotal: 0, bestPre: null, bestPost: null })
  const pendingNav = useRef(null)
  const [installEvent, setInstallEvent] = useState(null)
  const [installHidden, setInstallHidden] = useState(() => localStorage.getItem('hs-install-off') === '1')
  const [swReady, setSwReady] = useState(false)

  const t = useCallback((k) => tr(lang, k), [lang])

  // ---- settings side effects
  useEffect(() => {
    document.documentElement.style.setProperty('--scale', String(SCALES[scaleIdx] || 1))
    localStorage.setItem('hs-scale', String(scaleIdx))
  }, [scaleIdx])
  useEffect(() => {
    document.body.classList.toggle('dark', dark)
    localStorage.setItem('hs-dark', dark ? '1' : '0')
  }, [dark])
  useEffect(() => { localStorage.setItem('hs-lang', lang); document.documentElement.lang = lang }, [lang])
  useEffect(() => { localStorage.setItem('hs-level', level) }, [level])

  // ---- the installed chapters, then the pack for the one that is open
  useEffect(() => {
    let alive = true
    loadManifest()
      .then((list) => {
        if (!alive) return
        if (!list.length) throw new Error('no chapters installed')
        setChapters([...list].sort((x, y) => (x.number || 0) - (y.number || 0)))
        const saved = localStorage.getItem('hs-chapter')
        const pick = list.some((c) => c.id === saved) ? saved : list[0].id
        setChapterId(pick)
      })
      .catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!chapterId) return
    let alive = true
    loadPack(chapterId)
      .then((p) => { if (alive) setPack(p) })
      .catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [chapterId])

  useEffect(() => {
    if (chapterId) localStorage.setItem('hs-chapter', chapterId)
  }, [chapterId])

  const index = useMemo(() => (pack ? indexPack(pack) : null), [pack])

  // ---- restore the last profile on this phone
  useEffect(() => {
    const id = localStorage.getItem('hs-profile')
    if (!id) return
    get('profiles', id).then((p) => { if (p) setProfile(p) })
  }, [])

  useEffect(() => {
    if (!profile) return
    all('progress').then((rows) => {
      const map = {}
      for (const r of rows) {
        if (r.profileId !== profile.id) continue
        // rows written before chapters existed belong to ch01
        map[`${r.chapterId || 'ch01'}:${r.sectionId}`] = r
      }
      setProgress(map)
    })
  }, [profile, view, chapterId])

  // how far the student is in every installed chapter, so Home can show each
  const chapterProgressCounts = useMemo(() => {
    const out = {}
    for (const c of chapters) {
      const total = c.sections || 0
      let read = 0
      for (const [key, row] of Object.entries(progress)) {
        const [cid, sid] = key.split(':')
        if (cid === c.id && (row.readA || row.readB)) read += 1
      }
      out[c.id] = { read, total, pct: total ? Math.round((read / total) * 100) : 0 }
    }
    return out
  }, [chapters, progress])

  // the section progress of the chapter that is open, keyed by section id
  const chapterProgress = useMemo(() => {
    const out = {}
    for (const [key, row] of Object.entries(progress)) {
      const [cid, sid] = key.split(':')
      if (cid === chapterId) out[sid] = row
    }
    return out
  }, [progress, chapterId])

  useEffect(() => {
    if (!profile || !pack) return
    let alive = true
    const load = () => loadStats(pack, profile.id, chapterId).then((s) => { if (alive) setStats(s) }).catch(() => {})
    load()
    const onPing = () => load()
    window.addEventListener('hs-stats', onPing)
    return () => { alive = false; window.removeEventListener('hs-stats', onPing) }
  }, [profile, pack, view, chapterId])

  const sectionsRead = Object.values(chapterProgress).filter((r) => r.readA || r.readB).length
  const badgesEarned = earnedBadges({ ...stats, sectionsRead })

  // ---- service worker + install prompt
  useEffect(() => {
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('./sw.js').then(() => setSwReady(true)).catch(() => {})
    }
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const markRead = useCallback(async (sid, lvl, heard) => {
    if (!profile || !chapterId) return
    const id = `${profile.id}:${chapterId}:${sid}`
    const row = (await get('progress', id)) ||
      { id, profileId: profile.id, chapterId, sectionId: sid }
    if (heard) row[`heard${lvl.toUpperCase()}`] = true
    else row[`read${lvl.toUpperCase()}`] = true
    row.updatedAt = new Date().toISOString()
    await put('progress', row)
    setProgress((p) => ({ ...p, [`${chapterId}:${sid}`]: row }))
  }, [profile, chapterId])

  function go(v) {
    setView(v)
    window.scrollTo({ top: 0 })
  }

  function openChapter(id) {
    if (id === chapterId) { go('home'); return }
    setCelebrate(null)
    setSectionId(null)
    setPack(null)
    setChapterId(id)
    setView('home')
    window.scrollTo({ top: 0 })
  }

  const chapterMeta = chapters.find((c) => c.id === chapterId) || null

  function openSection(sid) {
    setSectionId(sid)
    setView('reader')
  }

  if (error) {
    return (
      <main>
        <h1>{t('appName')}</h1>
        <div className="card"><p>{t('packMissing')}</p><p className="muted">{error}</p></div>
      </main>
    )
  }

  if (!pack) return <main><p className="muted">…</p></main>

  if (!profile) {
    return (
      <Gate
        lang={lang} t={t}
        dark={dark}
        onToggleDark={() => setDark((v) => !v)}
        onToggleLang={() => setLang(lang === 'hi' ? 'en' : 'hi')}
        onReady={(p) => {
          localStorage.setItem('hs-profile', p.id)
          setProfile(p); setView('home')
        }}
      />
    )
  }

  const section = pack.sections.find((s) => s.id === sectionId)
  const sectionIdx = pack.sections.findIndex((s) => s.id === sectionId)

  return (
    <div className={`app${installEvent && !installHidden ? ' install-open' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="brand">
          {t('appName')}
          <small>{swReady ? `● ${t('offlineReady')}` : 'HomeShala'}</small>
        </div>
        <div className="spacer" />
        <button
          className="iconbtn" aria-pressed={scaleIdx > 0}
          onClick={() => setScaleIdx((i) => (i + 1) % SCALES.length)}
          aria-label={t('size')} title={t('size')}
        >A<span style={{ fontSize: '.7em' }}>A</span></button>
        <button
          className="iconbtn" aria-pressed={dark}
          onClick={() => setDark((v) => !v)}
          aria-label={t('dark')} title={t('dark')}
        >◐</button>
        <button className="iconbtn" onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')} aria-label="language">
          {t('language')}
        </button>
      </header>

      <div id="main">
        {view === 'home' && (
          <Home pack={pack} profile={profile} progress={chapterProgress} t={t}
            chapters={chapters} chapterId={chapterId} onPickChapter={openChapter}
            chapterCounts={chapterProgressCounts}
            badgeCount={badgesEarned.length} onOpen={openSection} onNav={go} />
        )}

        {view === 'reader' && section && (
          <Reader
            pack={pack} section={section} chapterId={chapterId} t={t} level={level} setLevel={setLevel}
            onHeard={(lvl) => markRead(section.id, lvl, true)}
            onBack={() => go('home')}
            onNext={async () => {
              const wasDone = !!(chapterProgress[section.id] && (chapterProgress[section.id].readA || chapterProgress[section.id].readB))
              await markRead(section.id, level, false)
              const next = pack.sections[sectionIdx + 1]
              const goNext = () => (next ? openSection(next.id) : go('home'))
              if (!wasDone) {
                const readNow = sectionsRead + 1
                const earnedNow = earnedBadges({ ...stats, sectionsRead: readNow })
                const key = `hs-badges-${profile.id}`
                let shown = []
                try { shown = JSON.parse(localStorage.getItem(key) || '[]') } catch { shown = [] }
                const fresh = earnedNow.filter((b) => !shown.includes(b.key))
                localStorage.setItem(key, JSON.stringify(earnedNow.map((b) => b.key)))
                pendingNav.current = goNext
                setCelebrate({ title: section.title_hi, badges: fresh, pct: Math.round((readNow / pack.sections.length) * 100) })
              } else {
                goNext()
              }
            }}
          />
        )}

        {view === 'ask' && <Ask pack={pack} index={index} profile={profile} chapterId={chapterId} t={t} onNav={go} />}
        {view === 'practice' && <Practice pack={pack} profile={profile} chapterId={chapterId} t={t} />}
        {view === 'quiz' && <Quiz pack={pack} profile={profile} chapterId={chapterId} t={t} lang={lang} />}
        {view === 'teacher' && <Teacher pack={pack} chapterId={chapterId} chapterMeta={chapterMeta} t={t} lang={lang} />}
      </div>

      {celebrate && (
        <Celebrate
          title={celebrate.title}
          pct={celebrate.pct}
          badges={celebrate.badges || []}
          t={t}
          onNext={() => { setCelebrate(null); if (pendingNav.current) pendingNav.current() }}
          onHome={() => { setCelebrate(null); go('home') }}
        />
      )}

      {installEvent && !installHidden && (
        <div className="installbanner" role="region" aria-label={t('installTitle')}>
          <div className="inner">
            <div className="txt">
              <b>{t('installTitle')}</b>
              <span>{t('installWhy')}</span>
            </div>
            <button className="btn" onClick={async () => {
              installEvent.prompt()
              const choice = await installEvent.userChoice
              if (choice.outcome === 'accepted') setInstallEvent(null)
            }}>{t('install')}</button>
            <button
              className="x" aria-label={t('close')} title={t('close')}
              onClick={() => { setInstallHidden(true); localStorage.setItem('hs-install-off', '1') }}
            >✕</button>
          </div>
        </div>
      )}

      <nav className="tabbar" aria-label="main">
        {[
          ['home', IconBook, 'navHome'],
          ['ask', IconChat, 'navAsk'],
          ['practice', IconPencil, 'navPractice'],
          ['quiz', IconCheck, 'navQuiz'],
          ['teacher', IconUsers, 'navTeacher']
        ].map(([key, Icon, label]) => (
          <button key={key} aria-current={view === key ? 'page' : undefined} onClick={() => go(key)}>
            <span className="ico"><Icon /></span>
            {t(label)}
          </button>
        ))}
      </nav>
    </div>
  )
}
