// HomeShala service worker.
// Installs the app and the whole chapter pack (text + audio) once, then serves
// everything from the cache. After the first load over Wi-Fi there is no
// network call at all, which is the point of the project.
const VERSION = 'homeshala-v1'
const SHELL = `${VERSION}-shell`
const PACK = `${VERSION}-pack`

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL)
    // precache-manifest.json is written by scripts/precache.mjs at build time
    try {
      const res = await fetch('./precache-manifest.json', { cache: 'no-store' })
      if (res.ok) {
        const files = await res.json()
        await shell.addAll(files.map((f) => new URL(f, self.registration.scope).toString()))
      } else {
        await shell.addAll(['./', './index.html'])
      }
    } catch (e) {
      await shell.addAll(['./', './index.html'])
    }
    // the chapter pack is small enough to take in one go
    const pack = await caches.open(PACK)
    try {
      const res = await fetch('./packs/ch01/pack.json', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.clone().json()
        await pack.put(new URL('./packs/ch01/pack.json', self.registration.scope).toString(), res)
        const audio = []
        for (const s of data.sections || []) {
          for (const lvl of Object.values(s.levels || {})) {
            if (lvl.audio) audio.push(new URL(`./packs/ch01/${lvl.audio}`, self.registration.scope).toString())
          }
        }
        await Promise.all(audio.map(async (u) => {
          try { await pack.add(new Request(u, { cache: 'reload' })) } catch (e) { /* keep going */ }
        }))
      }
    } catch (e) { /* pack can also arrive on first online visit */ }
    self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  event.respondWith((async () => {
    const cacheFirst = req.destination === 'audio' || url.pathname.endsWith('.mp3')
    const cached = await caches.match(req, { ignoreSearch: true })
    if (cacheFirst && cached) return cached
    if (cached) {
      // refresh in the background, answer from cache now
      event.waitUntil(fetch(req).then((r) => r.ok && caches.open(SHELL).then((c) => c.put(req, r.clone()))).catch(() => {}))
      return cached
    }
    try {
      const res = await fetch(req)
      if (res.ok && (res.type === 'basic' || res.type === 'default')) {
        const c = await caches.open(url.pathname.includes('/packs/') ? PACK : SHELL)
        c.put(req, res.clone())
      }
      return res
    } catch (e) {
      if (req.mode === 'navigate') {
        const shell = await caches.open(SHELL)
        const index = await shell.match('./index.html', { ignoreSearch: true })
        if (index) return index
      }
      throw e
    }
  })())
})
