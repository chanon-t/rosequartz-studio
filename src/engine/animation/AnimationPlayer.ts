// Plays one skeletal clip at a time on top of the idle pose.
// Ownership (Phase 3.2, no blending engine yet):
//   - a clip can yield its listed bones back to the base pose with rotationWeight;
//   - other bones keep Living Idle (or the reference pose when idle is off);
//   - a short fade (default 0.25 s) moves owned bones from the idle pose to the clip
//     and back, so control changes hands without a pop.
// Crossfades between clips, masks and additive layers are reserved for Phase 3.3.
import * as T from 'three'
import type { VRM } from '@pixiv/three-vrm'
import type { BoneName } from '../motion/types.ts'
import { newSample } from './clips.ts'
import type { AnimationState, ClipData, PoseSample } from './types.ts'

export interface PlayOptions {
  loop?: boolean
  speed?: number
  /** Seconds (default 0.25). */
  fade?: number
  /** Start time in seconds. */
  at?: number
  /** Start paused (timeline preview). */
  paused?: boolean
}

const target = new T.Quaternion()
const targetPos = new T.Vector3()

/** Full-body clips need the standing reference and the original garment rig. */
export function needsStanding(clip: ClipData): boolean {
  return clip.hasHips || clip.bones.some((b) => b === 'hips' || /Leg|Foot|Toes/.test(b))
}

export class AnimationPlayer {
  private clip: ClipData | null = null
  private id: string | null = null
  private sample: PoseSample = newSample([])
  private owned = new Set<BoneName>()
  private time = 0
  private speed = 1
  private loop = false
  private paused = false
  private ended = false
  private weight = 0
  private fade = 0.25
  private fadeDir: -1 | 0 | 1 = 0
  // Model binding (outfit switching re-binds and keeps playing).
  private hipsScale = 1
  private flip = false
  private restHipsY = 1
  /** Incremented on every discrete change (play, pause, stop, end, seek…). */
  version = 0

  bind(vrm: VRM | null): void {
    this.flip = vrm?.meta?.metaVersion === '0'
    this.restHipsY = vrm?.humanoid.normalizedRestPose.hips?.position?.[1] ?? 1
    this.updateScale()
  }

  private updateScale() {
    this.hipsScale = this.clip?.restHipsY ? this.restHipsY / this.clip.restHipsY : 1
  }

  get active(): boolean { return !!this.clip }
  get needsStanding(): boolean { return !!this.clip && needsStanding(this.clip) }

  play(id: string, clip: ClipData, o: PlayOptions = {}): void {
    const continuing = this.clip !== null
    this.clip = clip
    this.id = id
    this.sample = newSample(clip.bones)
    this.owned = new Set(clip.bones)
    this.time = Math.min(Math.max(0, o.at ?? 0), clip.duration)
    this.speed = o.speed ?? 1
    this.loop = o.loop ?? false
    this.paused = o.paused ?? false
    this.ended = false
    this.fade = Math.max(0, o.fade ?? 0.25)
    // Switching clips mid-play cuts over (crossfades come with Phase 3.3).
    this.weight = continuing || this.fade === 0 ? 1 : 0
    this.fadeDir = this.weight < 1 ? 1 : 0
    this.updateScale()
    clip.sample(this.time, this.sample)
    this.version++
  }

  /** Fade out to idle (or cut immediately). */
  stop(fade = true): void {
    if (!this.clip) return
    if (fade && this.fade > 0 && this.weight > 0) this.fadeDir = -1
    else this.clear()
    this.version++
  }

  private clear() {
    this.clip = null
    this.id = null
    this.owned.clear()
    this.weight = 0
    this.fadeDir = 0
    this.ended = false
  }

  setPaused(on: boolean): void {
    if (!this.clip || this.paused === on) return
    this.paused = on
    if (!on && this.ended) {
      // Resume after the end of a one-shot clip replays it.
      this.time = 0
      this.ended = false
      this.fadeDir = this.weight < 1 ? 1 : 0
    }
    this.version++
  }

  seek(t: number): void {
    if (!this.clip) return
    this.time = Math.min(Math.max(0, t), this.clip.duration)
    this.ended = false
    if (this.fadeDir < 0) this.fadeDir = 1
    this.clip.sample(this.time, this.sample)
    this.version++
  }

  setSpeed(v: number): void {
    this.speed = Math.max(0, v)
    this.version++
  }

  setLoop(on: boolean): void {
    this.loop = on
    if (on && this.ended) {
      this.ended = false
      this.fadeDir = this.weight < 1 ? 1 : 0
    }
    this.version++
  }

  /** Advance by real time `dt` (fades use real time, the clip uses dt × speed). */
  update(dt: number): void {
    const clip = this.clip
    if (!clip) return
    if (!this.paused && !this.ended && this.fadeDir >= 0) {
      this.time += dt * this.speed
      if (this.time >= clip.duration) {
        if (this.loop && clip.duration > 0) this.time %= clip.duration
        else {
          this.time = clip.duration
          this.ended = true
          this.fadeDir = -1 // hold the last frame while handing back to idle
          this.version++
        }
      }
    }
    if (this.fadeDir !== 0) {
      this.weight = this.fade > 0 ? Math.min(1, Math.max(0, this.weight + (this.fadeDir * dt) / this.fade)) : this.fadeDir > 0 ? 1 : 0
      if (this.fadeDir > 0 && this.weight >= 1) this.fadeDir = 0
      if (this.fadeDir < 0 && this.weight <= 0) {
        this.clear()
        this.version++
        return
      }
    }
    clip.sample(this.time, this.sample)
  }

  /** 0–1 control the clip has over a bone this frame. */
  weightFor(bone: BoneName): number {
    if (!this.owned.has(bone)) return 0
    const weight = this.clip?.rotationWeight
    const ramp = this.clip?.fadeWeight
    const fade = ramp ? T.MathUtils.clamp(ramp(bone, this.weight), 0, 1) : this.weight
    return weight ? fade * T.MathUtils.clamp(weight(bone, this.time), 0, 1) : fade
  }

  /** Resolve on pose application so outfit changes also work during pause and seek. */
  poseOverride(outfit: string, seated: boolean) { return this.clip?.poseOverride?.(outfit, seated) }

  /** Blend an owned bone from its idle pose (`node` as posed) towards the clip pose. */
  writeRotation(bone: BoneName, ref: T.Quaternion, node: T.Object3D, override?: T.Quaternion): void {
    const w = this.weightFor(bone)
    const q = override ?? this.sample.rotations.get(bone)
    if (!w || !q) return
    if (this.clip!.space === 'absolute') {
      target.copy(q)
      if (this.flip) target.set(-target.x, target.y, -target.z, target.w)
    } else target.copy(ref).multiply(q)
    if (w >= 1) node.quaternion.copy(target)
    else node.quaternion.slerp(target, w)
  }

  writeHips(ref: T.Vector3, node: T.Object3D): void {
    const w = this.weightFor('hips')
    const p = this.sample.hips
    if (!w || !p || !this.clip?.hasHips) return
    if (this.clip.space === 'absolute') {
      targetPos.copy(p).multiplyScalar(this.hipsScale)
      if (this.flip) targetPos.set(-targetPos.x, targetPos.y, -targetPos.z)
    } else targetPos.copy(ref).add(p)
    node.position.lerp(targetPos, w)
  }

  state(): AnimationState {
    return {
      id: this.id,
      active: !!this.clip,
      playing: !!this.clip && !this.paused && !this.ended && this.fadeDir >= 0,
      paused: this.paused,
      ended: this.ended,
      loop: this.loop,
      speed: this.speed,
      time: this.time,
      duration: this.clip?.duration ?? 0,
    }
  }
}
