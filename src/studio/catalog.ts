// Backend catalog: health, characters (with visual profiles and voices) and scenes. Loaded
// once per tab and shared by every page; pages call refresh() after edits or reconnects.
import { useEffect, useSyncExternalStore } from 'react'
import { api, ApiError, errorMessage } from '../api/client.ts'
import type { Character, Health, Scene } from '../api/types.ts'

export interface CatalogState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** Operator-facing error (never includes credentials). */
  error: string
  /** The backend could not be reached at all (vs. answered with an error). */
  disconnected: boolean
  health: Health | null
  characters: Character[]
  scenes: Scene[]
}

let state: CatalogState = { status: 'idle', error: '', disconnected: false, health: null, characters: [], scenes: [] }
const listeners = new Set<() => void>()
let inflight: Promise<void> | null = null

function set(patch: Partial<CatalogState>): void {
  state = { ...state, ...patch }
  for (const fn of listeners) fn()
}

export const catalog = {
  get: (): CatalogState => state,
  subscribe(fn: () => void): () => void {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  /** Load (or reload) health, characters and scenes. Concurrent calls share one request. */
  refresh(): Promise<void> {
    inflight ??= (async () => {
      set({ status: state.status === 'ready' ? 'ready' : 'loading' })
      try {
        const [health, characters, scenes] = await Promise.all([api.health(), api.characters(), api.scenes()])
        set({ status: 'ready', error: '', disconnected: false, health, characters, scenes })
      } catch (e) {
        set({ status: 'error', error: errorMessage(e), disconnected: e instanceof ApiError && e.disconnected })
      } finally {
        inflight = null
      }
    })()
    return inflight
  },
  /** Load once if nothing is loaded yet. */
  ensure(): void {
    if (state.status === 'idle' || state.status === 'error') void catalog.refresh()
  },
  /** Replace one character after a successful save. */
  putCharacter(c: Character): void {
    set({ characters: state.characters.map((x) => (x._id === c._id ? c : x)) })
  },
}

/** The shared catalog; triggers the first load. */
export function useCatalog(): CatalogState {
  useEffect(() => catalog.ensure(), [])
  return useSyncExternalStore(catalog.subscribe, catalog.get, catalog.get)
}

export const findCharacter = (list: readonly Character[], id: string): Character | undefined =>
  list.find((c) => c._id === id || c.slug === id)
