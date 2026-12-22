// The authored emote is additive over the shared idle/posture/clip pipeline.
// AnimationPlayer owns transport. No second clock, model, renderer or audio.
import type { VRM } from '@pixiv/three-vrm'
import { createDelightedEngine, type DelightedEngine } from './delighted.js'
import type { AnimationState } from '../types.ts'
import type { MotionController } from '../../motion/MotionController.ts'
import type { Gaze, Weights } from '../../expressions.ts'

export const DELIGHTED_CLIP_ID = 'story.delighted'

export class DelightedLayer {
  private engine: DelightedEngine = createDelightedEngine()
  private model: VRM | null = null
  private time = 0
  private selected = false

  get active(): boolean { return this.engine.active }
  get lid(): number { return this.engine.lid }

  reset(): void {
    this.engine.stop(true)
    this.selected = false
    this.time = 0
    this.model = null
  }

  /** Replaying / seeking reinitializes the spring state, not the audio. */
  restart(): void { this.reset() }

  update(dt: number, state: AnimationState, motion: MotionController['performanceContext'], desk: boolean, speaking: boolean): void {
    if (!motion.vrm) { this.reset(); return }
    const selected = state.id === DELIGHTED_CLIP_ID && (state.playing || state.paused) && !state.ended
    if (selected) {
      const jump = state.time - this.time
      if (!this.selected || this.model !== motion.vrm || jump < 0 || jump > Math.max(.001, dt * state.speed + .001)) {
        this.engine.stop(true)
        this.engine.play('emote.delighted')
        // On scrubbing / model replacement, rebuild the spring history against
        // the current base pose. Restore that pose before every simulation step.
        const base = [...motion.ref.values()].map(({ node }) => ({ node, q: node.quaternion.clone(), p: node.position.clone() }))
        let remaining = state.time
        while (remaining > 1 / 120) {
          this.engine.step(1 / 120, motion, desk, speaking)
          for (const { node, q, p } of base) { node.quaternion.copy(q); node.position.copy(p) }
          remaining -= 1 / 120
        }
        this.engine.step(remaining, motion, desk, speaking)
      } else this.engine.step(Math.max(0, jump), motion, desk, speaking)
      this.model = motion.vrm
      this.time = state.time
    } else if (this.engine.active) {
      if (this.selected) this.engine.stop()
      this.engine.step(dt, motion, desk, speaking)
    }
    this.selected = selected
  }

  expression(weights: Weights): Weights { return this.engine.expression(weights, true) }
  gaze(gaze: Gaze, still: Gaze): Gaze { return this.engine.gaze(gaze, still) }
}
