// Runtime capability profiles named by a character's visual profile (backend
// `expressionProfileId` / `motionProfileId`). They are keys into behavior that already exists
// in the engine, not scripts or coefficients. Unknown keys fall back to the generic VRM
// profiles, so a future character never inherits Airina's face morphs or pose tuning.
import { IDLE_PROFILES, loadIdle } from '../data/motions/idle.ts'
import type { IdleConfig } from '../engine/motion/types.ts'

export interface ExpressionProfile {
  id: string
  label: string
  /**
   * RoseQuartz rules: raw Fcl_* morphs, Happy lid and mouth rules, 1.57 m framing. When
   * false the engine drives standard VRM expressions only.
   */
  rose: boolean
  known: boolean
}

export interface MotionProfile {
  id: string
  label: string
  /** Approved seated and desk poses (needed by the Lavender Hour room). */
  seated: boolean
  /** Living Idle configuration for this character. */
  idle(): IdleConfig
  known: boolean
}

const EXPRESSIONS: Record<string, Omit<ExpressionProfile, 'id' | 'known'>> = {
  'airina-smile': { label: 'Airina Smile · RoseQuartz morphs', rose: true },
  'vrm-standard': { label: 'Standard VRM expressions', rose: false },
}

const MOTIONS: Record<string, Omit<MotionProfile, 'id' | 'known'>> = {
  // Airina's tuned Living Idle (editable in the Playground Motion tab) and seated staging.
  'airina-idle': { label: 'Airina Living Idle · seated staging', seated: true, idle: () => loadIdle().config },
  // Generic humanoid: shipped calm idle, standing only.
  'vrm-humanoid': { label: 'Generic VRM humanoid idle', seated: false, idle: () => IDLE_PROFILES.calm.config },
}

export function expressionProfile(id: string | undefined): ExpressionProfile {
  const known = !!id && id in EXPRESSIONS
  const key = known ? id! : 'vrm-standard'
  return { id: id || key, ...EXPRESSIONS[key]!, known }
}

export function motionProfile(id: string | undefined): MotionProfile {
  const known = !!id && id in MOTIONS
  const key = known ? id! : 'vrm-humanoid'
  return { id: id || key, ...MOTIONS[key]!, known }
}
