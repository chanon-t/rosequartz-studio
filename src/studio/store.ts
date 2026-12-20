// Small persisted studio store (no framework). Pages read it with useStudio().
import { useSyncExternalStore } from 'react'
import { DEFAULT_LIGHT, type LightSettings } from '../engine/types.ts'
import { DEFAULT_SESSION, sanitizeSession, type SessionConfig } from './session.ts'

export interface StudioState {
  session: SessionConfig
  /** Avatar light and plain-stage background used by Characters, Scenes and Live. */
  light: LightSettings
  navCollapsed: boolean
  /** Live Studio: the TikTok account to listen to (as typed; normalized on start). */
  tiktokUsername: string
}

export const STUDIO_KEY = 'rosequartz.studio.v1'

const clampNum = (v: unknown, min: number, max: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d

function read(): StudioState {
  let raw: Partial<StudioState> = {}
  try {
    raw = JSON.parse(globalThis.localStorage?.getItem(STUDIO_KEY) ?? '{}') as Partial<StudioState>
  } catch {
    /* defaults */
  }
  const l = (raw.light ?? {}) as Partial<LightSettings>
  return {
    session: sanitizeSession(raw.session ?? DEFAULT_SESSION),
    light: {
      theme: Math.round(clampNum(l.theme, 0, 5, DEFAULT_LIGHT.theme)),
      brightness: clampNum(l.brightness, 30, 160, DEFAULT_LIGHT.brightness),
      angle: clampNum(l.angle, -140, 140, DEFAULT_LIGHT.angle),
    },
    navCollapsed: raw.navCollapsed === true,
    tiktokUsername: typeof raw.tiktokUsername === 'string' ? raw.tiktokUsername.slice(0, 40) : '',
  }
}

let state: StudioState = read()
const listeners = new Set<() => void>()

export const studio = {
  get: (): StudioState => state,
  update(patch: Partial<StudioState>): void {
    state = { ...state, ...patch }
    try {
      globalThis.localStorage?.setItem(STUDIO_KEY, JSON.stringify(state))
    } catch {
      /* private mode: keep in memory */
    }
    for (const fn of listeners) fn()
  },
  setSession(patch: Partial<SessionConfig>): void {
    studio.update({ session: { ...state.session, ...patch } })
  },
  setLight(patch: Partial<LightSettings>): void {
    studio.update({ light: { ...state.light, ...patch } })
  },
  reset(): void {
    studio.update({ session: { ...DEFAULT_SESSION }, light: { ...DEFAULT_LIGHT } })
  },
  subscribe(fn: () => void): () => void {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}

export function useStudio(): StudioState {
  return useSyncExternalStore(studio.subscribe, studio.get, studio.get)
}
