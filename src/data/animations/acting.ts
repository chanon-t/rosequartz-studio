// Author poses in the character's chest frame. Directions are unitless, specified
// for her right arm (camera left), then reflected for her left. All conversion to
// local XYZ degrees happens once at import. Playback uses the normal clip sampler.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { Keyframe, KeyframeAnimation } from '../../engine/animation/types.ts'
import type { BoneName } from '../../engine/motion/types.ts'

type Vec = [number, number, number]
type Tracks = KeyframeAnimation['tracks']
type Side = 'right' | 'left'
type Shape = 'desk' | 'rest' | 'fan' | 'wave' | 'waveReturn' | 'offer' | 'soft' | 'point' | 'cup' | 'near'
export interface Arm {
  upper: Vec
  fore: Vec
  fingers: Vec
  palm: Vec
  shape: Shape
}

// Each row describes one silhouette. Change the four principal curl angles,
// finger fan and thumb opposition together so the hand has a coherent gesture.
const shapes: Record<Shape, [number, number, number, number, number, number]> = {
  desk:  [13, 11, 13, 15, 2, -1],
  rest:  [7, 10, 14, 18, 3, 3],
  fan:   [3,  2,  5,  9, 9, 12],
  wave:  [3,  5,  9, 13, 6, 6],
  waveReturn: [4, 6, 10, 15, 5, 4],
  offer: [9, 13, 17, 22, 6, 6],
  soft:  [13, 21, 26, 32, 3, 1],
  point: [4, 38, 45, 48, 2, -9],
  cup:   [21, 29, 33, 39, 3, -1],
  near:  [5,  7, 10, 14, 2, -1],
}

const deg = 180 / Math.PI
function angles(rot: Quaternion): Vec {
  const e = new Euler().setFromQuaternion(rot)
  return [e.x * deg, e.y * deg, e.z * deg]
}

// The elbow bends in the plane spanned by upper arm and forearm.
// Local -X points along her right hand, -Y out through the palm.
function armRotations({ upper, fore, fingers, palm }: Arm): Vec[] {
  const x = new Vector3(...upper).normalize().negate()
  const f = new Vector3(...fore).normalize()
  const y = f.clone().cross(x).normalize()
  const z = x.clone().cross(y)
  const shoulder = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
  const handX = new Vector3(...fingers).normalize().negate()
  const handZ = new Vector3(...palm).normalize().cross(handX).normalize()
  const handY = handZ.clone().cross(handX)
  const hand = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(handX, handY, handZ))
  // Put pronation on the forearm. Parallel transport the hand back to the
  // forearm axis to leave only the wrist's flexion and lateral deviation.
  const lower = new Quaternion().setFromUnitVectors(handX, f.negate()).multiply(hand)
  return [angles(shoulder), angles(shoulder.invert().multiply(lower)), angles(lower.invert().multiply(hand))]
}

export type Beat = [number, Arm]
export function arm(side: Side, beats: Beat[]): Tracks {
  const tracks: Tracks = {}
  const s = side === 'right' ? 1 : -1
  for (const [t, pose] of beats) {
    function key(part: string, [x, y, z]: Vec) {
      const name = (side + part) as BoneName
      ;(tracks[name] ??= []).push({ t, rot: [x, s * y, s * z] })
    }
    const [upper, lower, wrist] = armRotations(pose)
    key('UpperArm', upper!)
    key('LowerArm', lower!)
    key('Hand', wrist!)
    const values = shapes[pose.shape]
    const spread = values[4]
    const thumb = values[5]
    const fan = [1, 0.16, -0.48, -1.32]
    ;['Index', 'Middle', 'Ring', 'Little'].forEach((digit, i) => {
      const curl = values[i]!
      key(digit + 'Proximal', [0, spread * fan[i]!, curl])
      key(digit + 'Intermediate', [0, 0, curl * 0.92])
      key(digit + 'Distal', [0, 0, curl * 0.52])
    })
    key('ThumbMetacarpal', [8, thumb, 8])
    key('ThumbProximal', [2, -4, 8])
    key('ThumbDistal', [0, -6, 5])
  }
  return tracks
}

export const keys = (...values: [number, number, number, number][]): Keyframe[] =>
  values.map(([t, x, y, z]) => ({ t, rot: [x, y, z] }))

export const lap: Arm = {
  upper: [-.33, -.94, .085], fore: [.33, -.126, .94],
  fingers: [.27, -.165, .93], palm: [.22, -.96, -.17], shape: 'rest',
}

export const lift: Arm = {
  upper: [-.42, -.89, .17], fore: [.23, .24, .94],
  fingers: [.37, .11, .92], palm: [.87, -.43, -.31], shape: 'soft',
}

export function gesture(id: string, name: string, category: string, description: string,
  duration: number, tags: string[], tracks: Tracks, loop = false, fade = 0.34): KeyframeAnimation {
  return { id, name, category, description, duration, tags, tracks, loop, fade,
    status: 'ready', source: 'keyframes', speed: 1, space: 'absolute', interpolation: 'smooth' }
}
