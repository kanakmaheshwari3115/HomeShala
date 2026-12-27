// Small inline SVG icons. Emoji do not render on every device or font stack,
// so the navigation draws its own marks.
const base = {
  width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round',
  'aria-hidden': true, focusable: false
}

export const IconBook = (p) => (
  <svg {...base} {...p}>
    <path d="M12 6.5C10.4 5.2 8.3 4.6 5.5 4.6c-.6 0-1 .4-1 1v11c0 .6.4 1 1 1 2.8 0 4.9.6 6.5 1.9 1.6-1.3 3.7-1.9 6.5-1.9.6 0 1-.4 1-1v-11c0-.6-.4-1-1-1-2.8 0-4.9.6-6.5 1.9Z" />
    <path d="M12 6.5v12" />
  </svg>
)

export const IconChat = (p) => (
  <svg {...base} {...p}>
    <path d="M20 12.5c0 3.6-3.6 6.5-8 6.5-1 0-2-.1-2.9-.4L5 20.5l1.1-3.2C4.8 16.2 4 14.4 4 12.5 4 8.9 7.6 6 12 6s8 2.9 8 6.5Z" />
  </svg>
)

export const IconPencil = (p) => (
  <svg {...base} {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="M15 7l2 2" />
  </svg>
)

export const IconCheck = (p) => (
  <svg {...base} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

export const IconUsers = (p) => (
  <svg {...base} {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
    <path d="M16 5.5a3 3 0 0 1 0 5.6" />
    <path d="M17.5 14.4c1.8.6 3 2.3 3 4.6" />
  </svg>
)

export const IconDownload = (p) => (
  <svg {...base} {...p}>
    <path d="M12 4v10" />
    <path d="M8 11l4 4 4-4" />
    <path d="M5 19h14" />
  </svg>
)

export const IconSound = (p) => (
  <svg {...base} {...p}>
    <path d="M4 10v4h3l4 3.5v-11L7 10H4Z" />
    <path d="M15 9.5a3.5 3.5 0 0 1 0 5" />
    <path d="M17.5 7a7 7 0 0 1 0 10" />
  </svg>
)
