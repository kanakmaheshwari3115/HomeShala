import Mascot from './Mascot.jsx'

// Shown once, when a section is finished. One clear thing: you did it, here is
// what it added up to, and one button to carry on.
export default function Celebrate({ title, pct, badges = [], t, onNext, onHome }) {
  return (
    <div className="celebrate" role="dialog" aria-modal="true" aria-labelledby="cel-title">
      <div className="celebrate-card">
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
        </div>
        <Mascot className="celebrate-mascot" />
        <h2 id="cel-title">{t('celebrateTitle')}</h2>
        <p className="celebrate-line">{t('celebrateLine')}</p>
        <p className="celebrate-sub" lang="hi">{title}</p>
        {badges.length > 0 && (
          <div className="celebrate-badges">
            {badges.map((b) => (
              <span className="badgechip" key={b.key}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3.5l2.6 5.4 5.9.7-4.4 4 1.2 5.8L12 16.6l-5.3 2.8 1.2-5.8-4.4-4 5.9-.7z"
                    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                {b.hi}
              </span>
            ))}
          </div>
        )}

        <div className="celebrate-progress">
          <div className="progressbar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
          <span>{pct}%</span>
        </div>
        <button className="btn wide" onClick={onNext} autoFocus>{t('nextPart')}</button>
        <button className="btn ghost wide" onClick={onHome}>{t('backHome')}</button>
      </div>
    </div>
  )
}
