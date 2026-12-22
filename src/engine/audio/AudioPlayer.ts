// Local audio playback with one Web Audio graph:
//   <audio> → MediaElementSource ─┬→ AudioAnalyzer (lip sync, before volume)
//                                 └→ GainNode (volume) → speakers
// One element and one graph per player, so there is never duplicate playback.
// The AudioContext is created on the first play (a user gesture) to satisfy autoplay rules.
import { AudioAnalyzer } from './AudioAnalyzer.ts'
import type { AmplitudeSource, Spectrum } from './types.ts'

export interface AudioPlayerState {
  name: string
  loaded: boolean
  playing: boolean
  duration: number
  loop: boolean
  volume: number
}

export class AudioPlayer implements AmplitudeSource {
  private readonly el: HTMLAudioElement
  private ctx: AudioContext | null = null
  private source: MediaElementAudioSourceNode | null = null
  private gain: GainNode | null = null
  private analyzer: AudioAnalyzer | null = null
  private url: string | null = null
  private listeners = new Set<(s: AudioPlayerState) => void>()
  private loadToken = 0
  private playToken = 0
  private disposed = false
  revision = 0
  name = ''
  private vol = 1

  constructor() {
    this.el = new Audio()
    this.el.preload = 'auto'
    this.el.addEventListener('seeking', this.onSeek)
    for (const ev of ['play', 'pause', 'ended', 'durationchange', 'emptied']) this.el.addEventListener(ev, this.emit)
  }

  private onSeek = () => { this.revision++ }

  private emit = () => {
    const s = this.state()
    for (const fn of this.listeners) fn(s)
  }

  /** Subscribe to discrete changes (load, play, pause, end, loop, volume). Called immediately. */
  onChange(fn: (s: AudioPlayerState) => void): () => void {
    this.listeners.add(fn)
    fn(this.state())
    return () => this.listeners.delete(fn)
  }

  state(): AudioPlayerState {
    return { name: this.name, loaded: this.loaded, playing: this.playing, duration: this.duration, loop: this.el.loop, volume: this.vol }
  }

  get loaded(): boolean { return !!this.url }
  /** The audio graph exists and runs (autoplay rules satisfied). */
  get unlocked(): boolean { return this.ctx?.state === 'running' }
  get ended(): boolean { return !!this.url && this.el.ended }
  get playing(): boolean { return !!this.url && !this.el.paused && !this.el.ended }
  get time(): number { return this.url ? this.el.currentTime : 0 }
  get duration(): number { return this.url && Number.isFinite(this.el.duration) ? this.el.duration : 0 }

  /**
   * Load a local file or blob (replaces the current audio). Rejects for formats the browser
   * cannot decode. Nothing leaves the machine: the bytes are played from an object URL.
   */
  async load(file: Blob, name = file instanceof File ? file.name : 'audio'): Promise<void> {
    const token = ++this.loadToken
    this.clear()
    const url = URL.createObjectURL(file)
    this.url = url
    this.name = name
    this.el.src = url
    try {
      await new Promise<void>((resolve, reject) => {
        const done = () => { off(); resolve() }
        const fail = () => { off(); reject(Error('This audio format is not supported by this browser.')) }
        const off = () => {
          this.el.removeEventListener('loadedmetadata', done)
          this.el.removeEventListener('error', fail)
        }
        this.el.addEventListener('loadedmetadata', done)
        this.el.addEventListener('error', fail)
        this.el.load()
      })
    } catch (e) {
      if (token === this.loadToken) this.clear()
      throw e
    }
    if (token !== this.loadToken) throw Error('Superseded by another file.')
    this.emit()
  }

  private ensureGraph(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext()
      this.source = ctx.createMediaElementSource(this.el)
      this.analyzer = new AudioAnalyzer(ctx)
      this.gain = ctx.createGain()
      this.gain.gain.value = this.vol
      this.source.connect(this.analyzer.node)
      this.source.connect(this.gain).connect(ctx.destination)
      this.ctx = ctx
    }
    return this.ctx
  }

  /**
   * Create and resume the audio graph from a user gesture (e.g. "Start simulation"), so
   * later playback started by timers is not blocked by autoplay rules.
   */
  prime(): void {
    if (this.disposed) return
    const ctx = this.ensureGraph()
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  }

  async play(): Promise<void> {
    if (!this.url || this.disposed) return
    const token = ++this.playToken
    const ctx = this.ensureGraph()
    if (ctx.state !== 'running') await ctx.resume()
    if (token !== this.playToken || this.disposed || !this.url) return
    if (this.el.ended) this.el.currentTime = 0
    try {
      await this.el.play()
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // paused/replaced meanwhile
      throw Error(e instanceof DOMException && e.name === 'NotAllowedError' ? 'The browser blocked playback. Click Play again.' : 'Could not play this audio.')
    }
  }

  pause(): void { this.playToken++; this.el.pause() }

  stop(): void {
    this.pause()
    if (this.url) this.el.currentTime = 0
    this.emit()
  }

  replay(): Promise<void> {
    if (this.url) this.el.currentTime = 0
    return this.play()
  }

  seek(t: number): void {
    if (this.url) this.el.currentTime = Math.min(Math.max(0, t), this.duration || 0)
  }

  setLoop(on: boolean): void {
    this.el.loop = on
    this.emit()
  }

  /** Speaker volume 0–1. Applied after the analyser, so lip sync strength does not change. */
  setVolume(v: number): void {
    this.vol = Math.min(1, Math.max(0, v))
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.015)
    this.emit()
  }

  rms(): number {
    return this.playing && this.analyzer ? this.analyzer.rms() : 0
  }

  spectrum(): Spectrum | null {
    return this.playing && this.analyzer ? this.analyzer.spectrum() : null
  }

  /** Remove the audio and release its object URL. */
  remove(): void {
    this.loadToken++
    this.clear()
    this.emit()
  }

  private clear(): void {
    this.revision++
    this.pause()
    if (this.url) {
      this.el.removeAttribute('src')
      this.el.load()
      URL.revokeObjectURL(this.url)
    }
    this.url = null
    this.name = ''
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.loadToken++
    this.clear()
    for (const ev of ['play', 'pause', 'ended', 'durationchange', 'emptied']) this.el.removeEventListener(ev, this.emit)
    this.el.removeEventListener('seeking', this.onSeek)
    this.listeners.clear()
    this.analyzer?.dispose()
    this.source?.disconnect()
    this.gain?.disconnect()
    void this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
