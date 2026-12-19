// Interfaces shared by motion layers. Layers write small rotation offsets relative to the
// captured reference pose; the controller composes them. No blending engine yet: offsets
// from several layers are summed (valid for the small angles used by procedural motion).
import type { BoneName, GazeMode } from './types.ts'

export class MotionFrame {
  /** Euler XYZ offsets (radians) per normalised bone, relative to the reference pose. */
  readonly bones = new Map<BoneName, [number, number, number]>()
  /** Micro-saccades (normalised gaze units); always allowed. */
  readonly saccade: [number, number] = [0, 0]
  /** Automatic glance (normalised gaze units); only used when gaze is free. */
  readonly glance: [number, number] = [0, 0]
  /** A layer asks for a blink this frame. */
  blink = false

  add(bone: BoneName, x: number, y: number, z: number): void {
    const v = this.bones.get(bone)
    if (v) {
      v[0] += x
      v[1] += y
      v[2] += z
    } else this.bones.set(bone, [x, y, z])
  }
  /** Mirror a left-side offset onto the right side (x, -y, -z). */
  addPair(left: BoneName, x: number, y: number, z: number, rx = x, ry = y, rz = z): void {
    this.add(left, x, y, z)
    this.add(left.replace(/^left/, 'right') as BoneName, rx, -ry, -rz)
  }
  clear(): void {
    for (const v of this.bones.values()) v[0] = v[1] = v[2] = 0
    this.saccade[0] = this.saccade[1] = this.glance[0] = this.glance[1] = 0
    this.blink = false
  }
}

export interface MotionContext {
  /** Motion time step in seconds (already scaled by speed; 0 when paused). */
  dt: number
  gazeMode: GazeMode
}

/** A procedural or (later) clip-based source of pose offsets. */
export interface MotionLayer {
  readonly id: string
  enabled: boolean
  /** 0–1 contribution. */
  weight: number
  /** Restart from time 0 with a seed. */
  reset(seed: number): void
  update(ctx: MotionContext, out: MotionFrame): void
}
