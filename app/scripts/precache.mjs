// Writes dist/precache-manifest.json: every file the service worker should
// hold, so the installed app opens with no network at all.
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const dist = new URL('../../docs/', import.meta.url).pathname
const skip = new Set(['sw.js', 'precache-manifest.json'])
const files = []

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full)
    else {
      const rel = relative(dist, full).split('\\').join('/')
      if (!skip.has(rel)) files.push('./' + rel)
    }
  }
}

walk(dist)
files.sort()
writeFileSync(join(dist, 'precache-manifest.json'), JSON.stringify(files, null, 1))
const bytes = files.reduce((n, f) => n + statSync(join(dist, f)).size, 0)
console.log(`precache: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`)
