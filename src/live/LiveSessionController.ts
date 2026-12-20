// Live Session Controller: the one runtime shared by simulation and (later) real broadcast.
//
//   event sources → ingest() → DecisionProvider → queue (priority, caps, expiry)
//                 → AvatarPerformer (Behavior Controller, speech, lip sync)
//
// Framework independent. A light clock (setInterval) drives scheduling; per-frame avatar
// work stays in the Viewer loop. Every event leaves a status trail the operator can read:
// received → ignored | queued (→ merged) → processing → completed | dropped.
import type { SessionConfig } from '../studio/session.ts'
import type { Decision, DecisionContext, DecisionProvider, PlanDraft, ResponsePlan } from './decisions.ts'
import { describeEvent, type LiveEvent, type LiveEventInput, type LiveEventOrigin, type LiveEventSource } from './events.ts'
import type { AvatarPerformer, PerformerStatus } from './performer.ts'

export type SessionPhase = 'setup' | 'live' | 'ended'
export type EventStatus = 'received' | 'ignored' | 'queued' | 'processing' | 'completed' | 'dropped'

export interface EventRecord {
  event: LiveEvent
  status: EventStatus
  note: string
  planId?: string
  merged?: boolean
}

export type DecisionOutcome = 'respond' | 'merge' | 'ignore' | 'start' | 'complete' | 'interrupt' | 'drop'
export interface DecisionLog {
  id: number
  at: number
  outcome: DecisionOutcome
  text: string
  reason: string
}

export interface SessionStats {
  received: number
  ignored: number
  merged: number
  queued: number
  processed: number
  completed: number
  dropped: number
  interrupted: number
  likes: number
  coins: number
  viewers: number
}

export interface SessionSnapshot {
  phase: SessionPhase
  config: SessionConfig | null
  startedAt: number
  endedAt: number
  now: number
  events: readonly EventRecord[]
  queue: readonly ResponsePlan[]
  current: ResponsePlan | null
  stats: SessionStats
  decisions: readonly DecisionLog[]
  performer: PerformerStatus
  sources: { id: string; label: string; running: boolean }[]
  provider: string
}

export interface SchedulingRules {
  /** Pause between two responses (ms). */
  gapMs: number
  /** Idle time before a held pose returns to Living Idle (ms). */
  restDelayMs: number
  /** Most responses waiting at once; the least important is dropped beyond this. */
  maxQueue: number
  /** Most waiting responses per kind; the oldest of that kind is dropped beyond this. */
  perKind: Partial<Record<ResponsePlan['kind'], number>>
}

export const DEFAULT_RULES: SchedulingRules = {
  gapMs: 450,
  restDelayMs: 900,
  maxQueue: 10,
  perKind: { comment: 3, like: 1, join: 1, follow: 1, operator: 3 },
}

export interface SessionOptions {
  provider: DecisionProvider
  performer: AvatarPerformer
  clock?: () => number
  /** Scheduler period (ms). 0 disables the internal timer (tests call tick()). */
  tickMs?: number
  rules?: Partial<SchedulingRules>
  maxEvents?: number
}

const EMPTY_STATS: SessionStats = { received: 0, ignored: 0, merged: 0, queued: 0, processed: 0, completed: 0, dropped: 0, interrupted: 0, likes: 0, coins: 0, viewers: 0 }

const byPriority = (a: ResponsePlan, b: ResponsePlan) => b.priority - a.priority || a.createdAt - b.createdAt

export class LiveSessionController {
  private phase: SessionPhase = 'setup'
  private config: SessionConfig | null = null
  private startedAt = 0
  private endedAt = 0
  private events: EventRecord[] = []
  private index = new Map<string, number>()
  private queue: ResponsePlan[] = []
  private current: ResponsePlan | null = null
  private stats: SessionStats = { ...EMPTY_STATS }
  private decisions: DecisionLog[] = []
  private viewers = new Set<string>()
  private sources = new Map<string, LiveEventSource>()
  private listeners = new Set<(s: SessionSnapshot) => void>()
  private timer: ReturnType<typeof setInterval> | null = null
  private seq = 0
  private logSeq = 0
  private lastDone = -Infinity
  private rested = true
  private lastEmit = 0
  private disposed = false
  private readonly provider: DecisionProvider
  private readonly performer: AvatarPerformer
  private readonly clock: () => number
  private readonly tickMs: number
  private readonly rules: SchedulingRules
  private readonly maxEvents: number

  constructor(o: SessionOptions) {
    this.provider = o.provider
    this.performer = o.performer
    this.clock = o.clock ?? (() => performance.now())
    this.tickMs = o.tickMs ?? 100
    this.rules = { ...DEFAULT_RULES, ...o.rules, perKind: { ...DEFAULT_RULES.perKind, ...o.rules?.perKind } }
    this.maxEvents = o.maxEvents ?? 400
  }

  // ----- lifecycle -----

  get live(): boolean { return this.phase === 'live' }

  start(config: SessionConfig): void {
    if (this.disposed || this.phase === 'live') return
    this.phase = 'live'
    this.config = { ...config }
    this.startedAt = this.clock()
    this.endedAt = 0
    this.events = []
    this.index.clear()
    this.queue = []
    this.current = null
    this.stats = { ...EMPTY_STATS }
    this.decisions = []
    this.viewers.clear()
    this.lastDone = -Infinity
    this.provider.reset()
    this.performer.rest()
    this.log('start', 'Session started', 'Provider: ' + this.provider.label)
    if (this.tickMs > 0) this.timer = setInterval(() => this.tick(), this.tickMs)
    this.changed(true)
  }

  end(): void {
    if (this.phase !== 'live') return
    for (const s of this.sources.values()) s.stop()
    for (const p of this.queue) this.drop(p, 'Session ended')
    this.queue = []
    if (this.current) this.settle(this.current, 'dropped', 'Session ended')
    this.current = null
    this.performer.stop()
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.phase = 'ended'
    this.endedAt = this.clock()
    this.changed(true)
  }

  dispose(): void {
    this.end()
    for (const s of this.sources.values()) s.stop()
    this.sources.clear()
    this.listeners.clear()
    this.disposed = true
  }

  // ----- sources -----

  addSource(source: LiveEventSource): void {
    this.sources.set(source.id, source)
    this.changed()
  }
  startSource(id: string): void {
    const s = this.sources.get(id)
    if (!s || !this.live) return
    s.start((input, origin, label) => this.ingest(input, origin, label))
    this.changed(true)
  }
  stopSource(id: string): void {
    this.sources.get(id)?.stop()
    this.changed(true)
  }

  // ----- events -----

  /** Single entry point for every event source. Returns null when no session is live. */
  ingest(input: LiveEventInput, origin: LiveEventOrigin = 'manual', source = 'Manual'): LiveEvent | null {
    if (this.phase !== 'live') return null
    const now = this.clock()
    const event = { ...input, id: 'e' + ++this.seq, origin, source, at: now } as LiveEvent
    this.stats.received++
    this.viewers.add(event.viewer.id)
    this.stats.viewers = this.viewers.size
    if (event.type === 'like') this.stats.likes += event.count
    if (event.type === 'gift') this.stats.coins += event.value * event.quantity
    this.record({ event, status: 'received', note: '' })
    this.apply(event, this.provider.decide(event, this.context(now)), now)
    this.changed()
    return event
  }

  /** Operator line (not a viewer event): same queue and performer. */
  say(lineId: string): boolean {
    if (!this.live || !this.provider.operatorLine) return false
    const now = this.clock()
    const draft = this.provider.operatorLine(lineId, this.context(now))
    if (!draft) return false
    this.enqueue(draft, [], now)
    this.log('respond', draft.label, 'Operator request')
    this.changed(true)
    return true
  }

  private context(now: number): DecisionContext {
    return { now, queue: this.queue, current: this.current, speaking: this.performer.speaking }
  }

  private apply(event: LiveEvent, d: Decision, now: number): void {
    const what = `${event.viewer.name}: ${describeEvent(event)}`
    if (d.kind === 'ignore') {
      this.stats.ignored++
      this.setStatus(event.id, 'ignored', d.reason)
      this.log('ignore', what, d.reason)
      return
    }
    if (d.kind === 'merge') {
      const i = this.queue.findIndex((p) => p.id === d.planId)
      if (i >= 0) {
        const plan = { ...this.queue[i]!, ...d.patch, eventIds: [...this.queue[i]!.eventIds, event.id] }
        this.queue[i] = plan
        this.stats.merged++
        this.setStatus(event.id, 'queued', d.reason, plan.id, true)
        this.log('merge', what, d.reason)
        return
      }
      this.stats.ignored++
      this.setStatus(event.id, 'ignored', 'Nothing to merge into')
      return
    }
    this.enqueue(d.plan, [event.id], now)
    this.log('respond', what, d.reason)
  }

  private enqueue(draft: PlanDraft, eventIds: string[], now: number): ResponsePlan {
    const plan: ResponsePlan = { ...draft, id: 'r' + ++this.seq, createdAt: now, eventIds }
    this.queue.push(plan)
    this.stats.queued++
    for (const id of eventIds) this.setStatus(id, 'queued', draft.label, plan.id)
    // Per-kind cap: the oldest waiting response of this kind gives way (chat moves on).
    const cap = this.rules.perKind[plan.kind]
    const same = this.queue.filter((p) => p.kind === plan.kind)
    if (cap != null && same.length > cap) this.remove(same[0]!, `Too many waiting ${plan.kind} responses`)
    // Total cap: drop the least important, oldest first.
    while (this.queue.length > this.rules.maxQueue) {
      const worst = [...this.queue].sort(byPriority).at(-1)!
      this.remove(worst, 'Queue full')
    }
    return plan
  }

  private remove(plan: ResponsePlan, reason: string): void {
    this.queue = this.queue.filter((p) => p !== plan)
    this.drop(plan, reason)
  }
  private drop(plan: ResponsePlan, reason: string): void {
    this.stats.dropped++
    this.settle(plan, 'dropped', reason)
    this.log('drop', plan.label, reason)
  }
  private settle(plan: ResponsePlan, status: EventStatus, note: string): void {
    for (const id of plan.eventIds) this.setStatus(id, status, note)
  }

  // ----- scheduling -----

  /** One scheduler step. Called by the internal timer (or by tests). */
  tick(): void {
    if (this.phase !== 'live') return
    const now = this.clock()
    // Expire stale waiting responses.
    for (const p of this.queue.filter((q) => now > q.expiresAt)) this.remove(p, 'Expired while waiting')
    // Current performance finished?
    if (this.current && this.performer.update(now)) {
      this.stats.completed++
      this.settle(this.current, 'completed', this.current.label)
      this.log('complete', this.current.label, this.current.speech ? 'Speech finished' : 'Reaction finished')
      this.current = null
      this.lastDone = now
      this.rested = false
      this.changed(true)
    } else if (!this.current) this.performer.update(now)
    const next = this.queue.length ? [...this.queue].sort(byPriority)[0]! : null
    // A more important response may replace a non-speech reaction (never speech).
    if (next && this.current?.interruptible && !this.performer.speaking && next.priority > this.current.priority) {
      this.performer.interrupt()
      this.stats.interrupted++
      this.settle(this.current, 'completed', 'Cut short for ' + next.label)
      this.log('interrupt', this.current.label, 'Replaced by ' + next.label)
      this.current = null
      this.lastDone = -Infinity
    }
    if (next && !this.current && now - this.lastDone >= this.rules.gapMs) {
      this.queue = this.queue.filter((p) => p !== next)
      this.current = next
      this.stats.processed++
      this.settle(next, 'processing', next.label)
      this.log('start', next.label, next.speech ? (next.speech.audio ? 'Speech with paired audio' : 'Speech as subtitle') : 'Reaction: ' + next.intent)
      this.performer.perform(next)
      this.rested = false
      this.changed(true)
    } else if (!this.current && !this.queue.length && !this.rested && now - this.lastDone >= this.rules.restDelayMs) {
      // Nothing to do: back to natural Living Idle.
      if (this.performer.needsRest) this.performer.rest()
      this.rested = true
    }
    this.changed()
  }

  // ----- records, log, snapshots -----

  private record(r: EventRecord): void {
    this.events.push(r)
    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents)
      this.index.clear()
      this.events.forEach((e, i) => this.index.set(e.event.id, i))
    } else this.index.set(r.event.id, this.events.length - 1)
  }

  private setStatus(id: string, status: EventStatus, note: string, planId?: string, merged?: boolean): void {
    const i = this.index.get(id)
    if (i == null) return
    const r = this.events[i]!
    this.events[i] = { ...r, status, note, planId: planId ?? r.planId, merged: merged ?? r.merged }
  }

  private log(outcome: DecisionOutcome, text: string, reason: string): void {
    this.decisions.push({ id: ++this.logSeq, at: this.clock(), outcome, text, reason })
    if (this.decisions.length > 120) this.decisions.splice(0, this.decisions.length - 120)
  }

  subscribe(fn: (s: SessionSnapshot) => void): () => void {
    this.listeners.add(fn)
    fn(this.snapshot())
    return () => this.listeners.delete(fn)
  }

  /** Coalesced change notification: at most ~6 per second, at least ~4 while live. */
  private changed(force = false): void {
    const now = this.clock()
    if (!force && now - this.lastEmit < (this.live ? 160 : 0)) return
    this.lastEmit = now
    if (!this.listeners.size) return
    const s = this.snapshot()
    for (const fn of this.listeners) fn(s)
  }

  snapshot(): SessionSnapshot {
    return {
      phase: this.phase,
      config: this.config,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      now: this.clock(),
      events: this.events.slice(),
      queue: [...this.queue].sort(byPriority),
      current: this.current,
      stats: { ...this.stats },
      decisions: this.decisions.slice(),
      performer: this.performer.status(),
      sources: [...this.sources.values()].map((s) => ({ id: s.id, label: s.label, running: s.running })),
      provider: this.provider.label,
    }
  }
}
