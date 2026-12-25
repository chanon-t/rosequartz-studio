// Response playback: performs backend responses on the avatar and acknowledges them.
//
//   snapshot.currentResponse (status ready, unseen ID)
//     → load audio (if any) → Behavior Controller intent + emotion (+ voice)
//     → ack "playing" once playback actually started
//     → ack "completed" after the audio or the silent behavior finished
//     → ack "failed" when playback cannot complete
//
// The backend owns scheduling; this class never queues. A response ID is performed at most
// once per session, so duplicate SSE snapshots, reconnects and React renders cannot replay
// audio. Behavior is semantic only (intent, emotion, speak): no bones are touched here.
//
// Roles. Exactly one view per session is the playback owner: it performs `ready` responses and
// sends every acknowledgement. A follower (the Live Studio monitor) mirrors the response the
// owner is already playing (status `playing`), with its own muted copy of the audio for lip
// sync, and never acknowledges. The backend accepts repeated acknowledgements, so it cannot
// tell owners apart: designating one owner is the Studio's job (see BroadcastOutputPage).
// Framework independent.
import type { AckStatus, Emotion, Intent, PlayableResponse } from '../api/types.ts'
import type { BehaviorRequest, BehaviorState } from '../engine/behavior/BehaviorController.ts'

export interface PlaybackPorts {
  behavior: { run(request: BehaviorRequest): void; subscribe(fn: (s: BehaviorState) => void): () => void }
  player: { load(blob: Blob, name?: string): Promise<void>; stop(): void; setLoop(on: boolean): void; readonly playing: boolean; readonly ended?: boolean; readonly time: number; readonly duration: number }
  fetchAudio(url: string, signal: AbortSignal): Promise<Blob>
  /** Deliver one acknowledgement (the caller retries the request, never the playback). */
  ack(responseId: string, status: AckStatus, reason?: string): Promise<void>
  clock(): number
  error(message: string): void
  changed(): void
}

export interface PlaybackStatus {
  responseId: string | null
  purpose?: PlayableResponse['purpose']
  stage: 'idle' | 'loading' | 'playing'
  mode: 'audio' | 'text' | 'silent' | null
  intent: Intent | null
  emotion: Emotion | null
  /** Caption for the program output (null when nothing is being said). */
  subtitle: string | null
  audio: { playing: boolean; time: number; duration: number }
  /** Responses performed this session. */
  performed: number
  role: PlaybackRole
}

/** Reading time for subtitle-only speech (Thai ≈ 13 characters per second). */
export const textDurationMs = (text: string): number => Math.min(9000, Math.max(2600, 1400 + [...text].length * 75))

export const PLAYBACK_LIMITS = {
  /** Audio must load within this time. */
  loadMs: 15_000,
  /** The browser must start the audio within this time. */
  startMs: 6_000,
  /** Silent reactions last at least this long (gestures may run a little longer). */
  reactMs: 2_400,
  /** Longest wait for a gesture to finish after the minimum. */
  gestureGraceMs: 4_000,
  /** Return to Living Idle after this long without a new response. */
  restMs: 900,
} as const

export type PlaybackRole = 'owner' | 'follower'

export interface PlaybackOptions {
  /** Internal timer period; 0 disables it (tests call tick()). */
  tickMs?: number
  role?: PlaybackRole
  /**
   * Owner only. A response already `playing` that this owner never started can only have been
   * orphaned by a reload of this owner (it is the only one that plays): report it failed so
   * the session continues instead of waiting for the acknowledgement timeout.
   */
  recoverOrphans?: boolean
  /** Wall clock (ms since epoch), compared with the backend's playedAt. */
  wallClock?: () => number
}

/** A follower skips responses that started this long before (plus their length) it saw them. */
const FOLLOW_GRACE_MS = 1500

interface Active {
  response: PlayableResponse
  mode: 'audio' | 'text' | 'silent' | null
  stage: 'loading' | 'playing'
  loadStarted: number
  started: number
  minMs: number
  sawVoice: boolean
  abort: AbortController
  /** Acknowledgements for this response, strictly in order. */
  acks: Promise<void>
  ackedPlaying: boolean
}

export class ResponsePlayback {
  private seen = new Set<string>()
  private active: Active | null = null
  private bstate: BehaviorState = { intent: 'idle', phase: 'idle', speaking: false }
  private subtitle: string | null = null
  private subtitleUntil = 0
  private restAt = 0
  private performed = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private stopped = false
  private readonly unsubscribe: () => void
  private readonly ports: PlaybackPorts
  readonly role: PlaybackRole
  private readonly recoverOrphans: boolean
  private readonly wallClock: () => number

  constructor(ports: PlaybackPorts, { tickMs = 100, role = 'owner', recoverOrphans = false, wallClock = Date.now }: PlaybackOptions = {}) {
    this.ports = ports
    this.role = role
    this.recoverOrphans = role === 'owner' && recoverOrphans
    this.wallClock = wallClock
    this.unsubscribe = ports.behavior.subscribe((s) => { this.bstate = s })
    if (tickMs > 0) this.timer = setInterval(() => this.tick(), tickMs)
  }

  /** Feed the latest backend currentResponse (from every snapshot or state fetch). */
  offer(r: PlayableResponse | null): void {
    if (this.stopped || !r) return
    if (this.active && this.active.response._id === r._id) return
    if (this.role === 'follower') return this.follow(r)
    if (r.status === 'playing' && this.recoverOrphans && !this.active && !this.seen.has(r._id)) {
      this.seen.add(r._id)
      void this.ports.ack(r._id, 'failed', 'playback_interrupted').catch(() => {})
      return
    }
    // Only a ready response that was never performed starts. A response already "playing"
    // on the server but unknown here (e.g. another tab) is never replayed.
    if (r.status !== 'ready' || this.seen.has(r._id) || this.active) return
    this.start(r)
  }

  /** Follower: mirror the response the owner is playing; a newer one replaces the current. */
  private follow(r: PlayableResponse): void {
    if (r.status !== 'playing' || this.seen.has(r._id)) return
    const played = r.playedAt ? Date.parse(r.playedAt) : NaN
    const length = r.audio?.durationMs ?? (r.text ? textDurationMs(r.text) : PLAYBACK_LIMITS.reactMs)
    if (Number.isFinite(played) && this.wallClock() - played > length + FOLLOW_GRACE_MS) {
      // Joined after it (probably) finished: do not start it now.
      this.seen.add(r._id)
      return
    }
    const current = this.active
    if (current) {
      current.abort.abort()
      this.ports.player.stop()
      this.active = null
    }
    this.start(r)
  }

  private start(r: PlayableResponse): void {
    this.seen.add(r._id)
    const now = this.ports.clock()
    const a: Active = { response: r, mode: null, stage: 'loading', loadStarted: now, started: 0, minMs: 0, sawVoice: false, abort: new AbortController(), acks: Promise.resolve(), ackedPlaying: false }
    this.active = a
    this.restAt = 0
    this.subtitle = null
    this.ports.changed()
    if (!r.audio) return this.begin(a, false)
    const url = r.audio.url
    this.ports
      .fetchAudio(url, a.abort.signal)
      .then((blob) => this.ports.player.load(blob, 'Response audio'))
      .then(() => { if (this.active === a) this.begin(a, true) })
      .catch((e: unknown) => {
        if (this.active !== a) return
        this.fail(a, 'audio_unavailable', 'Response audio could not load: ' + (e instanceof Error ? e.message : String(e)))
      })
  }

  private begin(a: Active, withAudio: boolean): void {
    const r = a.response
    a.stage = 'playing'
    a.started = this.ports.clock()
    a.mode = withAudio ? 'audio' : r.text ? 'text' : 'silent'
    a.minMs = withAudio ? 0 : r.text ? textDurationMs(r.text) : PLAYBACK_LIMITS.reactMs
    if (withAudio) this.ports.player.setLoop(false)
    this.subtitle = r.text ?? null
    this.subtitleUntil = Infinity
    // speak only with actual audio: subtitle-only speech must never play other audio.
    this.ports.behavior.run({
      intent: r.behavior.intent, emotion: r.behavior.emotion, speak: withAudio,
      ...(r.purpose === 'narration' ? { narration: true, gesture: r.behavior.gesture } : {}),
    })
    // Silent behavior starts now; audio counts as playing once the browser really plays it.
    if (!withAudio) this.acknowledge(a, 'playing')
    this.ports.changed()
  }

  private acknowledge(a: Active, status: AckStatus, reason?: string): void {
    if (this.role === 'follower') return
    if (status === 'playing') {
      if (a.ackedPlaying) return
      a.ackedPlaying = true
    }
    const id = a.response._id
    a.acks = a.acks.then(() => this.ports.ack(id, status, reason)).catch(() => {})
  }

  private finish(a: Active, now: number): void {
    this.acknowledge(a, 'playing')
    this.acknowledge(a, 'completed')
    this.performed++
    this.active = null
    this.subtitleUntil = now + (a.mode === 'audio' ? 500 : 250)
    this.restAt = now + PLAYBACK_LIMITS.restMs
    this.ports.changed()
  }

  private fail(a: Active, reason: string, message: string): void {
    a.abort.abort()
    this.ports.player.stop()
    // A follower's copy is only a monitor: it fails quietly (e.g. muted audio not unlocked).
    if (this.role === 'owner') this.ports.error(message)
    // "failed" is valid from ready or playing; no "playing" is sent for unstarted audio.
    this.acknowledge(a, 'failed', reason)
    this.active = null
    this.subtitle = null
    this.ports.behavior.run({ intent: 'idle' })
    this.ports.changed()
  }

  /** Advance (called by the internal timer; tests call it directly). */
  tick(now: number = this.ports.clock()): void {
    if (this.stopped) return
    if (now > this.subtitleUntil && this.subtitle !== null) {
      this.subtitle = null
      this.ports.changed()
    }
    const a = this.active
    if (!a) {
      // Nothing new arrived: return held poses (e.g. listening) to the natural Living Idle.
      if (this.restAt && now >= this.restAt) {
        this.restAt = 0
        const { intent, phase } = this.bstate
        if (intent !== 'idle' && phase !== 'gesture') this.ports.behavior.run({ intent: 'idle' })
      }
      return
    }
    if (a.stage === 'loading') {
      if (now - a.loadStarted > PLAYBACK_LIMITS.loadMs) this.fail(a, 'audio_load_timeout', 'Response audio took too long to load.')
      return
    }
    const t = now - a.started
    if (a.mode === 'audio') {
      const playing = this.ports.player.playing
      if (playing && !a.sawVoice) {
        a.sawVoice = true
        this.acknowledge(a, 'playing')
        this.ports.changed()
      }
      // Narration advances the program only on the media element's natural end.
      // A pause, decode error or interrupted output must not skip a story segment.
      if (a.response.purpose === 'narration' && this.ports.player.ended) return this.finish(a, now)
      if (!a.sawVoice) {
        if (t > PLAYBACK_LIMITS.startMs) this.fail(a, 'playback_not_started', 'The browser did not start the response audio. Click the page, then try again.')
        return
      }
      if (playing) return
      if (a.response.purpose === 'narration') {
        return this.fail(a, 'playback_interrupted', 'Narration stopped before the end. Resume the podcast to retry.')
      }
      return this.finish(a, now)
    }
    const gesturing = this.bstate.phase === 'gesture'
    if (t < a.minMs || (gesturing && t < a.minMs + PLAYBACK_LIMITS.gestureGraceMs)) return
    this.finish(a, now)
  }

  /** Session ended or failed: stop local playback immediately. No acknowledgement is sent. */
  stop(): void {
    const a = this.active
    this.active = null
    a?.abort.abort()
    this.subtitle = null
    this.restAt = 0
    this.ports.player.stop()
    this.ports.behavior.run({ intent: 'idle' })
    this.ports.changed()
  }

  status(): PlaybackStatus {
    const a = this.active
    const p = this.ports.player
    return {
      responseId: a?.response._id ?? null,
      purpose: a?.response.purpose,
      stage: a?.stage ?? 'idle',
      mode: a?.mode ?? null,
      intent: a?.response.behavior.intent ?? null,
      emotion: a?.response.behavior.emotion ?? null,
      subtitle: this.subtitle,
      audio: { playing: p.playing, time: p.time, duration: p.duration },
      performed: this.performed,
      role: this.role,
    }
  }

  /** Whether this response ID was already performed (or is being performed). */
  hasSeen(id: string): boolean { return this.seen.has(id) }

  dispose(): void {
    if (this.stopped) return
    this.stop()
    this.stopped = true
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.unsubscribe()
  }
}
