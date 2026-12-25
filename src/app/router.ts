// Minimal hash router (no dependency): #/characters, #/live, … and #/output, the broadcast
// output for OBS (rendered without the Studio shell).
import { useSyncExternalStore } from 'react'
import { isOfflineBuild } from '../engine/assets.ts'

export const ROUTES = ['characters', 'scenes', 'episodes', 'playground', 'live', 'studio', 'history', 'settings', 'output', 'story'] as const
export type Route = (typeof ROUTES)[number]
/** Live Simulation needs the backend; the portable offline export opens the Playground. */
export const DEFAULT_ROUTE: Route = isOfflineBuild() ? 'playground' : 'live'

const parse = (): Route => {
  const id = (globalThis.location?.hash ?? '').replace(/^#\/?/, '').split(/[?/]/)[0] as Route
  return ROUTES.includes(id) ? id : DEFAULT_ROUTE
}

/** A page can ask before the user leaves it (e.g. a running simulation). Return a message to ask. */
let leaveGuard: (() => string | null) | null = null
export function setLeaveGuard(fn: (() => string | null) | null): void {
  leaveGuard = fn
}

export function navigate(route: Route): void {
  if (route === parse()) return
  const msg = leaveGuard?.()
  if (msg && !globalThis.confirm(msg)) return
  globalThis.location.hash = '#/' + route
}

const subscribe = (fn: () => void) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}

export const useRoute = (): Route => useSyncExternalStore(subscribe, parse, () => DEFAULT_ROUTE)
