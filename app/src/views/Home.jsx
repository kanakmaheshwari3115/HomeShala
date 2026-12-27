import { useEffect, useState } from 'react'
import { IconChat, IconPencil, IconCheck } from '../components/Icons.jsx'
import Mascot from '../components/Mascot.jsx'
import { streakDays, touchDay } from '../lib/streak.js'

const TONES = ['tone-peach', 'tone-mint', 'tone-lilac', 'tone-butter', 'tone-sky']

// One drawing per section, filled two-tone so the cards read as illustrations
// rather than line icons. Plain SVG, inherits the card colour.
function Glyph({ i }) {
  const a = { fill: 'currentColor' }
  const b = { fill: 'currentColor', opacity: .45 }
  if (i % 5 === 0) {
    // a cluster of particles
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="17" cy="16" r="5.4" {...a} />
        <circle cx="31" cy="19" r="4.2" {...b} />
        <circle cx="15" cy="30" r="4" {...b} />
        <circle cx="29" cy="31" r="6" {...a} />
        <circle cx="38" cy="12" r="2.6" {...b} />
        <circle cx="10" cy="21" r="2.2" {...b} />
      </svg>
    )
  }
  if (i % 5 === 1) {
    // one particle joined to four others
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 24L13 13M24 24l12-8M24 24L14 35M24 24l11 10"
          stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".45" fill="none" />
        <circle cx="24" cy="24" r="6.4" {...a} />
        <circle cx="12" cy="12" r="4" {...b} />
        <circle cx="37" cy="15" r="4" {...b} />
        <circle cx="13" cy="36" r="4" {...b} />
        <circle cx="36" cy="35" r="4" {...b} />
      </svg>
    )
  }
  if (i % 5 === 2) {
    // a drop, with a ripple under it
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 8c6.5 8 10 12.6 10 17.4A10 10 0 0 1 14 25.4C14 20.6 17.5 16 24 8z" {...a} />
        <path d="M19 24a5 5 0 0 0 5 5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".75" fill="none" />
        <path d="M9 39h30" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".35" />
      </svg>
    )
  }
  if (i % 5 === 3) {
    // a change that comes back round
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M14 30a10 10 0 0 1 4-17" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" fill="none" />
        <path d="M18 13l-3-6 7 1z" {...a} />
        <path d="M34 18a10 10 0 0 1-4 17" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity=".55" />
        <path d="M30 35l3 6-7-1z" {...b} />
      </svg>
    )
  }
  // a flask, for the last part
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M19 8h10v9l8 14a7 7 0 0 1-6 10H17a7 7 0 0 1-6-10l8-14z" {...b} />
      <path d="M15 28h18l4 6a6 6 0 0 1-5 7H16a6 6 0 0 1-5-7z" {...a} />
      <path d="M17 8h14" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  )
}

function Flame() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3c3.2 4 5 6.4 5 8.8a5 5 0 0 1-10 0C7 9.4 8.8 7 12 3z"
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

function Star() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.5l2.6 5.4 5.9.7-4.4 4 1.2 5.8L12 16.6l-5.3 2.8 1.2-5.8-4.4-4 5.9-.7z"
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}

export default function Home({ pack, profile, progress, badgeCount = 0, chapters = [], chapterId, chapterCounts = {}, onPickChapter, t, onOpen, onNav }) {
  const [streak, setStreak] = useState(0)
  useEffect(() => { touchDay(); setStreak(streakDays()) }, [])

  const readCount = pack.sections.filter((s) => progress[s.id] && (progress[s.id].readA || progress[s.id].readB)).length
  const total = pack.sections.length
  const pct = Math.round((readCount / total) * 100)

  return (
    <main>
      {chapters.length > 1 && (
        <section className="chapterpick">
          <h2 className="rise">{t('chaptersList')}</h2>
          <ul className="chapterlist">
            {chapters.map((c, i) => {
              const count = chapterCounts[c.id] || { read: 0, total: c.sections || 0, pct: 0 }
              const open = c.id === chapterId
              return (
                <li key={c.id} className={`rise ${TONES[(i + 2) % TONES.length]}`} style={{ animationDelay: `${0.04 * i}s` }}>
                  <button
                    className="chaptercard" aria-current={open ? 'true' : undefined}
                    onClick={() => onPickChapter(c.id)}
                  >
                    <span className="chapternum" aria-hidden="true">{c.number || i + 1}</span>
                    <span className="txt">
                      <b>{c.title_hi}</b>
                      <em lang="en">{c.title_en}</em>
                      <span className="chapterbar">
                        <i style={{ width: `${count.pct}%` }} />
                        <small>{count.read} / {count.total} · {count.pct}%</small>
                      </span>
                    </span>
                    <span className={open ? 'chev done' : 'chev'} aria-hidden="true">{open ? '✓' : '›'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="heroblock rise">
        <div className="hero-top">
          <div className="hero-copy">
            <p className="hero-eyebrow">Class {pack.chapter.class} · {pack.chapter.subject}</p>
            <h1>{pack.chapter.title_hi}</h1>
            <p className="hero-sub" lang="en">{pack.chapter.title_en}</p>
          </div>
          <Mascot className="hero-mascot" />
        </div>

        <p className="hero-say">
          <b>{profile.name}</b> {t('mascotLine')}
        </p>

        <div className="hero-progress">
          <svg className="ring" viewBox="0 0 56 56" aria-hidden="true">
            <circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,248,238,.28)" strokeWidth="6" />
            <circle
              cx="28" cy="28" r="24" fill="none" stroke="#ffd9a8" strokeWidth="6"
              strokeLinecap="round" strokeDasharray={2 * Math.PI * 24}
              strokeDashoffset={2 * Math.PI * 24 * (1 - pct / 100)}
              transform="rotate(-90 28 28)"
            />
          </svg>
          <div className="hero-progress-copy">
            <b>{readCount} / {total} {t('sectionsRead')}</b>
            <span>{t('keepGoing')}</span>
          </div>
          <span className="hero-pct">{pct}%</span>
        </div>
      </section>

      <div className="streakrow rise" style={{ animationDelay: '.08s' }}>
        <span className="chip streak"><Flame /><b>{streak}</b> {t('streakUnit')}</span>
        <span className="chip badge"><Star /><b>{badgeCount}</b> {t('badges')}</span>
      </div>

      <h2 className="rise" style={{ animationDelay: '.14s' }}>{t('sections')}</h2>
      <ul className="sectionlist">
        {pack.sections.map((s, i) => {
          const p = progress[s.id] || {}
          const done = p.readA || p.readB
          return (
            <li key={s.id} className={`rise ${TONES[i % TONES.length]}`} style={{ animationDelay: `${0.18 + i * 0.06}s` }}>
              <button className="sectioncard" onClick={() => onOpen(s.id)}>
                <span className="glyph"><Glyph i={i} /></span>
                <span className="txt">
                  <small>{s.number}</small>
                  <b>{s.title_hi}</b>
                  <em lang="en">{s.title_en}</em>
                </span>
                <span className={done ? 'chev done' : 'chev'} aria-hidden="true">{done ? '✓' : '›'}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <h2 className="rise" style={{ marginTop: '1.5em', animationDelay: '.44s' }}>{t('moreThings')}</h2>
      <div className="quickrow rise" style={{ animationDelay: '.5s' }}>
        <button className="quick" onClick={() => onNav('ask')}>
          <IconChat /><span>{t('navAsk')}</span>
        </button>
        <button className="quick" onClick={() => onNav('practice')}>
          <IconPencil /><span>{t('navPractice')}</span>
        </button>
        <button className="quick" onClick={() => onNav('quiz')}>
          <IconCheck /><span>{t('navQuiz')}</span>
        </button>
      </div>
    </main>
  )
}
