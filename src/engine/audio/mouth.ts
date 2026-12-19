// Applies a lip sync mouth weight to expression weights, before the approved RoseQuartz
// mouth/eyelid rules (lids() in expressions.ts) run. Pure functions; never mutates input.
import { clamp, keyFor, split, type Weights } from '../expressions.ts'
import { OPEN_A, VOWELS, type VowelMix } from './vowels.ts'
import type { ExpressionMouth } from './types.ts'

/** Manual mouth shapes that lip sync replaces while it speaks (they would stack with the speech shapes). */
const ROSE_MOUTH = ['Fcl_MTH_A', 'Fcl_MTH_I', 'Fcl_MTH_U', 'Fcl_MTH_E', 'Fcl_MTH_O', 'Fcl_MTH_Close']
const VRM_MOUTH = ['@aa', '@ih', '@ou', '@ee', '@oh']

/**
 * Speaking version of an expression.
 * - Manual vowels are replaced by a vowel mix (default A) with total weight `mouth`.
 * - RoseQuartz whole-face emotions listed in `keep` are split into brow/eye/mouth; their mouth
 *   part is kept by that fraction and shrunk to make room for the vowels (the same rule
 *   lids() applies to smiles), so speech and emotion mouths never exceed 1 together.
 * - Happy/Relaxed are left to lids(): with the opening forced to 0 the viewer shows the
 *   approved closed smile in silence, and lids() reserves room for the vowel while speaking.
 */
export function speakingWeights(
  input: Weights, mouth: number, rose: boolean, keep: ExpressionMouth,
  mix: Readonly<VowelMix> = OPEN_A,
): Weights {
  const replaced = rose ? ROSE_MOUTH : VRM_MOUTH
  const w: Weights = {}
  for (const [k, v] of Object.entries(input)) if (!replaced.includes(k)) w[k] = v
  if (rose) {
    const emotionMouths: string[] = []
    for (const [key, fraction] of Object.entries(keep)) {
      const v = w[key]
      if (!v) continue
      delete w[key]
      for (const [part, pv] of Object.entries(split({ [key]: v }))) {
        const isMouth = part.startsWith('Fcl_MTH_')
        const value = isMouth ? pv * clamp(fraction) : pv
        if (!value) continue
        w[part] = clamp((w[part] || 0) + value)
        if (isMouth) emotionMouths.push(part)
      }
    }
    const sum = emotionMouths.reduce((s, k) => s + (w[k] || 0), 0)
    if (mouth > 0 && sum + mouth > 1) {
      const s = Math.max(0, 1 - mouth) / sum
      for (const k of emotionMouths) w[k] = (w[k] || 0) * s
    }
  }
  if (mouth > 0) {
    for (let i = 0; i < VOWELS.length; i++) {
      const weight = clamp(mouth) * mix[i]!
      if (weight > 0) w[keyFor(VOWELS[i]!, rose)] = weight
    }
  }
  return w
}
