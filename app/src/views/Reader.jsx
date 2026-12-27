import { useEffect, useRef, useState } from 'react'
import Tappable from '../components/Tappable.jsx'
import ParticleLab from '../components/ParticleLab.jsx'
import Mascot from '../components/Mascot.jsx'
import { packBase } from '../lib/pack.js'

const RATES = [0.8, 1, 1.25]


// Hindi sections arrive as one long paragraph. Split them at sentence ends so the
// page breathes and the interactive widget can sit where the states are explained.
function toParagraphs(text) {
  const out = []
  for (const block of text.split(/\n+/)) {
    const sentences = block.split(/(?<=\u0964)\s+/)
    let current = ''
    for (const sentence of sentences) {
      current = current ? `${current} ${sentence}` : sentence
      if (current.length > 150) {
        out.push(current)
        current = ''
      }
    }
    if (current.trim()) out.push(current)
  }
  return out.filter((p) => p.trim())
}

export default function Reader({ pack, section, chapterId, t, level, setLevel, onHeard, onBack, onNext }) {
  const body = section.levels[level]
  const audioSrc = body.audio ? `${packBase(chapterId)}/${body.audio}` : null
  const glossary = pack.glossary.filter((g) => section.glossary.includes(g.id))
  const paragraphs = toParagraphs(body.text)
  const audioRef = useRef(null)
  const [rate, setRate] = useState(() => Number(localStorage.getItem('hs-rate')) || 1)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)

  const toggle = () => {
    const el = audioRef.current
    if (!el) return
    if (el.paused) el.play()
    else el.pause()
  }
  const seek = (e) => {
    const el = audioRef.current
    if (!el) return
    el.currentTime = Number(e.target.value)
    setCurrent(el.currentTime)
  }

  useEffect(() => {
    window.scrollTo({ top: 0 })
    const el = document.getElementById('reader-title')
    if (el) el.focus()
  }, [section.id])

  // The speed is a reading setting, like text size: it holds across sections and levels.
  useEffect(() => {
    localStorage.setItem('hs-rate', String(rate))
    if (audioRef.current) audioRef.current.playbackRate = rate
  }, [rate, level, section.id])

  return (
    <main>
      <button className="btn ghost backbtn" onClick={onBack}>← {t('back')}</button>

      <header className="heroblock readerhero rise">
        <div className="hero-top">
          <div className="hero-copy">
            <p className="hero-eyebrow">{t('section')} {section.number}</p>
            <h1 id="reader-title" tabIndex={-1}>{section.title_hi}</h1>
            <p className="hero-sub" lang="en">{section.title_en}</p>
          </div>
          <Mascot className="hero-mascot small" />
        </div>
        <p className="hero-say">{t('guideLine')}</p>
      </header>

      <div className="levelswitch rise" role="group" aria-label={t('levels')}>
        <button aria-pressed={level === 'a'} onClick={() => setLevel('a')}>
          <b>{t('levelA')}</b>
        </button>
        <button aria-pressed={level === 'b'} onClick={() => setLevel('b')}>
          <b>{t('levelB')}</b>
        </button>
      </div>

      <section className="card readcard rise">
      {audioSrc && (
        <div className="readerbar">
          <audio
            ref={audioRef}
            preload="metadata" src={audioSrc}
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = rate
              setDuration(e.currentTarget.duration || 0)
            }}
            onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => { setPlaying(false); onHeard(level) }}
            lang="hi"
          />
          <div className="barrow">
            <button className="playbtn" onClick={toggle} aria-label={playing ? t('pause') : t('play')}>
              {playing ? '❚❚' : '▶'}
            </button>
            <input
              className="seek" type="range" min="0" max={duration || 0} step="0.5"
              value={Math.min(current, duration || 0)} onChange={seek}
              aria-label={t('audio')}
            />
            <div className="speed" role="group" aria-label={t('speed')}>
              {RATES.map((r2) => (
                <button key={r2} aria-pressed={rate === r2} onClick={() => setRate(r2)}>{r2}×</button>
              ))}
            </div>
          </div>
        </div>
      )}

        {section.id === 's3' && <ParticleLab t={t} />}
        <p className="termhint">{t('termHint')}</p>
        <div className="prose" lang="hi">
          {paragraphs.map((p, i) => (
            <p key={i} className={i === 0 ? 'lead' : ''}>
              <Tappable text={p} terms={pack.glossary} chapterId={chapterId} t={t} />
            </p>
          ))}
        </div>
      </section>

      {glossary.length > 0 && (
        <section className="card">
          <h2>{t('glossary')}</h2>
          <div className="gloss">
            {glossary.map((g) => (
              <div className="g" key={g.id}>
                <b lang="hi">{g.term_hi}</b>
                <span className="en"> · {g.term_roman} · {g.term_en}</span>
                <p lang="hi">{g.definition_hi}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <details className="source card">
        <summary>{t('originalText')}</summary>
        <div lang="en" style={{ marginTop: '.6em' }}>
          {section.source.map((p) => <div className="src" key={p.id}>{p.text}</div>)}
        </div>
      </details>

      <button className="btn wide" onClick={onNext}>{t('next')} →</button>
    </main>
  )
}
