import { allByProfile } from './db.js'

// Real numbers only: what is actually in this device's database for this profile.
export async function loadStats(pack, profileId) {
  const [asks, practice, quiz] = await Promise.all([
    allByProfile('asklogs', profileId).catch(() => []),
    allByProfile('practice', profileId).catch(() => []),
    allByProfile('quizlogs', profileId).catch(() => [])
  ])
  const best = (mode) => {
    const rows = quiz.filter((r) => r.mode === mode && r.total)
    return rows.length ? Math.max(...rows.map((r) => r.score / r.total)) : null
  }
  return {
    asks: asks.length,
    practiceDone: new Set(practice.map((p) => p.qid)).size,
    practiceTotal: pack.practice.length,
    bestPre: best('pre'),
    bestPost: best('post')
  }
}

export const ping = () => window.dispatchEvent(new Event('hs-stats'))
