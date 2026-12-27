// Reading streak, computed from days this app was actually opened on this device.
// Nothing is invented: the list starts empty and only ever holds real dates.
const KEY = 'hs-days'

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
}

export function touchDay() {
  const days = load()
  const t = today()
  if (!days.includes(t)) {
    days.push(t)
    localStorage.setItem(KEY, JSON.stringify(days.slice(-120)))
  }
  return days
}

export function streakDays() {
  const days = new Set(load())
  const d = new Date()
  if (!days.has(today())) d.setDate(d.getDate() - 1)
  let n = 0
  for (;;) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (!days.has(k)) break
    n += 1
    d.setDate(d.getDate() - 1)
  }
  return n
}
