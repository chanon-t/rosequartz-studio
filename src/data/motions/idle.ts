// Living Idle tuning: profiles, JSON import/export and local persistence.
// These numbers are an experimental first pass for Astra to refine. The engine
// (src/engine/motion) contains no RoseQuartz-specific values.
import type { IdleConfig, Interval } from '../../engine/motion/types.ts'

export type IdleProfileId = 'calm' | 'friendly' | 'attentive'

/** Upper clamp for imported numbers. */
const MAX = 100

/** Calm: the reference profile. Slow breathing, rare weight shifts, quiet hands. */
const calm: IdleConfig = {
  seed: 1,
  speed: 1,
  intensity: 1,
  breathing: { intensity: 1, rate: 13, rateVariation: 0.15, chest: 0.018, spine: 0.007, shoulders: 0.012, neckCompensation: 0.85 },
  sway: { intensity: 1, hipsRoll: 0.011, hipsYaw: 0.014, spineCounter: 0.7, drift: 0.006, driftFrequency: 0.07, shiftInterval: [7, 15], shiftSmoothing: 1.6 },
  head: { intensity: 1, drift: 0.022, driftFrequency: 0.09, tiltInterval: [4, 9], tiltYaw: 0.06, tiltPitch: 0.03, tiltRoll: 0.035, smoothing: 0.95, neckShare: 0.4, followGaze: 0.22 },
  arms: { intensity: 1, shoulder: 0.012, upperArm: 0.02, lowerArm: 0.03, frequency: 0.11 },
  hands: { intensity: 1, wrist: 0.04, curl: 0.17, curlSpread: 0.05, fingerNoise: 0.05, thumb: 0.12, frequency: 0.15 },
  gaze: { auto: true, saccadeInterval: [0.8, 2.6], saccadeSize: 0.025, glanceInterval: [6, 13], glanceHold: [0.8, 2.2], glanceX: 0.22, glanceY: 0.1, glanceBlinkChance: 0.35 },
  blink: { interval: [2.8, 6.65], doubleChance: 0.08 },
  physics: { springs: true },
}

const merge = (base: IdleConfig, patch: DeepPartial<IdleConfig>): IdleConfig => sanitizeIdle(patch, base)

export const IDLE_PROFILES: Record<IdleProfileId, { label: string; config: IdleConfig }> = {
  calm: { label: 'Calm', config: calm },
  /** Friendly: a little livelier, warmer head tilts, more frequent glances. */
  friendly: {
    label: 'Friendly',
    config: merge(calm, {
      speed: 1.08,
      intensity: 1.1,
      breathing: { rate: 15 },
      sway: { hipsRoll: 0.014, shiftInterval: [5, 11] },
      head: { drift: 0.028, tiltInterval: [3, 7], tiltRoll: 0.06, tiltYaw: 0.07 },
      hands: { curl: 0.15, fingerNoise: 0.07 },
      gaze: { glanceInterval: [4, 9], glanceX: 0.26 },
      blink: { doubleChance: 0.12 },
    }),
  },
  /** Attentive: steadier body and head, quicker small saccades, fewer glances away. */
  attentive: {
    label: 'Attentive',
    config: merge(calm, {
      intensity: 0.85,
      sway: { hipsRoll: 0.007, hipsYaw: 0.009, shiftInterval: [9, 18] },
      head: { drift: 0.014, tiltInterval: [5, 11], tiltYaw: 0.04, tiltPitch: 0.025, tiltRoll: 0.025, followGaze: 0.15 },
      arms: { upperArm: 0.014 },
      gaze: { saccadeInterval: [0.6, 1.8], saccadeSize: 0.018, glanceInterval: [9, 17], glanceX: 0.14, glanceY: 0.07 },
      blink: { interval: [3.2, 7.5] },
    }),
  },
}

export const DEFAULT_IDLE_PROFILE: IdleProfileId = 'calm'
export const cloneIdle = (c: IdleConfig): IdleConfig => structuredClone(c)

type DeepPartial<T> = { [K in keyof T]?: T[K] extends Interval ? Interval : T[K] extends object ? DeepPartial<T[K]> : T[K] }

/**
 * Merge untrusted input over a base config: unknown keys are dropped, numbers must be
 * finite and are clamped to [0, 100] (seed: any integer), intervals become sorted pairs.
 */
export function sanitizeIdle(input: unknown, base: IdleConfig = calm): IdleConfig {
  const walk = (src: unknown, ref: unknown): unknown => {
    if (Array.isArray(ref)) {
      if (!Array.isArray(src) || src.length !== 2 || !src.every((v) => typeof v === 'number' && Number.isFinite(v))) return [...ref]
      const [a, b] = (src as number[]).map((v) => Math.min(MAX, Math.max(0, v))) as [number, number]
      return [Math.min(a, b), Math.max(a, b)]
    }
    if (typeof ref === 'boolean') return typeof src === 'boolean' ? src : ref
    if (typeof ref === 'number') return typeof src === 'number' && Number.isFinite(src) ? Math.min(MAX, Math.max(0, src)) : ref
    if (ref && typeof ref === 'object') {
      const out: Record<string, unknown> = {}
      const s = src && typeof src === 'object' && !Array.isArray(src) ? (src as Record<string, unknown>) : {}
      for (const k of Object.keys(ref)) out[k] = walk(Object.hasOwn(s, k) ? s[k] : undefined, (ref as Record<string, unknown>)[k])
      return out
    }
    return ref
  }
  const out = walk(input, base) as IdleConfig
  const seed = (input as { seed?: unknown } | null)?.seed
  out.seed = typeof seed === 'number' && Number.isFinite(seed) ? Math.trunc(seed) : base.seed
  return out
}

export const IDLE_FORMAT = 'rosequartz.idle-motion'
export const IDLE_VERSION = 1

export const exportIdleJson = (profile: string, config: IdleConfig): string =>
  JSON.stringify({ format: IDLE_FORMAT, version: IDLE_VERSION, profile, config }, null, 2)

/** Parse an exported file. Accepts the wrapped format or a bare config object. */
export function parseIdleJson(text: string): { profile: string; config: IdleConfig } {
  const obj = JSON.parse(text) as Record<string, unknown> | null
  if (!obj || typeof obj !== 'object') throw Error('Invalid file')
  if (obj.format !== undefined && (obj.format !== IDLE_FORMAT || obj.version !== IDLE_VERSION)) throw Error('Unsupported file')
  const cfg = obj.format ? obj.config : obj
  if (!cfg || typeof cfg !== 'object') throw Error('Invalid file')
  return { profile: typeof obj.profile === 'string' ? obj.profile.slice(0, 40) : 'custom', config: sanitizeIdle(cfg) }
}

const STORE_KEY = 'rosequartz.motion.v1'

export interface StoredIdle {
  profile: IdleProfileId | 'custom'
  config: IdleConfig
}

export function loadIdle(): StoredIdle {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY)
    if (raw) {
      const obj = JSON.parse(raw) as { profile?: unknown; config?: unknown }
      const profile = typeof obj.profile === 'string' && (obj.profile in IDLE_PROFILES || obj.profile === 'custom') ? (obj.profile as StoredIdle['profile']) : 'custom'
      return { profile, config: sanitizeIdle(obj.config) }
    }
  } catch {
    /* fall back to the default profile */
  }
  return { profile: DEFAULT_IDLE_PROFILE, config: cloneIdle(IDLE_PROFILES[DEFAULT_IDLE_PROFILE].config) }
}

export function saveIdle(s: StoredIdle): void {
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable: settings last for this tab */
  }
}
