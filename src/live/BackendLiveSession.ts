// One backend live session as seen by the Studio. The backend owns the event queue, decisions
// and responses; this class only
//   · follows the session through SSE state snapshots (reconciling with GET /state after errors),
//   · sends mock audience events (test sessions; live sessions get real events from the
//     backend's TikTok connector),
//   · hands currentResponse to ResponsePlayback and delivers its acknowledgements,
//   · pages recent events/responses for the operator feed,
//   · ends the session.
// Framework independent.
import { api, ApiError, errorMessage } from '../api/client.ts'
import { AuthEventStream } from '../api/sse.ts'
import type { AckStatus, LiveEvent, LiveResponse, LiveState, SessionState } from '../api/types.ts'
import { toEventInput, type LiveEventInput, type LiveEventOrigin } from './events.ts'
import type { PlaybackSessionPorts } from './createLiveRuntime.ts'
import type { PlaybackStatus, ResponsePlayback } from './responsePlayback.ts'

export type Connection = 'connecting' | 'live' | 'reconnecting' | 'disconnected' | 'closed'

export interface SentEvent {
  externalEventId: string
  origin: LiveEventOrigin
}

/** `T` is the state the transport delivers: SessionState (operator) or BroadcastState. */
export interface LiveSnapshot<T extends LiveState = SessionState> {
  session: T['session']
  state: T | null
  connection: Connection
  /** Recent events, newest last (backend status included). */
  events: LiveEvent[]
  /** Recent responses, newest first. */
  responses: LiveResponse[]
  /** Origin of events this tab sent (manual / auto), by externalEventId. */
  origins: ReadonlyMap<string, LiveEventOrigin>
  playback: PlaybackStatus
  /** Mock events this tab sent (test sessions). */
  tallies: { sent: number; viewers: number; likes: number; coins: number }
  /** Recorded events seen in the feed while this tab followed the session (any source). */
  audience: AudienceTally
}

export interface AudienceTally {
  events: number
  viewers: number
  comments: number
  likes: number
  gifts: number
  follows: number
}

export interface LiveSessionOptions {
  /** Page recent events and responses for an operator feed (off for the broadcast output). */
  feed?: boolean
}

/** How the session is followed and acknowledged: with the operator login or a broadcast token. */
export interface LiveTransport<T extends LiveState> {
  state(id: string, signal?: AbortSignal): Promise<T>
  stream(id: string): AuthEventStream
  audio(url: string, signal?: AbortSignal): Promise<Blob>
  ack(id: string, responseId: string, status: AckStatus, reason?: string): Promise<unknown>
}

/** The operator Studio (Live Simulation, Live Studio). */
export const operatorTransport: LiveTransport<SessionState> = {
  state: (id, signal) => api.state(id, signal),
  // Authenticated fetch-based stream (EventSource cannot send the Authorization header).
  stream: (id) => new AuthEventStream(api.streamUrl(id)),
  audio: (url, signal) => api.audio(url, signal),
  ack: (id, rid, status, reason) => api.ack(id, rid, status, reason),
}

export interface LiveSessionDeps<T extends LiveState = SessionState> {
  transport: LiveTransport<T>
  playback(ports: PlaybackSessionPorts): ResponsePlayback
  error(message: string): void
  /** Coin value of a mock gift (for the operator's tally only). */
  giftValue(name: string): number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const FEED_EVENTS = 60
const FEED_RESPONSES = 20

export class BackendLiveSession<T extends LiveState = SessionState> {
  readonly id: string
  private session: T['session']
  private state: T | null = null
  private connection: Connection = 'connecting'
  private events: LiveEvent[] = []
  private responses: LiveResponse[] = []
  private origins = new Map<string, LiveEventOrigin>()
  private tallies = { sent: 0, viewers: 0, likes: 0, coins: 0 }
  private viewers = new Set<string>()
  private audience: AudienceTally = { events: 0, viewers: 0, comments: 0, likes: 0, gifts: 0, follows: 0 }
  private counted = new Set<string>()
  private audienceViewers = new Set<string>()
  private readonly feed: boolean
  private source: AuthEventStream | null = null
  private feedBusy = false
  private feedAgain = false
  private reconcileTimer: ReturnType<typeof setTimeout> | null = null
  private failures = 0
  private listeners = new Set<(s: LiveSnapshot<T>) => void>()
  private closed = false
  readonly playback: ResponsePlayback
  private readonly deps: LiveSessionDeps<T>

  constructor(session: T['session'], deps: LiveSessionDeps<T>, { feed = true }: LiveSessionOptions = {}) {
    this.id = session._id
    this.session = session
    this.deps = deps
    this.feed = feed
    this.playback = deps.playback({
      ack: (rid, status, reason) => this.ack(rid, status, reason),
      fetchAudio: (url, signal) => deps.transport.audio(url, signal),
      changed: () => this.emit(),
    })
  }

  // ----- lifecycle -----

  get active(): boolean { return !this.closed && this.session.status === 'active' }

  /** Open the snapshot stream. */
  connect(): void {
    if (this.closed || this.source) return
    const es = this.deps.transport.stream(this.id)
    this.source = es
    const onSnapshot = (e: MessageEvent<string>) => {
      try {
        this.failures = 0
        this.setConnection('live')
        this.apply(JSON.parse(e.data) as T)
      } catch {
        /* malformed frame: the next snapshot replaces it */
      }
    }
    es.addEventListener('snapshot', onSnapshot)
    es.addEventListener('message', onSnapshot)
    es.onopen = () => this.setConnection('live')
    // The stream reconnects by itself; meanwhile reconcile from GET /state so an ended or
    // failed session is noticed and the current response is never lost.
    es.onerror = () => {
      if (this.closed) return
      this.setConnection(this.failures >= 2 ? 'disconnected' : 'reconnecting')
      this.scheduleReconcile()
    }
  }

  private scheduleReconcile(): void {
    if (this.reconcileTimer || this.closed) return
    this.reconcileTimer = setTimeout(() => {
      this.reconcileTimer = null
      void this.reconcile()
    }, 800)
  }

  private async reconcile(): Promise<void> {
    if (this.closed) return
    try {
      this.apply(await this.deps.transport.state(this.id))
      this.failures = 0
      if (this.source?.readyState === AuthEventStream.OPEN) this.setConnection('live')
    } catch (e) {
      this.failures++
      this.setConnection('disconnected')
      if (e instanceof ApiError && e.status === 404) return this.closeWith('failed')
      this.scheduleReconcile()
    }
  }

  private apply(s: T): void {
    if (this.closed) return
    this.state = s
    this.session = s.session
    if (s.session.status !== 'active') {
      // Ended or failed on the server (e.g. playback acknowledgement timeout): stop now.
      this.playback.stop()
      this.close()
      void this.refreshFeed()
      return
    }
    this.playback.offer(s.currentResponse)
    void this.refreshFeed()
    this.emit()
  }

  private closeWith(status: 'ended' | 'failed'): void {
    this.session = { ...this.session, status }
    this.playback.stop()
    this.close()
  }

  private close(): void {
    this.source?.close()
    this.source = null
    if (this.reconcileTimer) clearTimeout(this.reconcileTimer)
    this.reconcileTimer = null
    this.closed = true
    this.connection = 'closed'
    this.emit()
  }

  /** Stop local playback immediately, then end the session on the backend. */
  async end(): Promise<void> {
    this.playback.stop()
    if (this.closed && this.session.status !== 'active') return
    try {
      this.session = await api.endSession(this.id)
    } catch (e) {
      this.deps.error('Could not end the session on the backend. ' + errorMessage(e))
      throw e
    } finally {
      this.close()
      void this.refreshFeed()
    }
  }

  /** Detach from the session without ending it (used only after end()). */
  dispose(): void {
    this.playback.dispose()
    if (!this.closed) this.close()
    this.listeners.clear()
  }

  // ----- events -----

  async send(input: LiveEventInput, origin: LiveEventOrigin): Promise<LiveEvent | null> {
    if (!this.active) return null
    const body = toEventInput(input)
    this.origins.set(body.externalEventId, origin)
    try {
      const e = await api.sendEvent(this.id, body)
      this.tallies.sent++
      if (!this.viewers.has(input.viewer.id)) {
        this.viewers.add(input.viewer.id)
        this.tallies.viewers = this.viewers.size
      }
      if (input.type === 'like') this.tallies.likes += input.count
      if (input.type === 'gift') this.tallies.coins += this.deps.giftValue(input.gift) * input.quantity
      void this.refreshFeed()
      return e
    } catch (err) {
      this.origins.delete(body.externalEventId)
      if (err instanceof ApiError && err.conflict) void this.reconcile()
      this.deps.error('Event not delivered. ' + errorMessage(err))
      return null
    }
  }

  // ----- acknowledgements -----

  /** Retry the same acknowledgement on network/server errors; never replay playback. */
  private async ack(responseId: string, status: AckStatus, reason?: string): Promise<void> {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await this.deps.transport.ack(this.id, responseId, status, reason)
        void this.refreshFeed()
        return
      } catch (e) {
        if (e instanceof ApiError && e.kind === 'http' && e.status < 500) {
          // 409: the session ended or the response moved on (e.g. cancelled). Nothing to retry.
          if (!(e.conflict && !this.active)) this.deps.error(`Acknowledgement "${status}" rejected: ${e.message}`)
          return
        }
        if (this.closed) return
        await sleep(300 * 2 ** attempt)
      }
    }
    this.deps.error(`Acknowledgement "${status}" could not reach the backend.`)
  }

  // ----- feed -----

  private async refreshFeed(): Promise<void> {
    if (!this.feed) return
    if (this.feedBusy) {
      this.feedAgain = true
      return
    }
    this.feedBusy = true
    try {
      const [events, responses] = await Promise.all([api.events(this.id, FEED_EVENTS), api.responses(this.id, FEED_RESPONSES)])
      this.events = events.reverse()
      this.responses = responses
      this.count(this.events)
    } catch {
      /* the stream state still shows; the feed catches up on the next snapshot */
    } finally {
      this.feedBusy = false
      this.emit()
      if (this.feedAgain) {
        this.feedAgain = false
        // Coalesce bursts (auto audience) to at most a few refreshes per second.
        setTimeout(() => void this.refreshFeed(), 250)
      }
    }
  }

  /** Add newly seen events to the audience tally (each event once). */
  private count(events: readonly LiveEvent[]): void {
    const a = { ...this.audience }
    for (const e of events) {
      if (e.type === 'director_command' || this.counted.has(e._id)) continue
      this.counted.add(e._id)
      a.events++
      this.audienceViewers.add(e.viewer.id)
      if (e.type === 'comment') a.comments++
      else if (e.type === 'like') a.likes += e.payload.count
      else if (e.type === 'gift') a.gifts += e.payload.quantity
      else if (e.type === 'follow') a.follows++
    }
    a.viewers = this.audienceViewers.size
    this.audience = a
  }

  // ----- snapshots -----

  private setConnection(c: Connection): void {
    if (this.closed || c === this.connection) return
    this.connection = c
    this.emit()
  }

  subscribe(fn: (s: LiveSnapshot<T>) => void): () => void {
    this.listeners.add(fn)
    fn(this.snapshot())
    return () => this.listeners.delete(fn)
  }

  /** Called by the playback controller when its status changes. */
  emit(): void {
    if (!this.listeners.size) return
    const s = this.snapshot()
    for (const fn of this.listeners) fn(s)
  }

  snapshot(): LiveSnapshot<T> {
    return {
      session: this.session,
      state: this.state,
      connection: this.connection,
      events: this.events,
      responses: this.responses,
      origins: this.origins,
      playback: this.playback.status(),
      tallies: { ...this.tallies },
      audience: this.audience,
    }
  }
}
