import type { Gaze, Weights } from '../../expressions.ts'
import type { MotionController } from '../../motion/MotionController.ts'

export interface DelightedEngine {
  active: boolean
  lid: number
  play(id: 'emote.delighted'): number
  stop(immediate?: boolean): void
  step(dt: number, motion: MotionController['performanceContext'], desk: boolean, speaking: boolean): void
  expression(weights: Weights, rose: boolean): Weights
  gaze(gaze: Gaze, still: Gaze): Gaze
}
export function createDelightedEngine(): DelightedEngine
export const DELIGHTED_DURATION: number
