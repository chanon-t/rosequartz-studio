// Intent-level orchestration. The host supplies animation, expression and audio ports.
// All time advances through the existing Viewer frame loop.
import type { ExpressionName, Gaze } from '../expressions.ts'
import type { AnimationState } from '../animation/types.ts'

export type BehaviorIntent = 'idle' | 'greeting' | 'talking' | 'listening' | 'thinking' | 'laugh' | 'thankYou' | 'surprised'
export type BehaviorEmotion = Extract<ExpressionName, 'neutral' | 'happy' | 'relaxed' | 'angry' | 'sad' | 'surprised'>
export interface BehaviorRequest {
  intent: BehaviorIntent
  emotion?: BehaviorEmotion
  intensity?: number
  /** Play the prepared voice, or continue an active utterance. */
  speak?: boolean
  /** Only prepared narration may combine a normally silent gesture with speech. */
  narration?: boolean
}
export type BehaviorPhase = 'idle' | 'gesture' | 'talking' | 'listening' | 'hold'
export interface BehaviorState {
  intent: BehaviorIntent
  phase: BehaviorPhase
  speaking: boolean
}
interface BehaviorPorts {
  expression(emotion: BehaviorEmotion, intensity: number, gaze: Gaze, track: boolean): void
  playClip(id: string, loop: boolean): void
  stopClip(): void
  animation(): AnimationState
  voiceLoaded(): boolean
  playVoice(): Promise<void>
  stopVoice(): void
  voicePlaying(): boolean
  error(message: string): void
}

export const BEHAVIOR_PRESETS = {
  idle: { emotion: 'relaxed', intensity: .22 },
  greeting: { emotion: 'happy', intensity: .75, clip: 'gesture.wave' },
  talking: { emotion: 'relaxed', intensity: .35, clip: 'talking.rest' },
  listening: { emotion: 'relaxed', intensity: .18, clip: 'head.nod' },
  thinking: { emotion: 'neutral', intensity: 1, clip: 'pose.thinking' },
  laugh: { emotion: 'happy', intensity: 1, clip: 'reaction.laugh' },
  thankYou: { emotion: 'happy', intensity: .7, clip: 'gesture.thanks' },
  surprised: { emotion: 'surprised', intensity: .8, clip: 'reaction.surprised' },
} satisfies Record<BehaviorIntent, { emotion: BehaviorEmotion; intensity: number; clip?: string }>

const SPEECH = new Set<BehaviorIntent>(['greeting', 'talking', 'thankYou'])
const NARRATION_GESTURES = new Set<BehaviorIntent>(['thinking', 'laugh', 'surprised'])
const NARRATION_INTENSITY: Record<BehaviorEmotion, number> = {
  neutral: 1, relaxed: .35, happy: .8, sad: .7, angry: .7, surprised: .8,
}

export class BehaviorController {
  private current: BehaviorState = { intent: 'idle', phase: 'idle', speaking: false }
  private elapsed = 0
  private narrationExpression: { emotion: BehaviorEmotion; intensity: number } | null = null
  private voicePending = false
  private voiceOwned = false
  private startedVoice = false
  private generation = 0
  private active = false
  private listeners = new Set<(s: BehaviorState) => void>()
  private readonly ports: BehaviorPorts

  constructor(ports: BehaviorPorts) { this.ports = ports }

  subscribe(fn: (s: BehaviorState) => void): () => void {
    this.listeners.add(fn)
    fn(this.current)
    return () => this.listeners.delete(fn)
  }
  private publish(patch: Partial<BehaviorState>): void {
    const next = { ...this.current, ...patch }
    if (next.intent === this.current.intent && next.phase === this.current.phase && next.speaking === this.current.speaking) return
    this.current = next
    for (const fn of this.listeners) fn(next)
  }
  private phase(phase: BehaviorPhase): void {
    this.elapsed = 0
    this.publish({ phase })
  }
  private endVoice(): void {
    this.generation++
    if (this.voiceOwned) this.ports.stopVoice()
    this.voiceOwned = false
    this.voicePending = false
    this.publish({ speaking: false })
  }

  /** Latest visual intent wins. Speech-to-speech transitions keep the active voice. */
  run(request: BehaviorRequest): void {
    const { intent } = request
    const wantsVoice = !!request.speak && (SPEECH.has(intent) || (request.narration === true && NARRATION_GESTURES.has(intent))) && this.ports.voiceLoaded()
    const continueVoice = wantsVoice && this.voiceOwned && (this.voicePending || this.ports.voicePlaying())
    if (!continueVoice) {
      this.endVoice()
      // A manually playing voice is interrupted when the lab takes ownership.
      if (this.ports.voicePlaying()) this.ports.stopVoice()
    }
    this.active = true
    this.startedVoice = continueVoice
    const preset = BEHAVIOR_PRESETS[intent]
    const emotion = request.emotion ?? preset.emotion
    const intensity = Number.isFinite(request.intensity) ? Math.min(1, Math.max(0, request.intensity!))
      : request.narration ? NARRATION_INTENSITY[emotion] : preset.intensity
    this.narrationExpression = request.narration ? { emotion, intensity } : null
    this.ports.expression(emotion, intensity, intent === 'thinking' ? [.16, .10] : [0, 0], intent !== 'thinking')
    this.publish({ intent })
    if ('clip' in preset) {
      this.ports.playClip(preset.clip, intent === 'talking')
      this.phase(intent === 'talking' ? 'talking' : 'gesture')
    } else {
      this.ports.stopClip()
      this.phase('idle')
    }
    if (wantsVoice && !continueVoice) {
      const token = this.generation
      this.startedVoice = true
      this.voiceOwned = this.voicePending = true
      // Called synchronously by UI, so browser user-activation is available.
      void this.ports.playVoice().then(() => {
        if (token === this.generation) this.voicePending = false
      }).catch((e: unknown) => {
        if (token !== this.generation) return
        this.voicePending = this.voiceOwned = false
        this.ports.error(e instanceof Error ? e.message : String(e))
      })
    }
  }

  update(dt: number): void {
    if (!this.active) return
    this.elapsed += Math.max(0, dt)
    const speaking = this.voiceOwned && this.ports.voicePlaying()
    this.publish({ speaking })
    if (this.voiceOwned && !this.voicePending && !speaking) this.voiceOwned = false
    const voice = this.voiceOwned || this.voicePending
    const anim = this.ports.animation()
    switch (this.current.phase) {
      case 'gesture':
        if (anim.playing) return
        if (this.current.intent === 'listening') this.phase('listening')
        else if (voice) {
          if (this.narrationExpression && this.current.intent === 'thinking') {
            const { emotion, intensity } = this.narrationExpression
            this.ports.expression(emotion, intensity, [0, 0], true)
          }
          this.ports.playClip('talking.rest', true)
          this.phase('talking')
        } else this.phase('hold')
        break
      case 'talking':
        if (!voice && this.elapsed >= .25) {
          // With no audio, the manual speaking demo lasts a few seconds.
          if (this.current.intent === 'talking' && this.elapsed < 3 && !this.startedVoice) return
          this.ports.stopClip()
          this.phase('hold')
        }
        break
      case 'hold':
        if (this.elapsed >= .45) this.run({ intent: 'idle' })
        break
    }
  }

  /** Release ownership when exiting the lab; manual controls take over. */
  release(): void {
    if (!this.active) return
    this.active = false
    this.endVoice()
    this.ports.stopClip()
    this.publish({ intent: 'idle', phase: 'idle' })
  }
}
