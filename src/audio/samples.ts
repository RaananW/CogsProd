/**
 * Sample files live in IndexedDB, so they are still there after a reload.
 * The database keeps the app's first name, CogsProd, so the sounds people added under it are still found.
 */
const DB = 'cogsprod'
const STORE = 'samples'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveSample(id: string, data: ArrayBuffer): Promise<void> {
  const db = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(data, id)
      tx.oncomplete = () => {
        // Ask the browser not to clear the file away when it runs short of room.
        void navigator.storage?.persist?.().catch(() => {})
        resolve()
      }
      tx.onabort = tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Throw away the sound files that no song needs any more. */
export async function forgetSamplesExcept(keep: Set<string>): Promise<void> {
  const db = await open()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const request = store.getAllKeys()
      request.onsuccess = () => {
        for (const key of request.result) if (!keep.has(String(key))) store.delete(key)
      }
      tx.oncomplete = () => resolve()
      tx.onabort = tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function loadSample(id: string): Promise<ArrayBuffer | undefined> {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(id)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}
