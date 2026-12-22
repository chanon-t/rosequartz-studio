// Applies motion layers to a VRM's normalised humanoid bones.
// The reference pose is captured once per model after loading; every frame sets
// bone = reference × offset, so rotations never accumulate error over time.
// Disabling restores the captured pose exactly.
// Bone ownership: Living Idle (or the reference pose) owns the body; an active skeletal
// animation (AnimationPlayer) takes over the bones it lists and hands them back when it ends.
import * as T from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { AnimationPlayer } from '../animation/AnimationPlayer.ts'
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

export interface RestPosture {
  rotations: ReadonlyMap<BoneName, T.Quaternion>
  drop: number
  influence(bone: BoneName): number
}

export class MotionController {
  posture: RestPosture | null = null
  readonly frame = new MotionFrame()
  readonly layers: MotionLayer[] = []
  idle: IdleMotion | null = null
  /** Skeletal clip playback (VRMA, keyframes, procedural). */
  readonly player = new AnimationPlayer()
  private enabled = false
  private paused = false
  private ref = new Map<BoneName, RefBone>()
  private vrm: VRM | null = null
  private outfit = ''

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
  attach(vrm: VRM, outfit = ''): void {
    this.outfit = outfit
    this.vrm = vrm
    this.ref.clear()
    for (const [name] of Object.entries(vrm.humanoid.humanBones)) {
      const node = vrm.humanoid.getNormalizedBoneNode(name as BoneName)
      if (node) this.ref.set(name as BoneName, { node, q: node.quaternion.clone(), p: node.position.clone() })
    }
    this.player.bind(vrm)
    if (this.running) this.applyPose()
  }

  /** Forget the current model. An active animation is kept and continues on the next attach (outfit switch). */
  detach(): void {
    this.player.bind(null)
    this.vrm = null
    this.ref.clear()
  }

  /** Read-only reference to the already-composed normalized pose for additive emotes. */
  get performanceContext() {
    return { vrm: this.vrm, ref: this.ref as ReadonlyMap<BoneName, RefBone>,
      posture: this.posture, outfit: this.outfit, idleActive: this.idleActive, player: this.player }
  }

  get isEnabled(): boolean { return this.enabled }
  get isPaused(): boolean { return this.paused }
  /** Idle enabled or an animation active: the viewer runs the continuous pipeline. */
  get running(): boolean { return !!this.vrm && (this.idleActive || this.player.active || !!this.posture) }
  private get idleActive(): boolean { return this.enabled && this.layers.length > 0 }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return
    this.enabled = on
    if (!on && !this.running) this.restorePose()
  }

  setPaused(on: boolean): void { this.paused = on }

  /** Restart all layers from time 0 with their seed and return to the reference pose. */
  reset(): void {
    for (const l of this.layers) l.reset(l === this.idle && this.idle ? this.idle.config.seed : 0)
    this.frame.clear()
    if (this.running) this.applyPose()
    else this.restorePose()
  }

  /**
   * Advance layers by `dt` seconds (real time) and pose the bones.
   * Returns true when the pose was written this frame.
   */
  update(dt: number, gazeMode: GazeMode): boolean {
    if (!this.running) return false
    this.frame.clear()
    if (this.idleActive) {
      const speed = this.idle ? Math.max(0, this.idle.config.speed) : 1
      const mdt = this.paused ? 0 : dt * speed
      // Recomputed even when paused (dt = 0): time stands still but live tuning still shows.
      for (const l of this.layers) if (l.enabled) l.update({ dt: mdt, gazeMode }, this.frame)
    }
    this.player.update(dt)
    if (!this.running) {
      // The animation finished and idle is off: back to the exact reference pose.
      this.restorePose()
      return false
    }
    this.applyPose()
    return true
  }

  /** Seconds until the next automatic blink, if a layer schedules blinks. */
  nextBlinkDelay(): number | null {
    return this.idle && this.idleActive && this.vrm ? this.idle.nextBlinkDelay() : null
  }

  /** Sum of head-chain rotation offsets [yaw, pitch] in radians (for eye compensation). */
  headOffset(): [number, number] {
    let yaw = 0, pitch = 0
    if (!this.running) return [0, 0]
    for (const b of HEAD_CHAIN) {
      const v = this.frame.bones.get(b)
      if (v && this.ref.has(b)) {
        // Bones driven by an animation are not compensated (the eyes ride with the gesture).
        const k = (1 - this.player.weightFor(b)) * (this.posture?.influence(b) ?? 1)
        pitch += v[0] * k
        yaw += v[1] * k
      }
    }
    return [yaw, pitch]
  }

  /**
   * 1. bone = selected posture × idle offset (missing optional bones are skipped);
   * 2. bones owned by the active animation are then overwritten (faded by its weight).
   * Each bone is written once per frame from the reference, so nothing accumulates.
   */
  applyPose(): void {
    const anim = this.player.active
    const overrides = anim ? this.player.poseOverride(this.outfit, !!this.posture) : undefined
    for (const [name, r] of this.ref) {
      const v = this.frame.bones.get(name)
      const base = this.posture?.rotations.get(name) ?? r.q
      const gain = this.posture?.influence(name) ?? 1
      r.node.quaternion.copy(base)
      if (v && gain) {
        euler.set(v[0] * gain, v[1] * gain, v[2] * gain)
        r.node.quaternion.multiply(offset.setFromEuler(euler))
      }
      r.node.position.copy(r.p)
      if (name === 'hips' && this.posture) r.node.position.y -= this.posture.drop
      if (anim) {
        this.player.writeRotation(name, base, r.node, overrides?.get(name))
        if (name === 'hips') this.player.writeHips(r.p, r.node)
      }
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
