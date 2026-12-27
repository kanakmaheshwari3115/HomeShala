import { useEffect, useRef, useState } from 'react'
import { splitByTerms } from '../lib/terms.js'

// A paragraph of Hindi text where glossary terms are tappable. The definition opens
// in a small card anchored to the word, inside the paragraph, so it scrolls with the
// text instead of floating away from it.
const WIDTH = 250

export default function Tappable({ text, terms, chapterId = 'ch01', t }) {
  const wrap = useRef(null)
  const lastTerm = useRef(null)
  const [open, setOpen] = useState(null)

  useEffect(() => { setOpen(null) }, [text])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(null)
        if (lastTerm.current) lastTerm.current.focus()
      }
    }
    const onDown = (e) => {
      if (wrap.current && !wrap.current.contains(e.target)) setOpen(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  function show(e, term) {
    e.stopPropagation()
    lastTerm.current = e.currentTarget
    if (open && open.term.id === term.id) {
      setOpen(null)
      return
    }
    const box = wrap.current.getBoundingClientRect()
    const word = e.currentTarget.getBoundingClientRect()
    const left = Math.max(0, Math.min(
      word.left - box.left + word.width / 2 - WIDTH / 2,
      box.width - WIDTH
    ))
    setOpen({ term, left, top: word.bottom - box.top + 6 })
  }

  const parts = splitByTerms(text, terms)

  return (
    <span className="prosewrap" ref={wrap}>
      {parts.map((part, i) => (
        part.term ? (
          <button
            key={i}
            type="button"
            className="term"
            aria-expanded={open ? open.term.id === part.term.id : false}
            onClick={(e) => show(e, part.term)}
          >
            {part.text}
          </button>
        ) : (
          <span key={i}>{part.text}</span>
        )
      ))}

      {open && (
        <span
          className="termpop"
          role="group"
          aria-label={`${open.term.term_hi} — ${open.term.term_en}`}
          style={{ left: open.left, top: open.top, width: WIDTH }}
        >
          <span className="termpop-head">
            <b lang="hi">{open.term.term_hi}</b>
            <button
              type="button"
              className="termpop-x"
              aria-label={t('close')}
              onClick={() => {
                setOpen(null)
                if (lastTerm.current) lastTerm.current.focus()
              }}
            >✕</button>
          </span>
          <span className="termpop-en" lang="en">
            {open.term.term_en} · {open.term.term_roman}
          </span>
          <span className="termpop-def" lang="hi">{open.term.definition_hi}</span>
          {open.term.audio && (
            <span className="termpop-play">
              <audio id="term-audio" src={`./packs/${chapterId}/${open.term.audio}`} preload="none" />
              <button
                type="button"
                className="btn ghost"
                onClick={() => document.getElementById('term-audio').play()}
              >▶ {t('playTerm')}</button>
            </span>
          )}
        </span>
      )}
    </span>
  )
}
