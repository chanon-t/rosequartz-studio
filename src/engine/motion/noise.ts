// Seeded randomness and smoothing helpers for procedural motion (deterministic, allocation-free).

/** mulberry32 PRNG → [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (r: () => number, [a, b]: [number, number]) => a + (b - a) * r()
export const signed = (r: () => number) => r() * 2 - 1

function hash(seed: number, i: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1
}

/** Smooth 1D value noise in [-1, 1], continuous and non-repeating. */
export function noise1(seed: number, t: number): number {
  const i = Math.floor(t)
  const f = t - i
  const u = f * f * f * (f * (f * 6 - 15) + 10)
  const a = hash(seed, i)
  return a + (hash(seed, i + 1) - a) * u
}

/** Two octaves of value noise: organic drift without an obvious period. */
export const drift = (seed: number, t: number) => noise1(seed, t) * 0.72 + noise1(seed + 101, t * 2.37 + 13.1) * 0.28

export interface Damped {
  value: number
  velocity: number
}
/** Critically damped spring towards a target (frame-rate independent). */
export function smoothDamp(s: Damped, target: number, smoothTime: number, dt: number): number {
  if (dt <= 0) return s.value
  const omega = 2 / Math.max(1e-4, smoothTime)
  const x = omega * dt
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const change = s.value - target
  const temp = (s.velocity + omega * change) * dt
  s.velocity = (s.velocity - omega * temp) * exp
  s.value = target + (change + temp) * exp
  return s.value
}
export const damped = (): Damped => ({ value: 0, velocity: 0 })
