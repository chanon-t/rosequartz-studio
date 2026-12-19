// Expression evaluation for RoseQuartz (VRoid "Fcl_*" morph targets).
// Ported 1:1 from the v1.1B Smile reference (rq/expressions.js). The numeric
// behaviour, including the mouth/eyelid blending rules, must not change.

/** Morph or expression weights. Keys are raw morph names (`Fcl_*`) or `@<vrmExpression>`. */
export type Weights = Record<string, number>
export type Gaze = [number, number]

export const clamp = (v: number, min = 0, max = 1): number => Math.min(max, Math.max(min, v))

/** Base-pose morphs that never contribute and are not split. */
export const zero: readonly string[] = ['Fcl_ALL_Neutral', 'Fcl_EYE_Natural', 'Fcl_MTH_Neutral']

/** VRM preset name → RoseQuartz raw morph suffix (prefixed with `Fcl_`). */
export const raw = {
  neutral: 'ALL_Neutral',
  happy: 'ALL_Joy',
  angry: 'ALL_Angry',
  sad: 'ALL_Sorrow',
  relaxed: 'ALL_Fun',
  surprised: 'ALL_Surprised',
  blink: 'EYE_Close',
  blinkLeft: 'EYE_Close_L',
  blinkRight: 'EYE_Close_R',
  aa: 'MTH_A',
  ih: 'MTH_I',
  ou: 'MTH_U',
  ee: 'MTH_E',
  oh: 'MTH_O',
} as const

export type ExpressionName = keyof typeof raw

/** Key used for a VRM preset: raw morph on bundled RoseQuartz models, `@preset` on third-party VRMs. */
export const keyFor = (name: ExpressionName, rose: boolean): string => (rose ? 'Fcl_' + raw[name] : '@' + name)

const w0 = (w: Weights, k: string): number => w[k] || 0

/**
 * Convert whole-face (`Fcl_ALL_*`) morphs into brow, eye and mouth parts.
 * With Happy and `opening < 1`, only the mouth crossfades between the open
 * smile (`MTH_Joy`) and the closed smile (`MTH_Fun`); brows and eyes keep their weight.
 */
export function split(weights: Weights, opening = 1): Weights {
  const w: Weights = { ...weights }
  for (const [key, v] of Object.entries(weights)) {
    if (!key.startsWith('Fcl_ALL_') || !v || zero.includes(key)) continue
    delete w[key]
    for (const region of ['BRW', 'EYE', 'MTH']) {
      if (region === 'MTH' && key === 'Fcl_ALL_Joy' && opening < 1) {
        // Only crossfade the two mouth shapes. The eyelids and brows keep their full weights.
        const open = clamp(opening) * v
        if (open) w.Fcl_MTH_Joy = clamp(w0(w, 'Fcl_MTH_Joy') + open)
        w.Fcl_MTH_Fun = clamp(w0(w, 'Fcl_MTH_Fun') + v - open)
        continue
      }
      const k = key.replace('ALL', region)
      w[k] = clamp(w0(w, k) + v)
    }
  }
  return w
}

/** Drop non-positive weights and multiply the rest by the intensity. */
export function scaled(weights: Weights, intensity: number): Weights {
  return Object.fromEntries(
    Object.entries(weights)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => [k, v * intensity]),
  )
}

const SPEECH = ['A', 'I', 'U', 'E', 'O', 'Close'] as const

/**
 * Final morph weights for a bundled RoseQuartz model.
 * Reserves eyelid motion for manual blinks and mouth room for vowels.
 */
export function lids(input: Weights, opening = 1): Weights {
  let m = input
  // Reserve space for vowels in the new wider smile.
  const speech = clamp(SPEECH.reduce((v, x) => v + w0(m, 'Fcl_MTH_' + x), 0))
  if ((opening < 1 && m.Fcl_ALL_Joy) || (speech && (m.Fcl_ALL_Joy || m.Fcl_ALL_Fun))) m = split(m, opening)
  const smile = w0(m, 'Fcl_MTH_Fun') + w0(m, 'Fcl_MTH_Joy')
  if (speech && smile + speech > 1) {
    const s = (1 - speech) / smile
    m = { ...m }
    for (const key of ['Fcl_MTH_Fun', 'Fcl_MTH_Joy']) if (m[key]) m[key] = m[key]! * s
  }
  const both = w0(m, 'Fcl_EYE_Close')
  const left = clamp(both + w0(m, 'Fcl_EYE_Close_L'))
  const right = clamp(both + w0(m, 'Fcl_EYE_Close_R'))
  if (!(left || right)) return m
  const w = split(m)
  const joy = w0(w, 'Fcl_EYE_Joy')
  if (joy || w.Fcl_EYE_Joy_L || w.Fcl_EYE_Joy_R) {
    w.Fcl_EYE_Joy_L = clamp(joy + w0(w, 'Fcl_EYE_Joy_L')) * (1 - left)
    w.Fcl_EYE_Joy_R = clamp(joy + w0(w, 'Fcl_EYE_Joy_R')) * (1 - right)
    delete w.Fcl_EYE_Joy
  }
  for (const suffix of ['Close_L', 'Close_R']) {
    const k = 'Fcl_EYE_' + suffix
    if (w[k]) w[k] = Math.min(1 - both, w[k]!)
  }
  return w
}

/** Morphs that suppress the automatic blink (already-closed or smiling eyes). */
const SHUT_KEYS = [
  'Fcl_EYE_Close',
  'Fcl_EYE_Joy',
  'Fcl_ALL_Joy',
  'Fcl_EYE_Close_L',
  'Fcl_EYE_Close_R',
  'Fcl_EYE_Joy_L',
  'Fcl_EYE_Joy_R',
  '@blink',
] as const

export interface FrameWeights {
  /** Weights after RoseQuartz lid/mouth rules (unchanged for third-party models). */
  weights: Weights
  /** Automatic blink amount after suppression by closed/smiling eyes. */
  blink: number
}

/** Pure part of a frame: weights → final weights + effective auto-blink. */
export function evaluateFrame(m: Weights, blink: number, rose: boolean, opening: number): FrameWeights {
  const weights = rose ? lids(m, opening) : m
  const shut = Math.max(...SHUT_KEYS.map((k) => w0(weights, k)))
  return { weights, blink: blink * Math.max(0, 1 - shut) }
}

/**
 * Value written to a morph target of a bundled RoseQuartz model.
 * Raw morphs drive the face directly; VRM expression bindings are not used, so nothing is applied twice.
 */
export const roseInfluence = (weights: Weights, name: string, blink: number): number =>
  clamp(w0(weights, name) + (name === 'Fcl_EYE_Close' ? blink : 0), 0, 1)

/** Auto-blink curve: u in [0,1) over 190 ms → lid closure. */
export const blinkCurve = (u: number): number => Math.max(0, Math.min(1, u / 0.35, (1 - u) / 0.55))
export const BLINK_MS = 190
export const nextBlinkDelay = (random: number): number => 2800 + random * 3850

/** Smoothstep interpolation between two weight maps. */
export function interpolate(from: Weights, to: Weights, t: number): Weights {
  const m: Weights = {}
  for (const k of Object.keys({ ...from, ...to })) m[k] = (1 - t) * w0(from, k) + t * w0(to, k) // same formula as THREE.MathUtils.lerp
  return m
}
export const smoothstep = (t: number): number => t * t * (3 - 2 * t)
