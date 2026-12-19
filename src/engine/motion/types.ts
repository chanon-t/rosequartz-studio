// Motion engine types. The schema lives in the engine; tuning values live in src/data/motions/.
import type { VRMHumanBoneName } from '@pixiv/three-vrm'

export type BoneName = VRMHumanBoneName
/** [min, max] in seconds. */
export type Interval = [number, number]

/**
 * Procedural idle configuration. Angles are radians, times are seconds, rates are per minute.
 * Category `intensity` values multiply the per-channel amplitudes; `intensity` at the top level
 * multiplies everything. All values are experimental and meant to be tuned (see README → Motion Lab).
 */
export interface IdleConfig {
  /** Random seed: the same seed and settings give the same event sequence. */
  seed: number
  /** Motion time scale (does not affect spring physics). */
  speed: number
  /** Overall motion intensity (0 = still). */
  intensity: number
  breathing: {
    intensity: number
    /** Breaths per minute. */
    rate: number
    /** 0–1, slow random variation of the breathing rate. */
    rateVariation: number
    /** Chest/upper chest pitch on inhale. */
    chest: number
    spine: number
    /** Shoulder lift on inhale. */
    shoulders: number
    /** 0–1, how much the neck cancels chest pitch so the head stays steady. */
    neckCompensation: number
  }
  sway: {
    intensity: number
    /** Hip roll at a full weight shift. */
    hipsRoll: number
    hipsYaw: number
    /** 0–1, upper body counter-rotation that keeps the head above the hips. */
    spineCounter: number
    /** Slow continuous drift amplitude. */
    drift: number
    /** Drift frequency (Hz). */
    driftFrequency: number
    /** Time between weight shifts. */
    shiftInterval: Interval
    /** Weight-shift smoothing time. */
    shiftSmoothing: number
  }
  head: {
    intensity: number
    drift: number
    driftFrequency: number
    /** Time between small head re-orientations. */
    tiltInterval: Interval
    tiltYaw: number
    tiltPitch: number
    tiltRoll: number
    smoothing: number
    /** 0–1, share of head motion carried by the neck. */
    neckShare: number
    /** 0–1, how much the head follows automatic eye glances. */
    followGaze: number
  }
  arms: {
    intensity: number
    shoulder: number
    upperArm: number
    lowerArm: number
    frequency: number
  }
  hands: {
    intensity: number
    wrist: number
    /** Relaxed finger curl per joint (index finger). */
    curl: number
    /** Extra curl per finger towards the little finger. */
    curlSpread: number
    fingerNoise: number
    thumb: number
    frequency: number
  }
  gaze: {
    /** Occasional automatic glances (only when gaze is centred and not tracking). */
    auto: boolean
    saccadeInterval: Interval
    /** Micro-saccade size in normalised gaze units (1 = full eye range). */
    saccadeSize: number
    glanceInterval: Interval
    glanceHold: Interval
    glanceX: number
    glanceY: number
    /** 0–1, chance of a blink when a glance starts. */
    glanceBlinkChance: number
  }
  blink: {
    /** Time between automatic blinks while Living Idle runs. */
    interval: Interval
    /** 0–1, chance of a quick second blink. */
    doubleChance: number
  }
  physics: {
    /** VRM spring bones (hair, clothing). */
    springs: boolean
  }
}

/** How automatic gaze may behave this frame (see Viewer gaze priority). */
export type GazeMode = 'free' | 'locked'
