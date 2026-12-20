// Avatar behavior execution. The performer turns one ResponsePlan into Behavior Controller
// intents plus speech (paired audio through the shared AudioPlayer, or subtitle-only text).
// It never touches bones, never starts a second audio track, and never changes behavior
// while speech is being delivered.
import type { AnimationState } from '../engine/animation/types.ts'
import type { AudioPlayer } from '../engine/audio/AudioPlayer.ts'
import type { BehaviorController, BehaviorIntent, BehaviorPhase, BehaviorState } from '../engine/behavior/BehaviorController.ts'
import type { ResponsePlan } from './decisions.ts'

export interface PerformerStatus {
  planId: string | null
  planLabel: string | null
  intent: BehaviorIntent
  phase: BehaviorPhase
  expression: string
  animation: AnimationState
  speech: {
    mode: 'audio' | 'text' | 'loading' | null
    audioName: string | null
    playing: boolean
    time: number
    duration: number
  }
  /** Caption for the program output (null when nothing is being said). */
  subtitle: string | null
}

export interface AvatarPerformer {
  /** Start a plan. Callers start a new plan only when not busy (or after interrupt()). */
  perform(plan: ResponsePlan): void
  /** Advance; true exactly once when the current plan has finished. */
  update(now: number): boolean
  readonly busy: boolean
  /** Speech is being prepared or delivered. Never interrupted. */
  readonly speaking: boolean
  /** Drop the current (interruptible) reaction so a more important plan can start. */
  interrupt(): void
  /** Airina is holding a non-idle pose that will not end by itself. */
  readonly needsRest: boolean
  /** Return to the natural Living Idle. */
  rest(): void
  /** End everything now (session end): voice off, idle. */
  stop(): void
  status(): PerformerStatus
}

export interface PerformerPorts {
  behavior: BehaviorController
  player: AudioPlayer
  audioFor(lineId: string): Blob | undefined
  audioName(lineId: string): string
  animation(): AnimationState
  expressionLabel(): string
  clock(): number
  error(message: string): void
}

/** Reading time for subtitle-only speech (Thai ≈ 13 characters per second). */
export const textDurationMs = (text: string): number => Math.min(9000, Math.max(2600, 1400 + [...text].length * 75))

export class BehaviorPerformer implements AvatarPerformer {
  private plan: ResponsePlan | null = null
  private stage: 'idle' | 'loading' | 'running' = 'idle'
  private mode: 'audio' | 'text' | null = null
  private loadStarted = 0
  private runStarted = 0
  private textMs = 0
  private sawVoice = false
  private token = 0
  private subtitle: string | null = null
  private subtitleUntil = 0
  private audioName: string | null = null
  private bstate: BehaviorState = { intent: 'idle', phase: 'idle', speaking: false }
  private readonly unsubscribe: () => void
  private readonly ports: PerformerPorts

  constructor(ports: PerformerPorts) {
    this.ports = ports
    this.unsubscribe = ports.behavior.subscribe((s) => { this.bstate = s })
  }

  get busy(): boolean { return !!this.plan }
  get speaking(): boolean { return !!this.plan?.speech }
  get needsRest(): boolean {
    const { intent, phase } = this.bstate
    return !this.plan && intent !== 'idle' && phase !== 'hold' && phase !== 'gesture'
  }

  perform(plan: ResponsePlan): void {
    const token = ++this.token
    const now = this.ports.clock()
    this.plan = plan
    this.mode = null
    this.subtitle = null
    this.audioName = null
    const lineId = plan.speech?.audio ? plan.speech.lineId : null
    const blob = lineId ? this.ports.audioFor(lineId) : undefined
    if (!lineId || !blob) return this.begin(false)
    // Load the paired audio first; nothing else is playing (plans run one at a time).
    this.stage = 'loading'
    this.loadStarted = now
    this.audioName = this.ports.audioName(lineId)
    this.ports.player
      .load(blob, this.audioName)
      .then(() => { if (token === this.token) this.begin(true) })
      .catch((e: unknown) => {
        if (token !== this.token) return
        this.ports.error('Speech audio could not load: ' + (e instanceof Error ? e.message : String(e)) + '. Showing text only.')
        this.begin(false)
      })
  }

  private begin(withAudio: boolean): void {
    const plan = this.plan
    if (!plan) return
    this.stage = 'running'
    this.runStarted = this.ports.clock()
    this.sawVoice = false
    if (withAudio) this.ports.player.setLoop(false)
    this.mode = plan.speech ? (withAudio ? 'audio' : 'text') : null
    this.subtitle = plan.speech?.text ?? null
    this.subtitleUntil = Infinity
    this.textMs = plan.speech && !withAudio ? textDurationMs(plan.speech.text) : 0
    // speak: true only with paired audio. Subtitle-only speech must never play whatever
    // audio happens to be loaded.
    this.ports.behavior.run({ intent: plan.intent, emotion: plan.emotion, intensity: plan.intensity, speak: withAudio })
  }

  update(now: number): boolean {
    if (now > this.subtitleUntil) this.subtitle = null
    const plan = this.plan
    if (!plan) return false
    if (this.stage === 'loading') {
      if (now - this.loadStarted > 8000) {
        this.token++
        this.ports.error('Speech audio took too long to load. Showing text only.')
        this.begin(false)
      }
      return false
    }
    const t = now - this.runStarted
    const gesturing = this.bstate.phase === 'gesture'
    if (this.mode === 'audio') {
      const playing = this.ports.player.playing
      if (playing) this.sawVoice = true
      // Finished when the voice played and stopped; or it never started (blocked by the browser).
      if (!(this.sawVoice && !playing) && !(!this.sawVoice && t > 5000)) return false
      if (!this.sawVoice) this.ports.error('The browser did not start the speech audio. Click the page, then try again.')
      this.subtitleUntil = now + 500
    } else if (this.mode === 'text') {
      if (t < this.textMs || (gesturing && t < this.textMs + 4000)) return false
      this.subtitleUntil = now + 250
    } else if (t < plan.holdMs || (gesturing && t < 6000)) return false
    this.plan = null
    this.stage = 'idle'
    return true
  }

  interrupt(): void {
    if (!this.plan || this.speaking) return
    this.token++
    this.plan = null
    this.stage = 'idle'
  }

  rest(): void {
    if (this.plan) return
    this.ports.behavior.run({ intent: 'idle' })
  }

  stop(): void {
    this.token++
    this.plan = null
    this.stage = 'idle'
    this.mode = null
    this.subtitle = null
    this.ports.behavior.run({ intent: 'idle' })
    this.ports.player.stop()
  }

  status(): PerformerStatus {
    const p = this.ports.player
    return {
      planId: this.plan?.id ?? null,
      planLabel: this.plan?.label ?? null,
      intent: this.bstate.intent,
      phase: this.bstate.phase,
      expression: this.ports.expressionLabel(),
      animation: this.ports.animation(),
      speech: {
        mode: this.stage === 'loading' ? 'loading' : this.plan ? this.mode : null,
        audioName: this.audioName,
        playing: p.playing,
        time: p.time,
        duration: p.duration,
      },
      subtitle: this.subtitle,
    }
  }

  dispose(): void {
    this.token++
    this.unsubscribe()
  }
}
