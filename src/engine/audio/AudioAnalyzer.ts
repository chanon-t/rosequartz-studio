// Shared time and frequency analysis. Read on demand, no timers.
import type { Spectrum } from './types.ts'

export class AudioAnalyzer {
  readonly node: AnalyserNode
  private readonly buf: Float32Array<ArrayBuffer>
  private readonly bins: Float32Array<ArrayBuffer>
  private readonly frame: Spectrum

  /** `fftSize` 1024 ≈ 21 ms at 48 kHz: short enough for syllables, long enough to be stable. */
  constructor(ctx: BaseAudioContext, fftSize = 1024) {
    this.node = ctx.createAnalyser()
    this.node.fftSize = fftSize
    this.node.smoothingTimeConstant = 0
    this.buf = new Float32Array(fftSize)
    this.bins = new Float32Array(this.node.frequencyBinCount)
    this.frame = { bins: this.bins, binHz: ctx.sampleRate / fftSize }
  }

  spectrum(): Spectrum {
    this.node.getFloatFrequencyData(this.bins)
    return this.frame
  }

  /** RMS of the latest window, 0 (silence) … 1 (full-scale square wave). */
  rms(): number {
    this.node.getFloatTimeDomainData(this.buf)
    let sum = 0
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i]! * this.buf[i]!
    return Math.sqrt(sum / this.buf.length)
  }

  dispose(): void {
    this.node.disconnect()
  }
}
