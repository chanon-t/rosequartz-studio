// Audio lip sync: shared types. Framework-independent.
import type { Weights } from '../expressions.ts'

/** Latest Web Audio FFT frame in decibels. The source reuses its buffer. */
export interface Spectrum {
  bins: Float32Array
  binHz: number
}

/** Anything that can report the current loudness of the audio being spoken (file, future TTS stream…). */
export interface AmplitudeSource {
  /** True while audio is actually playing; analysis is skipped otherwise. */
  readonly playing: boolean
  /** Time-domain RMS of the most recent analysis window (0–1, full scale = 1). */
  rms(): number
  /** Optional for RMS-only sources. Read immediately after rms(). */
  spectrum?(): Spectrum | null
  /** Changes at a discontinuity such as seeking or replacing the file. */
  readonly revision?: number
}

/** Lip sync tuning. Defaults live in src/data/lipsync.ts. */
export interface LipSyncConfig {
  /** Missing on legacy settings and RMS-only callers. */
  mode?: 'volume' | 'vowels'
  /** Multiplier applied after the noise gate (1 = unchanged). */
  sensitivity: number
  /** RMS below this is treated as silence. */
  gate: number
  /** RMS that maps to a fully open mouth (before the maximum clamp). */
  fullOpen: number
  /** Opening time constant, milliseconds. */
  attack: number
  /** Closing time constant, milliseconds. */
  release: number
  /** Upper limit of the mouth weight (0–1). */
  maxOpen: number
}

/**
 * How much of an expression's own mouth shape stays while speaking, per whole-face morph
 * (RoseQuartz `Fcl_ALL_*`). 1 keeps it (and makes room for the vowel), 0 replaces it with
 * the closed mouth. Happy and Relaxed are handled by the approved smile rules in expressions.ts.
 */
export type ExpressionMouth = Record<string, number>

/**
 * Runtime mouth layer consumed by the Viewer's frame pipeline. The viewer calls `update`
 * once per frame and, while `active`, passes the current expression weights through `apply`.
 * It never stores the result, so the user's expression state is never modified.
 */
export interface MouthLayer {
  /** True while the layer owns the mouth; the viewer renders every frame meanwhile. */
  readonly active: boolean
  update(dt: number): void
  /** Expression weights with the mouth applied, and the Happy smile opening to use. */
  apply(weights: Weights, rose: boolean): { weights: Weights; opening: number }
}
