// A spectral heuristic for animation. One spectrum
// per voiced frame. No transcript, look-ahead, trained model or second audio graph.
import { clamp } from '../expressions.ts'
import type { Spectrum } from './types.ts'

/** UI and mixer order. Keys are the VRM expression presets for A, E, I, O, U. */
export const VOWELS = ['aa', 'ee', 'ih', 'oh', 'ou'] as const
export type VowelMix = [number, number, number, number, number]
export const OPEN_A: Readonly<VowelMix> = [1, 0, 0, 0, 0]

function ramp(db: number, low: number, high: number): number {
  const t = clamp((db - low) / (high - low))
  return t * t * (3 - 2 * t)
}

/** Add linear power, with pre-emphasis to keep the fundamental from dominating. */
function band({ bins, binHz }: Spectrum, low: number, high: number): number {
  let power = 0
  const end = Math.min(bins.length, Math.ceil(high / binHz))
  for (let i = Math.ceil(low / binHz); i < end; i++) {
    const khz = i * binHz / 1000
    power += 10 ** (bins[i]! / 10) * (khz * khz + 0.01)
  }
  return 10 * Math.log10(power + 1e-14)
}

/** Write a unit-sum mix. Leave the previous shape alone for weak or hissy frames. */
export function estimateVowels(s: Spectrum, out: VowelMix): boolean {
  if (!(s.binHz > 0) || s.bins.length * s.binHz < 3250) return false
  const low = band(s, 120, 420)
  const lowMid = band(s, 420, 710)
  const mid = band(s, 710, 1020)
  const upperMid = band(s, 1020, 1520)
  const central = band(s, 1520, 2150)
  const high = band(s, 2150, 3250)
  const body = Math.max(low, lowMid, mid)
  const peak = Math.max(upperMid, central, high)
  if (!Number.isFinite(body + peak) || body < -92 || peak - body > 14 || low - peak > 18) return false

  // Compare bands in dB so overall gain affects opening, not the choice of shape.
  // Strong upper resonance favours spread lips. A deeper middle dip favours I over E.
  const wide = Math.max(mid, upperMid)
  const front = ramp(high - Math.max(wide, central), -6, 7)
  const narrow = ramp(low - Math.max(wide, lowMid - 4), 4, 15)
  // Low resonance with little upper energy favours round lips. More low end favours U.
  const round = (1 - front) * ramp(Math.max(wide, lowMid) - Math.max(central, high), 2, 12)
  const purse = ramp(low - wide, 1, 12)
  // Retain some A so narrow shapes still open visibly on an anime face.
  const spread = 0.88 * front
  const rounded = 0.9 * round
  out[0] = 1 - spread - rounded
  out[1] = spread * (1 - narrow)
  out[2] = spread * narrow
  out[3] = rounded * (1 - purse)
  out[4] = rounded * purse
  return true
}
