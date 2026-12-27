// Small IndexedDB wrapper. Everything the student does stays on this device.

const DB_NAME = 'homeshala'
const DB_VERSION = 2
const STORES = {
  profiles: { keyPath: 'id' },
  progress: { keyPath: 'id' },
  quizlogs: { keyPath: 'id' },
  asklogs: { keyPath: 'id' },
  practice: { keyPath: 'id' },
  settings: { keyPath: 'profileId' }
}

let dbPromise = null

export function openDB() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const [name, opts] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, opts)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

async function tx(store, mode, fn) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode)
    const s = t.objectStore(store)
    let out
    try { out = fn(s) } catch (e) { reject(e); return }
    // A request's result is the stored value. A missing key leaves result
    // undefined, so check the shape of the request, not the value.
    t.oncomplete = () => {
      if (out && typeof out === 'object' && 'result' in out) resolve(out.result)
      else resolve(out)
    }
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

export const put = (store, value) => tx(store, 'readwrite', (s) => s.put(value))
export const get = (store, key) => tx(store, 'readonly', (s) => s.get(key))
export const all = (store) => tx(store, 'readonly', (s) => s.getAll())

export async function allByProfile(store, profileId) {
  const rows = await all(store)
  return rows.filter((r) => r.profileId === profileId)
}
