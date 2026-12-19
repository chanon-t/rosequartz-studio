// Procedural "Living Idle": breathing, weight shifts, head drift and re-orientation,
// shoulder/arm/hand micro-motion, micro-saccades and occasional glances.
// Every channel uses its own seeded noise or event stream with different timing,
// so nothing repeats in lock-step. Amplitudes come from IdleConfig (src/data/motions).
//
// Axis notes for the VRM 1.0 normalised rig (character faces +Z, left = +X):
//   +x pitches a bone forward/down, +y turns towards the character's left, +z rolls left.
//   Left-side offsets are mirrored to the right as (x, -y, -z).
//   Finger flexion on the left hand is -z (mirrored to +z on the right).
import { MotionFrame, type MotionContext, type MotionLayer } from './MotionLayer.ts'
import { between, damped, drift, rng, signed, smoothDamp, type Damped } from './noise.ts'
import type { BoneName, IdleConfig } from './types.ts'

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'] as const
const JOINTS = [['Proximal', 1], ['Intermediate', 0.9], ['Distal', 0.7]] as const
const smooth = (x: number) => x * x * (3 - 2 * x)

/** Breath shape in [0, 1]: shorter inhale, longer relaxed exhale. */
function breath(phase: number): number {
  const p = (phase / TAU) % 1
  return p < 0.42 ? smooth(p / 0.42) : 1 - smooth((p - 0.42) / 0.58)
}

export class IdleMotion implements MotionLayer {
  readonly id = 'idle'
  enabled = true
  weight = 1
  config: IdleConfig

  private seed = 0
  private t = 0
  private breathPhase = 0
  // Independent random streams keep channels decoupled and deterministic.
  private rShift = rng(1)
  private rTilt = rng(2)
  private rSaccade = rng(3)
  private rGlance = rng(4)
  private rBlink = rng(5)
  private shift = damped()
  private shiftTarget = 0
  private shiftNext = 0
  private tilt: Damped[] = [damped(), damped(), damped()]
  private tiltTarget = [0, 0, 0]
  private tiltNext = 0
  private sacc = [0, 0]
  private saccTarget = [0, 0]
  private saccNext = 0
  private glance: Damped[] = [damped(), damped()]
  private glanceTarget = [0, 0]
  private glanceNext = 0
  private glanceUntil = -1
  private doubleQueued = false

  constructor(config: IdleConfig) {
    this.config = config
    this.reset(config.seed)
  }

  reset(seed: number): void {
    this.seed = seed | 0
    const s = this.seed
    this.t = 0
    this.rShift = rng(s * 7 + 1)
    this.rTilt = rng(s * 7 + 2)
    this.rSaccade = rng(s * 7 + 3)
    this.rGlance = rng(s * 7 + 4)
    this.rBlink = rng(s * 7 + 5)
    this.breathPhase = rng(s * 7 + 6)() * TAU
    this.shift = damped()
    this.shiftTarget = 0
    this.tilt = [damped(), damped(), damped()]
    this.tiltTarget = [0, 0, 0]
    this.sacc = [0, 0]
    this.saccTarget = [0, 0]
    this.glance = [damped(), damped()]
    this.glanceTarget = [0, 0]
    this.glanceUntil = -1
    this.doubleQueued = false
    const c = this.config
    this.shiftNext = between(this.rShift, c.sway.shiftInterval) * 0.5
    this.tiltNext = between(this.rTilt, c.head.tiltInterval) * 0.5
    this.saccNext = between(this.rSaccade, c.gaze.saccadeInterval)
    this.glanceNext = between(this.rGlance, c.gaze.glanceInterval)
  }

  /** Seconds until the next automatic blink (seeded). */
  nextBlinkDelay(): number {
    if (this.doubleQueued) {
      this.doubleQueued = false
      return 0.22 + this.rBlink() * 0.12
    }
    if (this.rBlink() < this.config.blink.doubleChance) this.doubleQueued = true
    return between(this.rBlink, this.config.blink.interval)
  }

  private n(channel: number, freq: number): number {
    return drift(this.seed * 131 + channel * 977, this.t * freq)
  }

  update({ dt, gazeMode }: MotionContext, f: MotionFrame): void {
    const c = this.config
    this.t += dt
    const t = this.t
    const I = Math.max(0, c.intensity) * this.weight

    // ---- breathing: chest and upper torso, neck cancels most of the pitch
    const b = c.breathing
    const rate = (b.rate / 60) * (1 + b.rateVariation * this.n(1, 0.05))
    this.breathPhase += TAU * rate * dt
    const inhale = breath(this.breathPhase) * I * b.intensity
    f.add('spine', -inhale * b.spine, 0, 0)
    f.add('chest', -inhale * b.chest, 0, 0)
    f.add('upperChest', -inhale * b.chest * 0.8, 0, 0)
    f.add('neck', inhale * (b.spine + b.chest * 1.8) * b.neckCompensation, 0, 0)
    f.addPair('leftShoulder', 0, 0, inhale * b.shoulders)
    f.addPair('leftUpperArm', 0, 0, -inhale * b.shoulders * 0.75)

    // ---- weight shift and sway: hips rotate, legs counter-rotate (feet stay planted)
    const s = c.sway
    if (t >= this.shiftNext) {
      const side = this.shiftTarget === 0 ? (this.rShift() < 0.5 ? -1 : 1) : -Math.sign(this.shiftTarget)
      this.shiftTarget = this.rShift() < 0.2 ? 0 : side * (0.35 + 0.65 * this.rShift())
      this.shiftNext = t + between(this.rShift, s.shiftInterval)
    }
    const shift = smoothDamp(this.shift, this.shiftTarget, s.shiftSmoothing, dt)
    const si = I * s.intensity
    const roll = (shift * s.hipsRoll + this.n(2, s.driftFrequency) * s.drift) * si
    const yaw = (shift * s.hipsYaw * 0.5 + this.n(3, s.driftFrequency * 0.8) * s.drift) * si
    const pitch = this.n(4, s.driftFrequency * 0.6) * s.drift * 0.4 * si
    f.add('hips', pitch, yaw, roll)
    f.add('leftUpperLeg', -pitch, -yaw, -roll)
    f.add('rightUpperLeg', -pitch, -yaw, -roll)
    f.add('spine', -pitch * s.spineCounter * 0.5, -yaw * s.spineCounter * 0.4, -roll * s.spineCounter * 0.6)
    f.add('chest', 0, -yaw * s.spineCounter * 0.3, -roll * s.spineCounter * 0.4)

    // ---- head: slow drift + occasional re-orientation + partial follow of glances
    const h = c.head
    if (t >= this.tiltNext) {
      const neutral = this.rTilt() < 0.3
      this.tiltTarget = neutral ? [0, 0, 0] : [signed(this.rTilt) * h.tiltPitch, signed(this.rTilt) * h.tiltYaw, signed(this.rTilt) * h.tiltRoll]
      this.tiltNext = t + between(this.rTilt, h.tiltInterval)
    }
    const hi = I * h.intensity
    const tp = smoothDamp(this.tilt[0]!, this.tiltTarget[0]!, h.smoothing, dt)
    const ty = smoothDamp(this.tilt[1]!, this.tiltTarget[1]!, h.smoothing, dt)
    const tr = smoothDamp(this.tilt[2]!, this.tiltTarget[2]!, h.smoothing, dt)
    const g = this.updateGaze(dt, gazeMode, f, I)
    const hp = (tp + this.n(5, h.driftFrequency) * h.drift * 0.7) * hi + g[1] * 46 * DEG * h.followGaze * I
    const hy = (ty + this.n(6, h.driftFrequency * 0.85) * h.drift) * hi + g[0] * 56 * DEG * h.followGaze * I
    const hr = (tr + this.n(7, h.driftFrequency * 0.7) * h.drift * 0.6) * hi
    const ns = h.neckShare
    f.add('neck', hp * ns, hy * ns, hr * ns)
    f.add('head', hp * (1 - ns), hy * (1 - ns), hr * (1 - ns))

    // ---- shoulders and arms: independent left/right micro-motion
    const a = c.arms
    const ai = I * a.intensity
    for (const [side, k] of [['left', 0], ['right', 1]] as const) {
      const mirror = side === 'left' ? 1 : -1
      const ch = 10 + k * 10
      const add = (bone: string, x: number, y: number, z: number) => f.add((side + bone) as BoneName, x, y * mirror, z * mirror)
      add('Shoulder', 0, 0, this.n(ch, a.frequency * 0.7) * a.shoulder * ai)
      add('UpperArm', 0, this.n(ch + 1, a.frequency) * a.upperArm * 0.8 * ai, this.n(ch + 2, a.frequency * 0.9) * a.upperArm * ai)
      add('LowerArm', 0, this.n(ch + 3, a.frequency * 1.1) * a.lowerArm * ai, 0)

      // ---- hands and fingers: relaxed curl with slow, slightly desynchronised motion
      const hd = c.hands
      const hk = I * hd.intensity
      add('Hand', this.n(ch + 4, hd.frequency) * hd.wrist * 0.6 * hk, 0, this.n(ch + 5, hd.frequency * 0.8) * hd.wrist * hk)
      const handN = this.n(ch + 6, hd.frequency)
      FINGERS.forEach((finger, i) => {
        const wave = handN * 0.7 + this.n(ch + 7 + i, hd.frequency * 1.3) * 0.3
        const curl = (hd.curl + i * hd.curlSpread + wave * hd.fingerNoise) * hk
        for (const [joint, w] of JOINTS) add(finger + joint, 0, 0, -curl * w)
      })
      const thumb = (hd.thumb + handN * hd.fingerNoise * 0.5) * hk
      add('ThumbProximal', 0, -thumb * 0.6, -thumb * 0.3)
      add('ThumbDistal', 0, -thumb * 0.4, 0)
    }
  }

  /** Micro-saccades always; glances only when gaze is free. Returns the glance (for head follow). */
  private updateGaze(dt: number, mode: 'free' | 'locked', f: MotionFrame, I: number): [number, number] {
    const g = this.config.gaze
    const t = this.t
    if (t >= this.saccNext) {
      this.saccTarget = [signed(this.rSaccade) * g.saccadeSize, signed(this.rSaccade) * g.saccadeSize * 0.6]
      this.saccNext = t + between(this.rSaccade, g.saccadeInterval)
    }
    const k = dt > 0 ? 1 - Math.exp(-dt / 0.035) : 0
    this.sacc[0]! += (this.saccTarget[0]! - this.sacc[0]!) * k
    this.sacc[1]! += (this.saccTarget[1]! - this.sacc[1]!) * k
    f.saccade[0] += this.sacc[0]! * Math.min(1, I)
    f.saccade[1] += this.sacc[1]! * Math.min(1, I)

    const free = g.auto && mode === 'free'
    if (!free) {
      this.glanceTarget = [0, 0]
      this.glanceUntil = -1
      if (t >= this.glanceNext) this.glanceNext = t + between(this.rGlance, g.glanceInterval)
    } else if (this.glanceUntil < 0 && t >= this.glanceNext) {
      this.glanceTarget = [(this.rGlance() < 0.5 ? -1 : 1) * (0.4 + 0.6 * this.rGlance()) * g.glanceX, signed(this.rGlance) * g.glanceY]
      this.glanceUntil = t + between(this.rGlance, g.glanceHold)
      if (this.rGlance() < g.glanceBlinkChance) f.blink = true
    } else if (this.glanceUntil >= 0 && t >= this.glanceUntil) {
      this.glanceTarget = [0, 0]
      this.glanceUntil = -1
      this.glanceNext = t + between(this.rGlance, g.glanceInterval)
    }
    const gx = smoothDamp(this.glance[0]!, this.glanceTarget[0]!, 0.11, dt) * Math.min(1, I)
    const gy = smoothDamp(this.glance[1]!, this.glanceTarget[1]!, 0.11, dt) * Math.min(1, I)
    f.glance[0] += gx
    f.glance[1] += gy
    return [gx, gy]
  }
}
