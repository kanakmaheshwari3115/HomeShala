import { allByProfile } from './db.js'

// Real numbers only, for the chapter currently open: what is actually in this
// device's database for this profile and this chapter.
const ofChapter = (row, chapterId) => (row.chapterId || 'ch01') === chapterId

export async function loadStats(pack, profileId, chapterId = 'ch01') {
  const [asks, practice, quiz] = await Promise.all([
    allByProfile('asklogs', profileId).catch(() => []),
    allByProfile('practice', profileId).catch(() => []),
    allByProfile('quizlogs', profileId).catch(() => [])
  ])
  const asksHere = asks.filter((r) => ofChapter(r, chapterId))
  const practiceHere = practice.filter((r) => ofChapter(r, chapterId))
  const quizHere = quiz.filter((r) => ofChapter(r, chapterId))
  const best = (mode) => {
    const rows = quizHere.filter((r) => r.mode === mode && r.total)
    return rows.length ? Math.max(...rows.map((r) => r.score / r.total)) : null
  }
  return {
    asks: asksHere.length,
    practiceDone: new Set(practiceHere.map((p) => p.qid)).size,
    practiceTotal: pack.practice.length,
    bestPre: best('pre'),
    bestPost: best('post')
  }
}

export const ping = () => window.dispatchEvent(new Event('hs-stats'))
