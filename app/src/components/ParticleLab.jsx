import { useEffect, useRef, useState } from 'react'

// The particle view for the states-of-matter section. Plain SVG, no dependencies:
// a temperature slider moves the particles from a tight vibrating lattice (solid)
// to a loose, sliding crowd (liquid) to fast particles filling the box (gas).
// The animation pauses when the widget scrolls out of view, so it costs nothing
// while a student is reading another part of the chapter.

const W = 320
const H = 150
const COUNT = 44
const SOLID_UNTIL = 33
const GAS_FROM = 66

function makeParticles() {
  const cols = 8
  const gapX = 22
  const gapY = 18
  const left = W / 2 - (cols * gapX) / 2 + gapX / 2
  const top = H - 74
  return Array.from({ length: COUNT }, (_, i) => {
    const sx = left + (i % cols) * gapX
    const sy = top + Math.floor(i / cols) * gapY
    return {
      x: sx,
      y: sy,
      sx,
      sy,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      r: 3.1 + (i % 3) * 0.35
    }
  })
}


const STATES = [
  { hi: 'ठोस', en: 'solid', fill: '#1f5f4b', tint: '#eaf2ee' },
  { hi: 'द्रव', en: 'liquid', fill: '#2f7f63', tint: '#e4f0ea' },
  { hi: 'गैस', en: 'gas', fill: '#b65c3a', tint: '#fbeee7' }
]

const LAYOUT = [
  [[46, 44], [58, 44], [70, 44], [46, 56], [58, 56], [70, 56], [46, 68], [58, 68], [70, 68]],
  [[40, 40], [58, 48], [44, 60], [64, 66], [78, 52], [52, 74]],
  [[34, 38], [62, 34], [80, 52], [44, 60], [70, 70], [30, 66]]
]

function Triptych() {
  return (
    <div className="triptych" aria-hidden="true">
      {STATES.map((st, i) => (
        <figure key={st.hi}>
          <svg viewBox="0 0 116 108">
            <circle cx="58" cy="52" r="46" fill={st.tint} />
            {LAYOUT[i].map(([x, y], j) => (
              <circle key={j} cx={x + 2} cy={y} r="4.2" fill={st.fill} />
            ))}
          </svg>
          <figcaption>
            <b lang="hi">{st.hi}</b>
            <span lang="en">{st.en}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}

export default function ParticleLab({ t }) {
  const [temp, setTemp] = useState(18)
  const dots = useRef([])
  const svg = useRef(null)
  const tempRef = useRef(temp)
  const frame = useRef(0)
  const visible = useRef(false)
  const particles = useRef(makeParticles())

  tempRef.current = temp

  const phase = temp < SOLID_UNTIL ? 'solid' : temp < GAS_FROM ? 'liquid' : 'gas'

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const node = svg.current
    if (!node || reduced) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible.current = entry.isIntersecting
        if (entry.isIntersecting && !frame.current) frame.current = requestAnimationFrame(step)
      },
      { threshold: 0.15 }
    )
    observer.observe(node)

    const onHide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', onHide)

    function stop() {
      if (frame.current) cancelAnimationFrame(frame.current)
      frame.current = 0
    }

    function step() {
      frame.current = 0
      if (!visible.current || document.hidden) return
      const heat = tempRef.current / 100
      const now = tempRef.current
      const mode = now < SOLID_UNTIL ? 'solid' : now < GAS_FROM ? 'liquid' : 'gas'
      const list = particles.current

      for (let i = 0; i < list.length; i++) {
        const p = list[i]

        if (mode === 'solid') {
          // a lattice that only shivers, and shivers harder as it warms
          const shake = 0.25 + heat * 1.1
          p.x += (p.sx - p.x) * 0.16 + (Math.random() - 0.5) * shake
          p.y += (p.sy - p.y) * 0.16 + (Math.random() - 0.5) * shake
        } else if (mode === 'liquid') {
          // a crowd that slides: pulled down, pushed around, kept inside the lower half
          p.vy += 0.05
          p.vx += (Math.random() - 0.5) * 0.35
          p.vy += (Math.random() - 0.5) * 0.2
          p.vx *= 0.985
          p.vy *= 0.985
          p.x += p.vx
          p.y += p.vy
          const floor = H - 24
          const ceiling = H * 0.42
          if (p.y > floor) { p.y = floor; p.vy *= -0.35 }
          if (p.y < ceiling) { p.y = ceiling; p.vy = Math.abs(p.vy) * 0.4 }
        } else {
          // gas: fast, everywhere, bouncing off the walls
          const kick = 0.35 + heat * 0.5
          p.vx += (Math.random() - 0.5) * kick
          p.vy += (Math.random() - 0.5) * kick
          const cap = 1.1 + heat * 2.6
          const speed = Math.hypot(p.vx, p.vy) || 1
          if (speed > cap) { p.vx = (p.vx / speed) * cap; p.vy = (p.vy / speed) * cap }
          p.x += p.vx
          p.y += p.vy
        }

        if (p.x < 10) { p.x = 10; p.vx = Math.abs(p.vx) }
        if (p.x > W - 10) { p.x = W - 10; p.vx = -Math.abs(p.vx) }
        if (p.y < 10) { p.y = 10; p.vy = Math.abs(p.vy) }
        if (p.y > H - 10) { p.y = H - 10; p.vy = -Math.abs(p.vy) }

        const el = dots.current[i]
        if (el) {
          el.setAttribute('cx', p.x.toFixed(1))
          el.setAttribute('cy', p.y.toFixed(1))
        }
      }

      frame.current = requestAnimationFrame(step)
    }

    frame.current = requestAnimationFrame(step)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onHide)
      stop()
    }
  }, [])

  const label = phase === 'solid' ? t('stateSolid') : phase === 'liquid' ? t('stateLiquid') : t('stateGas')
  const desc = phase === 'solid' ? t('simSolid') : phase === 'liquid' ? t('simLiquid') : t('simGas')

  return (
    <section className="lab">
      <Triptych />
      <div className="lab-head">
        <div>
          <p className="eyebrow">{t('simEyebrow')}</p>
          <h2>{t('simTitle')}</h2>
        </div>
        <span className={`statechip ${phase}`} aria-live="polite">{label}</span>
      </div>

      <svg
        ref={svg}
        className="labsvg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${t('simTitle')}: ${label}`}
      >
        <defs>
          <linearGradient id="lab-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--lab-a)" />
            <stop offset="100%" stopColor="var(--lab-b)" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={W} height={H} rx="18" fill="url(#lab-bg)" />
        {particles.current.map((p, i) => (
          <circle
            key={i}
            ref={(el) => { dots.current[i] = el }}
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill={phase === 'solid' ? 'var(--lab-solid)' : phase === 'liquid' ? 'var(--lab-liquid)' : 'var(--lab-gas)'}
            opacity="0.9"
          />
        ))}
      </svg>

      <p className="labdesc" aria-live="polite">{desc}</p>

      <label className="labslider">
        <span className="sr-only">{t('simTemp')}</span>
        <span className="labend">{t('simCold')}</span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={temp}
          onChange={(e) => setTemp(Number(e.target.value))}
          aria-valuetext={`${label}, ${temp}`}
        />
        <span className="labend">{t('simHot')}</span>
      </label>
    </section>
  )
}
