// Locally imported VRMA files: binary data in IndexedDB (never localStorage),
// small playback preferences in localStorage. Nothing leaves the browser.
import type { AnimationMeta } from '../../engine/animation/types.ts'
import { loadVrma, type VrmaInfo } from '../../engine/animation/vrma.ts'
import { cached, type LibraryEntry } from './index.ts'

const DB = 'rosequartz-studio'
const STORE = 'animations'
export const MAX_VRMA_BYTES = 64 * 1024 * 1024

interface StoredAnimation {
  meta: AnimationMeta
  fileName: string
  bytes: ArrayBuffer
  importedAt: number
}

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(Error('IndexedDB unavailable'))
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'meta.id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  try {
    return await new Promise<T>((resolve, reject) => {
      const r = fn(d.transaction(STORE, mode).objectStore(STORE))
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  } finally {
    d.close()
  }
}

function entry(rec: StoredAnimation): LibraryEntry {
  return {
    meta: rec.meta,
    origin: 'imported',
    playable: true,
    load: () => cached(rec.meta.id, async () => (await loadVrma(rec.bytes)).clip),
  }
}

export async function listImported(): Promise<LibraryEntry[]> {
  try {
    const all = await tx<StoredAnimation[]>('readonly', (s) => s.getAll() as IDBRequest<StoredAnimation[]>)
    return all.sort((a, b) => a.importedAt - b.importedAt).map(entry)
  } catch {
    return []
  }
}

/**
 * Validate a .vrma file and keep it in this browser. Returns the library entry and
 * whether it was stored persistently (false = this tab only).
 */
export async function importVrma(file: File): Promise<{ entry: LibraryEntry; info: VrmaInfo; stored: boolean }> {
  if (file.size > MAX_VRMA_BYTES) throw Error('File is larger than 64 MB.')
  const bytes = await file.arrayBuffer()
  const { clip, info } = await loadVrma(bytes.slice(0))
  const base = file.name.replace(/\.(vrma|glb)$/i, '')
  const rec: StoredAnimation = {
    meta: {
      id: 'imported.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: base.slice(0, 60) || 'Imported animation',
      description: `Imported from ${file.name}${info.ignored.length ? ' · ignored: ' + info.ignored.join(', ') : ''}`,
      category: 'Imported',
      duration: clip.duration,
      source: 'vrma',
      loop: false,
      speed: 1,
      tags: ['vrma', 'imported'],
      status: 'ready',
      fade: 0.25,
    },
    fileName: file.name,
    bytes,
    importedAt: Date.now(),
  }
  let stored = true
  try {
    await tx('readwrite', (s) => s.put(rec))
  } catch {
    stored = false
  }
  const e = entry(rec)
  void cached(rec.meta.id, async () => clip)
  return { entry: e, info, stored }
}

export async function deleteImported(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id))
}

// ---- playback preferences (loop/speed per animation) ----
const PREFS = 'rosequartz.animations.v1'
export interface AnimationPrefs {
  selected?: string
  items: Record<string, { loop: boolean; speed: number }>
}
export function loadPrefs(): AnimationPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) || '{}') as AnimationPrefs
    return { selected: typeof p.selected === 'string' ? p.selected : undefined, items: p.items && typeof p.items === 'object' ? p.items : {} }
  } catch {
    return { items: {} }
  }
}
export function savePrefs(p: AnimationPrefs): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p))
  } catch {
    /* tab-only */
  }
}
