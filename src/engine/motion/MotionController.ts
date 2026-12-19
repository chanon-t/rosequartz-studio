// Applies motion layers to a VRM's normalised humanoid bones.
// The reference pose is captured once per model after loading; every frame sets
// bone = reference × offset, so rotations never accumulate error over time.
// Disabling restores the captured pose exactly.
import * as T from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { IdleMotion } from './IdleMotion.ts'
import { MotionFrame, type MotionLayer } from './MotionLayer.ts'
import type { BoneName, GazeMode, IdleConfig } from './types.ts'

interface RefBone {
  node: T.Object3D
  q: T.Quaternion
  p: T.Vector3
}

/** Bones whose rotation turns the head relative to the world (for gaze compensation). */
const HEAD_CHAIN: BoneName[] = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']

const euler = new T.Euler()
const offset = new T.Quaternion()

export class MotionController {
  readonly frame = new MotionFrame()
  readonly layers: MotionLayer[] = []
  idle: IdleMotion | null = null
  private enabled = false
  private paused = false
  private ref = new Map<BoneName, RefBone>()
  private vrm: VRM | null = null

  /** Create or update the idle layer configuration (values come from the app/data layer). */
  configureIdle(config: IdleConfig): void {
    if (!this.idle) {
      this.idle = new IdleMotion(config)
      this.layers.push(this.idle)
    } else {
      const reseed = config.seed !== this.idle.config.seed
      this.idle.config = config
      if (reseed) this.idle.reset(config.seed)
    }
  }

  /** Capture the reference pose of a freshly loaded model (call after the initial pose is set). */
  attach(vrm: VRM): void {
    this.vrm = vrm
    this.ref.clear()
    for (const [name] of Object.entries(vrm.humanoid.humanBones)) {
      const node = vrm.humanoid.getNormalizedBoneNode(name as BoneName)
      if (node) this.ref.set(name as BoneName, { node, q: node.quaternion.clone(), p: node.position.clone() })
    }
    if (this.running) this.applyPose()
  }

  detach(): void {
    this.vrm = null
    this.ref.clear()
  }

  get isEnabled(): boolean { return this.enabled }
  get isPaused(): boolean { return this.paused }
  /** Enabled and attached: the viewer runs the continuous pipeline. */
  get running(): boolean { return this.enabled && !!this.vrm && this.layers.length > 0 }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return
    this.enabled = on
    if (!on) this.restorePose()
  }

  setPaused(on: boolean): void { this.paused = on }

  /** Restart all layers from time 0 with their seed and return to the reference pose. */
  reset(): void {
    for (const l of this.layers) l.reset(l === this.idle && this.idle ? this.idle.config.seed : 0)
    this.frame.clear()
    this.restorePose()
  }

  /**
   * Advance layers by `dt` seconds (real time) and pose the bones.
   * Returns true when the pose was written this frame.
   */
  update(dt: number, gazeMode: GazeMode): boolean {
    if (!this.running) return false
    const speed = this.idle ? Math.max(0, this.idle.config.speed) : 1
    const mdt = this.paused ? 0 : dt * speed
    // Recomputed even when paused (dt = 0): time stands still but live tuning still shows.
    this.frame.clear()
    for (const l of this.layers) if (l.enabled) l.update({ dt: mdt, gazeMode }, this.frame)
    this.applyPose()
    return true
  }

  /** Seconds until the next automatic blink, if a layer schedules blinks. */
  nextBlinkDelay(): number | null {
    return this.idle && this.running ? this.idle.nextBlinkDelay() : null
  }

  /** Sum of head-chain rotation offsets [yaw, pitch] in radians (for eye compensation). */
  headOffset(): [number, number] {
    let yaw = 0, pitch = 0
    if (!this.running) return [0, 0]
    for (const b of HEAD_CHAIN) {
      const v = this.frame.bones.get(b)
      if (v && this.ref.has(b)) {
        pitch += v[0]
        yaw += v[1]
      }
    }
    return [yaw, pitch]
  }

  /** bone = reference × offset for every captured bone; missing optional bones are skipped. */
  applyPose(): void {
    for (const [name, r] of this.ref) {
      const v = this.frame.bones.get(name)
      if (v) {
        euler.set(v[0], v[1], v[2])
        r.node.quaternion.copy(r.q).multiply(offset.setFromEuler(euler))
      } else r.node.quaternion.copy(r.q)
      r.node.position.copy(r.p)
    }
  }

  /** Put every captured bone back to the exact reference pose. */
  restorePose(): void {
    for (const r of this.ref.values()) {
      r.node.quaternion.copy(r.q)
      r.node.position.copy(r.p)
    }
  }
}
