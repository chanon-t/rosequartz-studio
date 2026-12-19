// Arm phrases are timed from the elbow. The hand catches up a few frames
// later, the fingers unfold in order, then the whole arm yields to rest.
import { MathUtils } from 'three'
import { arm, type Beat } from './acting.ts'
import type { KeyframeAnimation } from '../../engine/animation/types.ts'

type Side = 'left' | 'right'
interface Phrase {
  beats: Beat[]
  // Seconds for the arm to leave and reconnect with the underlying posture.
  rise: number
  fall: number
}

function delay(bone: string): number {
  if (bone.endsWith('UpperArm')) return 0
  if (bone.endsWith('LowerArm')) return .033
  if (bone.endsWith('Hand')) return .064
  if (bone.includes('Thumb')) return .072
  if (bone.includes('Index')) return .081
  if (bone.includes('Middle')) return .092
  if (bone.includes('Ring')) return .103
  return .116
}

export function phraseArms(clip: KeyframeAnimation, parts: Partial<Record<Side, Phrase[]>>): KeyframeAnimation {
  const tracks = { ...clip.tracks }
  const weights = new Map<string, (time: number) => number>()
  for (const side of ['left', 'right'] as const) {
    const phrases = parts[side]
    if (!phrases?.length) continue
    const windows = phrases.map(({ beats, rise, fall }) => ({
      start: beats[0]![0], end: beats[beats.length - 1]![0], rise, fall,
    }))
    const contribution = (t: number) => {
      for (const w of windows) {
        if (t <= w.start || t >= w.end) continue
        return MathUtils.smoothstep(t, w.start, w.start + w.rise) *
          MathUtils.smoothstep(w.end - t, 0, w.fall)
      }
      return 0
    }
    const chain = arm(side, phrases.flatMap((p) => p.beats))
    for (const name of Object.keys(chain) as (keyof typeof chain)[]) {
      weights.set(name, contribution)
      const lag = delay(name)
      const keys = chain[name]!
      // Keep contact times exact, including at the loop boundary.
      for (const k of keys) k.t += lag * contribution(k.t)
      tracks[name] = keys
    }
  }
  return { ...clip, tracks, rotationSpline: true, rotationWeight: (bone, t) => weights.get(bone)?.(t) ?? 1 }
}
