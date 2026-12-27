// मीत, the guide: a small round bird with a body, wings and feet.
// Hand-drawn plain SVG, no icon set and no image file, so it stays crisp and
// costs about a kilobyte.
export default function Mascot({ className = '' }) {
  return (
    <svg className={`mascot ${className}`} viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <ellipse cx="48" cy="89" rx="20" ry="3.4" fill="rgba(0,0,0,.18)" />

      {/* feet */}
      <path d="M40 82l-5 4M40 82l5 4M56 82l-5 4M56 82l5 4"
        stroke="#b65c3a" strokeWidth="3" strokeLinecap="round" fill="none" />

      {/* body */}
      <ellipse cx="48" cy="62" rx="21" ry="21" fill="#fff6e8" />
      {/* wings */}
      <path d="M28 58c-5 2-7 8-5 13 4 0 8-3 9-7z" fill="#f2ddc2" />
      <path d="M68 58c5 2 7 8 5 13-4 0-8-3-9-7z" fill="#f2ddc2" />

      {/* head */}
      <circle cx="48" cy="38" r="22" fill="#fff6e8" />
      <path d="M47 18c0-6 5-10 11-10-1 6-5 10-11 10z" fill="#2f7f63" />
      <path d="M47 19v-6" stroke="#2f7f63" strokeWidth="2.6" strokeLinecap="round" />

      <g className="mascot-eyes">
        <circle cx="40" cy="36" r="3.8" fill="#1a1714" />
        <circle cx="56" cy="36" r="3.8" fill="#1a1714" />
        <circle cx="41.3" cy="34.7" r="1.2" fill="#fff" />
        <circle cx="57.3" cy="34.7" r="1.2" fill="#fff" />
      </g>

      <path d="M44 43h8l-4 5.5z" fill="#b65c3a" />
      <path d="M42 54c4 3.4 8 3.4 12 0" stroke="#1a1714" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="32" cy="45" r="3.8" fill="#f6c9a8" opacity=".7" />
      <circle cx="64" cy="45" r="3.8" fill="#f6c9a8" opacity=".7" />
    </svg>
  )
}
