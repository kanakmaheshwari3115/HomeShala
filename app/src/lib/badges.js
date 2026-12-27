// Four badges, each earned by something the student actually did.
export const BADGES = [
  {
    key: 'first-read',
    hi: 'पहला भाग',
    en: 'First part read',
    test: (s) => s.sectionsRead >= 1
  },
  {
    key: 'three-asks',
    hi: 'तीन सवाल',
    en: 'Three doubts asked',
    test: (s) => s.asks >= 3
  },
  {
    key: 'all-practice',
    hi: 'पूरा अभ्यास',
    en: 'All practice done',
    test: (s) => s.practiceTotal > 0 && s.practiceDone >= s.practiceTotal
  },
  {
    key: 'better-after',
    hi: 'बेहतर नतीजा',
    en: 'Better in the after test',
    test: (s) => s.bestPre !== null && s.bestPost !== null && s.bestPost > s.bestPre
  }
]

export function earnedBadges(stats) {
  return BADGES.filter((b) => {
    try { return b.test(stats) } catch { return false }
  })
}
