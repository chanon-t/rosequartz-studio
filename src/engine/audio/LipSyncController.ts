// Amplitude → mouth weight:
//   RMS → noise gate → sensitivity mapping → attack/release smoothing → max clamp → 0–1
// Frame-rate independent (exponential smoothing on real dt). Implements the Viewer's MouthLayer.
import { clamp, type Weights } from '../expressions.ts'
import { speakingWeights } from './mouth.ts'
import { estimateVowels, OPEN_A, type VowelMix } from './vowels.ts'
import type { AmplitudeSource, ExpressionMouth, LipSyncConfig, MouthLayer } from './types.ts'

/** Below this the envelope counts as closed and the layer hands the mouth back. */
const CLOSED = 0.002

export class LipSyncController implements MouthLayer {
  /** Lip sync on/off (audio keeps playing when off). */
  enabled = true
  config: LipSyncConfig
  expressionMouth: ExpressionMouth
  /** Last measured RMS (for meters). */
  level = 0
  /** Smoothed opening before the maximum clamp. */
  private env = 0

  private readonly mix: VowelMix = [...OPEN_A]
  private readonly targetMix: VowelMix = [...OPEN_A]
  private revision?: number
  private source: AmplitudeSource

  constructor(source: AmplitudeSource, config: LipSyncConfig, expressionMouth: ExpressionMouth) {
    this.source = source
    this.config = { ...config }
    this.expressionMouth = { ...expressionMouth }
  }

  /** Swap the audio source (e.g. a future TTS stream) without touching the viewer. */
  setSource(source: AmplitudeSource): void {
    this.source = source
    this.reset()
  }

  /** Normalized shape fractions. Multiply by mouth to get live speech weights. */
  get shape(): Readonly<VowelMix> {
    return this.config.mode === 'vowels' ? this.mix : OPEN_A
  }

  private clearShape(): void {
    for (let i = 0; i < this.mix.length; i++) this.mix[i] = this.targetMix[i] = OPEN_A[i]!
  }

  /** Current mouth weight 0–1 (0 when disabled). */
  get mouth(): number {
    return this.enabled ? Math.min(this.env, clamp(this.config.maxOpen)) : 0
  }

  get active(): boolean {
    return this.enabled && (this.source.playing || this.env > CLOSED)
  }

  update(dt: number): void {
    if (this.revision !== this.source.revision) {
      this.revision = this.source.revision
      if (this.config.mode === 'vowels') this.reset()
    }
    const c = this.config
    const rms = this.source.playing ? this.source.rms() : 0
    this.level = rms
    const span = Math.max(1e-4, c.fullOpen - c.gate)
    const target = clamp((Math.max(0, rms - c.gate) / span) * c.sensitivity)
    const tau = (target > this.env ? c.attack : c.release) / 1000
    const a = tau > 0 ? 1 - Math.exp(-dt / tau) : 1
    this.env += (target - this.env) * a
    if (this.env < 1e-4) this.env = 0

    if (!this.enabled || c.mode !== 'vowels' || this.env <= CLOSED) {
      this.clearShape()
      return
    }
    // During short silences release the existing shape without switching back to A.
    if (target <= 0) return
    const spectrum = this.source.spectrum?.()
    if (!spectrum) {
      this.clearShape() // RMS-only source
      return
    }
    if (!estimateVowels(spectrum, this.targetMix)) return
    const blend = 1 - Math.exp(-dt / 0.038)
    for (let i = 0; i < this.mix.length; i++) {
      this.mix[i] = this.mix[i]! + (this.targetMix[i]! - this.mix[i]!) * blend
    }
  }

  apply(weights: Weights, rose: boolean): { weights: Weights; opening: number } {
    return { weights: speakingWeights(weights, this.mouth, rose, this.expressionMouth, this.shape), opening: 0 }
  }

  /** Drop the envelope and shape when audio changes. */
  reset(): void {
    this.revision = this.source.revision
    this.clearShape()
    this.env = 0
    this.level = 0
  }
}
