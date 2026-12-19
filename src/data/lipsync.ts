// Lip sync tuning values (Astra: adjust here). Engine: src/engine/audio/.
import type { ExpressionMouth, LipSyncConfig } from '../engine/audio/types.ts'

export const LIP_SYNC_DEFAULTS: Readonly<LipSyncConfig> = {
  mode: 'vowels',
  sensitivity: 1.0,
  gate: 0.015, // RMS
  fullOpen: 0.18, // RMS
  attack: 45, // ms
  release: 100, // ms
  maxOpen: 0.7,
}

export type LipSyncSlider = Exclude<keyof LipSyncConfig, 'mode'>

/** Slider ranges (also used to sanitize stored values). */
export const LIP_SYNC_RANGES: Record<LipSyncSlider, [min: number, max: number, step: number]> = {
  sensitivity: [0.25, 4, 0.05],
  gate: [0, 0.1, 0.001],
  fullOpen: [0.05, 0.5, 0.005],
  attack: [5, 300, 5],
  release: [20, 600, 5],
  maxOpen: [0.1, 1, 0.01],
}

/**
 * Fraction of each whole-face emotion's own mouth shape kept while speaking (RoseQuartz).
 * Angry and Sad keep their mouth (it is closed) and give room to speech when it opens.
 * Surprised has an open mouth, so speech replaces it; silent gaps then close the mouth.
 * Happy (Fcl_ALL_Joy) and Relaxed (Fcl_ALL_Fun) use the approved smile rules instead.
 */
export const EXPRESSION_MOUTH: Readonly<ExpressionMouth> = {
  Fcl_ALL_Angry: 1,
  Fcl_ALL_Sorrow: 1,
  Fcl_ALL_Surprised: 0,
}

export const LIP_SYNC_KEY = 'rosequartz.lipsync.v1'

export function sanitizeLipSync(input: unknown): LipSyncConfig {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const out = { ...LIP_SYNC_DEFAULTS }
  if (src.mode === 'volume' || src.mode === 'vowels') out.mode = src.mode
  for (const k of Object.keys(LIP_SYNC_RANGES) as LipSyncSlider[]) {
    const v = src[k]
    const [min, max] = LIP_SYNC_RANGES[k]
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(max, Math.max(min, v))
  }
  return out
}

export function loadLipSync(): LipSyncConfig {
  try {
    const raw = localStorage.getItem(LIP_SYNC_KEY)
    return sanitizeLipSync(raw ? (JSON.parse(raw) as { config?: unknown }).config : null)
  } catch {
    return { ...LIP_SYNC_DEFAULTS }
  }
}

export function saveLipSync(config: LipSyncConfig): void {
  try {
    localStorage.setItem(LIP_SYNC_KEY, JSON.stringify({ version: 1, config }))
  } catch {
    // Storage full or blocked: tuning simply is not remembered.
  }
}
