// Builds playable clips from keyframe and procedural definitions.
import * as T from 'three'
import { VRMHumanBoneList } from '@pixiv/three-vrm'
import type { BoneName } from '../motion/types.ts'
import type { ClipData, Easing, Keyframe, KeyframeAnimation, PoseSample, ProceduralAnimation } from './types.ts'

const DEG = Math.PI / 180
const BONES = new Set<string>(VRMHumanBoneList)
const euler = new T.Euler()
const ease = (u: number, e: Easing) => (e === 'step' ? 0 : e === 'smooth' ? u * u * (3 - 2 * u) : u)

export const newSample = (bones: readonly BoneName[]): PoseSample => ({
  rotations: new Map(bones.map((b) => [b, new T.Quaternion()])),
  hips: null,
})

/** Check a keyframe definition; returns a list of problems (empty when valid). */
export function validateKeyframes(def: KeyframeAnimation): string[] {
  const errors: string[] = []
  if (!(def.duration > 0)) errors.push('duration must be > 0')
  for (const [bone, keys] of Object.entries(def.tracks)) {
    if (!BONES.has(bone)) errors.push(`unknown bone "${bone}"`)
    if (!keys?.length) continue
    let last = -Infinity
    for (const k of keys) {
      if (!(k.t >= 0 && k.t <= def.duration)) errors.push(`${bone}: key time ${k.t} outside 0–${def.duration}`)
      if (k.t < last) errors.push(`${bone}: key times must increase`)
      last = k.t
      if (k.pos && bone !== 'hips') errors.push(`${bone}: positions are only supported on hips`)
    }
  }
  return errors
}

interface RotTrack {
  times: number[]
  quats: T.Quaternion[]
  eases: Easing[]
  spline?: T.CubicInterpolant
}

// q and -q are the same orientation. Put adjacent samples in the same
// hemisphere before interpolating their components, then normalize on read.
function rotationSpline(times: number[], quats: T.Quaternion[]) {
  const values = new Float64Array(4 * quats.length)
  const prev = new T.Quaternion()
  for (const [i, q] of quats.entries()) {
    if (i && prev.dot(q) < 0) prev.set(-q.x, -q.y, -q.z, -q.w)
    else prev.copy(q)
    prev.toArray(values, i * 4)
  }
  const curve = new T.CubicInterpolant(Float64Array.from(times), values, 4)
  curve.settings = { endingStart: T.ZeroSlopeEnding, endingEnd: T.ZeroSlopeEnding }
  return curve
}
interface PosTrack { times: number[]; values: T.Vector3[]; eases: Easing[] }

function segment(times: number[], t: number): [number, number] {
  const n = times.length
  if (t <= times[0]!) return [0, 0]
  if (t >= times[n - 1]!) return [n - 1, 0]
  let lo = 0, hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid]! <= t) lo = mid
    else hi = mid
  }
  return [lo, (t - times[lo]!) / (times[lo + 1]! - times[lo]!)]
}

export function keyframeClip(def: KeyframeAnimation): ClipData {
  const errors = validateKeyframes(def)
  if (errors.length) throw Error(`${def.id}: ${errors.join('; ')}`)
  const fallback = def.interpolation ?? 'smooth'
  const rot = new Map<BoneName, RotTrack>()
  let hips: PosTrack | null = null
  for (const [bone, keys] of Object.entries(def.tracks) as [BoneName, Keyframe[]][]) {
    const r = keys.filter((k) => k.rot)
    if (r.length) {
      const times = r.map((k) => k.t)
      const quats = r.map((k) => new T.Quaternion().setFromEuler(euler.set(k.rot![0] * DEG, k.rot![1] * DEG, k.rot![2] * DEG)))
      const smooth = def.rotationSpline && r.length > 2 && r.every((k,i) => !k.ease && (!i || k.t > times[i - 1]!))
      rot.set(bone, {
        times, quats, eases: r.map((k) => k.ease ?? fallback),
        spline: smooth ? rotationSpline(times, quats) : undefined,
      })
    }
    const p = keys.filter((k) => k.pos)
    if (bone === 'hips' && p.length)
      hips = { times: p.map((k) => k.t), values: p.map((k) => new T.Vector3(...k.pos!)), eases: p.map((k) => k.ease ?? fallback) }
  }
  const bones = [...rot.keys()]
  if (hips && !bones.includes('hips')) bones.push('hips')
  return {
    duration: def.duration,
    rotationWeight: def.rotationWeight,
    poseOverride: def.poseOverride,
    fadeWeight: def.fadeWeight,
    space: def.space ?? 'offset',
    bones,
    hasHips: !!hips,
    sample(t, out) {
      for (const [bone, tr] of rot) {
        const q = out.rotations.get(bone)!
        if (tr.spline) {
          q.fromArray(tr.spline.evaluate(t)).normalize()
          continue
        }
        const [i, u] = segment(tr.times, t)
        q.copy(tr.quats[i]!)
        if (u > 0) q.slerp(tr.quats[i + 1]!, ease(u, tr.eases[i + 1]!))
      }
      if (hips) {
        out.hips ??= new T.Vector3()
        const [i, u] = segment(hips.times, t)
        out.hips.copy(hips.values[i]!)
        if (u > 0) out.hips.lerp(hips.values[i + 1]!, ease(u, hips.eases[i + 1]!))
      }
    },
  }
}

export function proceduralClip(def: ProceduralAnimation): ClipData {
  const owned = new Set(def.bones)
  let target: PoseSample | null = null
  const writer = {
    rotate(bone: BoneName, x: number, y: number, z: number) {
      const q = target?.rotations.get(bone)
      if (q && owned.has(bone)) q.setFromEuler(euler.set(x * DEG, y * DEG, z * DEG))
    },
    hips(x: number, y: number, z: number) {
      if (target) (target.hips ??= new T.Vector3()).set(x, y, z)
    },
  }
  return {
    duration: def.duration,
    space: 'offset',
    bones: def.bones,
    hasHips: def.bones.includes('hips'),
    sample(t, out) {
      for (const q of out.rotations.values()) q.identity()
      target = out
      def.evaluate(t, writer)
      target = null
    },
  }
}
