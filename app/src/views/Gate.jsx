import { useEffect, useRef, useState } from 'react'
import { all, put } from '../lib/db.js'
import { t } from '../lib/i18n.js'
import Mascot from '../components/Mascot.jsx'

async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const newSalt = () =>
  [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('')

function Pad({ value, onChange, onSubmit, onCancel, t }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
  return (
    <div className="pinpad" role="group" aria-label={t('enterPin')}>
      {keys.map((k) => (
        <button key={k} onClick={() => onChange(value.length < 6 ? value + k : value)}>{k}</button>
      ))}
      <button className="alt" onClick={onCancel}>{t('cancel')}</button>
      <button onClick={() => onChange(value.length < 6 ? value + '0' : value)}>0</button>
      <button
        className="ok-key"
        onClick={() => { if (value.length === 6) onSubmit(value) }}
        disabled={value.length !== 6}
        aria-label="OK"
      >✓</button>
    </div>
  )
}

export default function Gate({ lang, dark, onToggleDark, onToggleLang, onReady, t: tt }) {
  const [profiles, setProfiles] = useState(null)
  const [active, setActive] = useState(null)
  const [mode, setMode] = useState('pick') // pick | pin | new
  const [pin, setPin] = useState('')
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const nameRef = useRef(null)

  useEffect(() => { all('profiles').then(setProfiles) }, [])
  useEffect(() => { if (mode === 'new' && nameRef.current) nameRef.current.focus() }, [mode])

  async function tryPin(value) {
    const h = await hashPin(value, active.salt)
    if (h === active.pinHash) {
      setErr('')
      onReady(active)
    } else {
      setErr(tt('pinWrong'))
      setPin('')
    }
  }

  async function createProfile() {
    const clean = name.trim()
    if (!clean || pin.length !== 6) return
    const salt = newSalt()
    const profile = {
      id: `p-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
      name: clean, salt, pinHash: await hashPin(pin, salt),
      createdAt: new Date().toISOString()
    }
    await put('profiles', profile)
    onReady(profile)
  }

  if (!profiles) return <main><p className="muted">…</p></main>

  return (
    <main>
      <div className="gatebar">
        <button
          className="iconbtn" aria-pressed={dark}
          onClick={onToggleDark}
          aria-label={tt('dark')} title={tt('dark')}
        >◐</button>
        <button className="iconbtn" onClick={onToggleLang} aria-label="language">
          {tt('language')}
        </button>
      </div>

      <section className="heroblock rise">
        <div className="hero-top">
          <div className="hero-copy">
            <h1>{tt('appName')}</h1>
            <p className="hero-sub">{tt('tagline')}</p>
          </div>
          <Mascot className="hero-mascot" />
        </div>
        <p className="hero-say">{tt('gateLine')}</p>
      </section>

      {mode === 'pick' && (
        <div className="card">
          <h2>{tt('chooseProfile')}</h2>
          <p className="muted">{tt('chooseProfileHint')}</p>
          <div className="stack">
            {profiles.map((p) => (
              <button key={p.id} className="profilecard" onClick={() => { setActive(p); setPin(''); setErr(''); setMode('pin') }}>
                <span className="avatar" aria-hidden="true">{p.name.slice(0, 1)}</span>
                <span className="txt"><b>{p.name}</b></span>
                <span className="chev" aria-hidden="true">›</span>
              </button>
            ))}
            <button className="btn wide secondary" onClick={() => { setPin(''); setName(''); setMode('new') }}>
              + {tt('newProfile')}
            </button>
          </div>
        </div>
      )}

      {mode === 'pin' && active && (
        <div className="card">
          <h2>{active.name}</h2>
          <p className="muted">{tt('enterPin')}</p>
          <div className="dots" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
          </div>
          <p className="sr-only" role="status">{pin.length} / 6</p>
          {err && <p className="error" role="alert">{err}</p>}
          <Pad value={pin} onChange={setPin} onSubmit={tryPin}
               onCancel={() => { setMode('pick'); setErr('') }} t={tt} />
        </div>
      )}

      {mode === 'new' && (
        <div className="card">
          <h2>{tt('newProfile')}</h2>
          <label htmlFor="pname"><b>{tt('yourName')}</b></label>
          <input
            id="pname" ref={nameRef} value={name} onChange={(e) => setName(e.target.value)}
            maxLength={20}
            className="textfield"
          />
          <p style={{ marginTop: '.9em' }}><b>{tt('setPin')}</b></p>
          <p className="muted" style={{ margin: '.1em 0 0', fontSize: '.85em' }}>{tt('saveHint')}</p>
          <div className="dots" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
          </div>
          <Pad value={pin} onChange={setPin} onSubmit={createProfile}
               onCancel={() => setMode('pick')} t={tt} />
          {(!name.trim() || pin.length !== 6) && (
            <p className="muted" style={{ marginTop: '.6em', fontSize: '.85em' }}>{tt('needNamePin')}</p>
          )}
        </div>
      )}
    </main>
  )
}
