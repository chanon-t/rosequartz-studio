// Arm phrases are timed from the elbow. The wrist and fingers follow both
// the changing pose and the release of the arm back to its resting position.
import { MathUtils } from 'three'
import { arm, type Arm, type Beat } from './acting.ts'
import type { KeyframeAnimation } from '../../engine/animation/types.ts'

type Side = 'left' | 'right'
interface Phrase {
  beats: Beat[]
  rise: number
  fall: number
}

// This is a partial target for the listening arm. Its elbow is closer to the
// ribs than in the standing reference, but its hand stays near the seated lap.
export const loose: Arm = {
  upper: [-.148, -.983, .079], fore: [.205, .048, .98],
  fingers: [.34, -.14, .93], palm: [.65, -.74, -.24], shape: 'soft',
}

function delay(bone: string): number {
  if (bone.endsWith('UpperArm')) return 0
  if (bone.endsWith('LowerArm')) return .042
  if (bone.endsWith('Hand')) return .083
  if (bone.includes('Thumb')) return .086
  if (bone.includes('Index')) return .09
  if (bone.includes('Middle')) return .097
  if (bone.includes('Ring')) return .108
  return .116
}

type Support = [time: number, weight: number][]

function supportAt(keys: Support, t: number) {
  for (let i = 1; i < keys.length; i++) {
    const [end, b] = keys[i]!
    if (t > end) continue
    const [start, a] = keys[i - 1]!
    return MathUtils.lerp(a, b, MathUtils.smoothstep(t, start, end))
  }
  return 0
}

export function phraseArms(clip: KeyframeAnimation, parts: Partial<Record<Side, Phrase[]>>,
  support: Partial<Record<Side, Support>> = {}): KeyframeAnimation {
  const tracks = { ...clip.tracks }
  const weights = new Map<string, (time: number) => number>()
  for (const side of ['left', 'right'] as const) {
    const phrases = parts[side] ?? []
    const rests = support[side] ?? []
    if (!phrases.length && !rests.length) continue
    const windows = phrases.map(({ beats, rise, fall }) => ({
      start: beats[0]![0], end: beats[beats.length - 1]![0], rise, fall,
    }))
    // A quiet hand can bend without pulling the seated wrist off the lap.
    // Pin its pose in the gaps so the spline cannot anticipate a distant beat.
    const beats = phrases.flatMap(p => p.beats)
    for (const [t] of rests) {
      if (!windows.some(w => t >= w.start && t <= w.end)) beats.push([t, loose])
    }
    const chain = arm(side, beats.sort((a,b) => a[0] - b[0]))
    const contribution = (t: number) => {
      const base = supportAt(rests, t)
      for (const w of windows) {
        if (t <= w.start || t >= w.end) continue
        const active = MathUtils.smoothstep(t, w.start, w.start + w.rise) *
          MathUtils.smoothstep(w.end - t, 0, w.fall)
        return MathUtils.lerp(base, 1, active)
      }
      return base
    }
    for (const name of Object.keys(chain) as (keyof typeof chain)[]) {
      const lag = delay(name)
      // Lead with the elbow even when most of the motion comes from the blend.
      // Taper the time offset to zero at either end for exact loop contacts.
      const shift = (t: number) => lag * MathUtils.smoothstep(t, 0, .36) *
        MathUtils.smoothstep(clip.duration - t, 0, .36)
      weights.set(name, t => contribution(t - shift(t)))
      const keys = chain[name]!
      for (const k of keys) k.t += shift(k.t)
      tracks[name] = keys
    }
  }
  return { ...clip, tracks, rotationSpline: true, rotationWeight: (bone, t) =>
    weights.get(bone)?.(t) ?? clip.rotationWeight?.(bone, t) ?? 1 }
}
