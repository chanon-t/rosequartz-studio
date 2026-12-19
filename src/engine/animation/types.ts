// Animation schema. Definitions live in src/data/animations; the engine only plays them.
//
// Conventions (see docs/animation.md):
// - Time is in seconds from the start of the clip.
// - Bones are VRM 1.0 *normalised* humanoid bones (identical rest orientation on every model).
// - Coordinate system: right-handed, +Y up, the character faces +Z, her left is +X.
// - Authored rotations are Euler angles in DEGREES, order 'XYZ' (three.js default):
//   +X pitches a bone forward/down, +Y turns it towards her left, +Z rolls it towards her left.
//   On the right side the same visual motion needs -Y and -Z (mirror).
// - Authored positions are metres (hips only).
import type * as T from 'three'
import type { BoneName } from '../motion/types.ts'

export type AnimationSource = 'keyframes' | 'procedural' | 'vrma'
/** ready: finished; template: placeholder not animated yet; diagnostic: engine test clip. */
export type AnimationStatus = 'ready' | 'template' | 'diagnostic'
export type Easing = 'linear' | 'smooth' | 'step'

export interface AnimationMeta {
  /** Stable id, e.g. 'gesture.wave'. Never reuse an id for a different motion. */
  id: string
  name: string
  description: string
  /** Free text; the Animation Lab filters by it (e.g. Gesture, Head, Talking, Pose, Diagnostic). */
  category: string
  /** Seconds. For VRMA files this is filled in from the file. */
  duration: number
  source: AnimationSource
  loop: boolean
  /** Default playback speed (1 = authored speed). */
  speed: number
  tags: string[]
  status: AnimationStatus
  /** Fade in/out to and from the idle pose, seconds (default 0.25). */
  fade?: number
  /** Bones this animation is meant to drive (documentation for templates). */
  bones?: BoneName[]
}

export interface Keyframe {
  /** Seconds. */
  t: number
  /** Euler XYZ in degrees. Offset from the reference pose unless the clip space is 'absolute'. */
  rot?: [number, number, number]
  /** Metres (hips only). Offset from the reference hips position unless 'absolute'. */
  pos?: [number, number, number]
  /** Easing of the segment that ends at this key (default: the clip's interpolation). */
  ease?: Easing
}

/** Optional contribution relative to the current posture, evaluated at clip time. */
type RotationWeight = (bone: BoneName, time: number) => number

/** Optional static rotations for owned bones by outfit and posture, in the same space as the clip. */
type PoseOverride = (outfit: string, seated: boolean) => ReadonlyMap<BoneName, T.Quaternion> | undefined

export interface KeyframeAnimation extends AnimationMeta {
  /** Keep angular velocity continuous between keys. Explicit ease overrides use the standard sampler. */
  rotationSpline?: boolean
  rotationWeight?: RotationWeight
  poseOverride?: PoseOverride
  /** Shape the handover to/from idle per bone. Maps 0 … 1 to 0 … 1. */
  fadeWeight?: (bone: BoneName, progress: number) => number
  source: 'keyframes'
  /**
   * 'offset' (default): rotations are relative to the character's relaxed reference pose
   * (arms down), so [0,0,0] means "no change".
   * 'absolute': rotations are normalised-bone local rotations (identity = T-pose), like VRMA.
   */
  space?: 'offset' | 'absolute'
  interpolation?: Easing
  tracks: Partial<Record<BoneName, Keyframe[]>>
}

export interface PoseWriter {
  /** Offset rotation from the reference pose, Euler XYZ degrees. */
  rotate(bone: BoneName, x: number, y: number, z: number): void
  /** Hips offset in metres. */
  hips(x: number, y: number, z: number): void
}

export interface ProceduralAnimation extends AnimationMeta {
  source: 'procedural'
  bones: BoneName[]
  /** Called every frame with clip time in seconds; write offsets for the listed bones. */
  evaluate(t: number, pose: PoseWriter): void
}

/** A VRMA file shipped with the project (src/assets/animations) or imported locally. */
export interface VrmaAnimation extends AnimationMeta {
  source: 'vrma'
}

export type AnimationDefinition = KeyframeAnimation | ProceduralAnimation | VrmaAnimation

/** Sampled pose for one instant (preallocated, reused every frame). */
export interface PoseSample {
  rotations: Map<BoneName, T.Quaternion>
  hips: T.Vector3 | null
}

/** Model-independent playable clip. Bound to a VRM by the AnimationPlayer. */
export interface ClipData {
  rotationWeight?: RotationWeight
  poseOverride?: PoseOverride
  /** Shape the handover to/from idle per bone. Maps 0 … 1 to 0 … 1. */
  fadeWeight?: (bone: BoneName, progress: number) => number
  duration: number
  space: 'offset' | 'absolute'
  /** Bones written by the clip (ownership while it plays). */
  bones: readonly BoneName[]
  hasHips: boolean
  /** VRMA: rest hips height of the animation, for scaling translation to the model. */
  restHipsY?: number
  sample(t: number, out: PoseSample): void
}

export interface AnimationState {
  id: string | null
  active: boolean
  playing: boolean
  paused: boolean
  ended: boolean
  loop: boolean
  speed: number
  time: number
  duration: number
}

/** Player state when nothing is loaded. */
export const IDLE_STATE: AnimationState = { id: null, active: false, playing: false, paused: false, ended: false, loop: false, speed: 1, time: 0, duration: 0 }
