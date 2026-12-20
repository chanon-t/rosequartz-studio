import { afterEach, describe, expect, it, vi } from 'vitest'
import { classifyComment, MockDecisionProvider, type ResponsePlan } from '../src/live/decisions.ts'
import { viewerNamed } from '../src/live/events.ts'
import { LiveSessionController } from '../src/live/LiveSessionController.ts'
import { AutoEventSource } from '../src/live/mockSources.ts'
import type { AvatarPerformer, PerformerStatus } from '../src/live/performer.ts'
import { SpeechLibrary } from '../src/live/speech.ts'
import { DEFAULT_SESSION } from '../src/studio/session.ts'

/** Performer double: a plan lasts `ms` of the fake clock. */
class FakePerformer implements AvatarPerformer {
  plan: ResponsePlan | null = null
  started: ResponsePlan[] = []
  until = 0
  rests = 0
  private clock: () => number
  private ms: number
  constructor(clock: () => number, ms = 3000) { this.clock = clock; this.ms = ms }
  get busy() { return !!this.plan }
  get speaking() { return !!this.plan?.speech }
  get needsRest() { return false }
  perform(p: ResponsePlan) { this.plan = p; this.started.push(p); this.until = this.clock() + (p.speech ? this.ms : p.holdMs) }
  update(now: number) { if (this.plan && now >= this.until) { this.plan = null; return true } return false }
  interrupt() { this.plan = null }
  rest() { this.rests++ }
  stop() { this.plan = null }
  status() { return { planId: this.plan?.id ?? null } as PerformerStatus }
}

function setup() {
  let now = 0
  const clock = () => now
  const performer = new FakePerformer(clock)
  const session = new LiveSessionController({ provider: new MockDecisionProvider(new SpeechLibrary({ persist: false })), performer, clock, tickMs: 0 })
  session.start(DEFAULT_SESSION)
  const advance = (ms: number) => { for (let t = 0; t < ms; t += 100) { now += 100; session.tick() } }
  return { session, performer, advance, v: viewerNamed }
}

afterEach(() => vi.useRealTimers())

describe('live session pipeline', () => {
  it('counts likes silently and reacts once at the threshold, then cools down', () => {
    const { session, performer, advance, v } = setup()
    for (let i = 0; i < 3; i++) session.ingest({ type: 'like', viewer: v('A'), count: 10 })
    advance(200)
    expect(performer.started).toHaveLength(0)
    session.ingest({ type: 'like', viewer: v('A'), count: 10 }) // 40
    advance(200)
    expect(performer.started.map((p) => p.intent)).toEqual(['listening'])
    expect(performer.started[0]!.speech).toBeNull()
    advance(3000)
    for (let i = 0; i < 5; i++) session.ingest({ type: 'like', viewer: v('B'), count: 10 })
    advance(500)
    expect(performer.started).toHaveLength(1) // cooldown
    expect(session.snapshot().stats.likes).toBe(90)
  })

  it('never interrupts speech: a gift waits, combos merge, then it is thanked', () => {
    const { session, performer, advance, v } = setup()
    session.ingest({ type: 'comment', viewer: v('Yuki'), text: 'สวัสดี Airina' })
    advance(100)
    expect(performer.speaking).toBe(true)
    session.ingest({ type: 'gift', viewer: v('Mochi'), gift: 'Rose', quantity: 1, value: 1 })
    session.ingest({ type: 'gift', viewer: v('Mochi'), gift: 'Rose', quantity: 4, value: 1 })
    advance(1000)
    expect(performer.started).toHaveLength(1)
    const queue = session.snapshot().queue
    expect(queue).toHaveLength(1)
    expect(queue[0]!.meta.quantity).toBe(5)
    advance(2600)
    expect(performer.started.map((p) => p.kind)).toEqual(['comment', 'gift'])
    expect(performer.started[1]!.meta.quantity).toBe(5)
    expect(performer.started[1]!.label).toContain('Mochi')
    advance(4000)
    const statuses = session.snapshot().events.map((e) => e.status)
    expect(statuses).toEqual(['completed', 'completed', 'completed'])
  })

  it('welcomes with cooldown and merges joins into a waiting welcome', () => {
    const { session, performer, advance, v } = setup()
    session.ingest({ type: 'comment', viewer: v('Ploy'), text: 'น่ารักมาก' }) // speech first
    advance(100)
    session.ingest({ type: 'join', viewer: v('A') })
    session.ingest({ type: 'join', viewer: v('B') })
    session.ingest({ type: 'join', viewer: v('A') })
    const s = session.snapshot()
    expect(s.queue.filter((p) => p.kind === 'join')).toHaveLength(1)
    expect(s.queue[0]!.meta.names).toEqual(['A', 'B'])
    expect(s.events.at(-1)!.status).toBe('ignored')
    advance(8000)
    session.ingest({ type: 'join', viewer: v('C') }) // within the welcome cooldown
    expect(session.snapshot().events.at(-1)!.note).toMatch(/cooldown/i)
    expect(performer.started.filter((p) => p.kind === 'join')).toHaveLength(1)
  })

  it('caps waiting comments and drops the oldest', () => {
    const { session, advance, v } = setup()
    session.ingest({ type: 'gift', viewer: v('G'), gift: 'Donut', quantity: 1, value: 30 })
    advance(100)
    for (let i = 0; i < 5; i++) session.ingest({ type: 'comment', viewer: v('U' + i), text: 'ชื่ออะไรเหรอ' })
    const s = session.snapshot()
    expect(s.queue.filter((p) => p.kind === 'comment')).toHaveLength(3)
    expect(s.stats.dropped).toBe(2)
  })

  it('ignores events when no session is live', () => {
    const { session, v } = setup()
    session.end()
    expect(session.ingest({ type: 'follow', viewer: v('Late') })).toBeNull()
  })

  it('classifies Thai comments', () => {
    expect(classifyComment('สวัสดี Airina')).toBe('hello')
    expect(classifyComment('วันนี้เป็นยังไงบ้าง')).toBe('wellbeing')
    expect(classifyComment('ชื่ออะไรเหรอ')).toBe('name')
    expect(classifyComment('ชุดนี้สวยจัง')).toBe('compliment')
    expect(classifyComment('กินข้าวยัง')).toBe('chat')
  })

  it('stops the automatic generator immediately', () => {
    vi.useFakeTimers()
    const auto = new AutoEventSource(7)
    const got: unknown[] = []
    auto.setPace('rush')
    auto.start((e) => got.push(e))
    vi.advanceTimersByTime(5000)
    const n = got.length
    expect(n).toBeGreaterThan(0)
    auto.stop()
    vi.advanceTimersByTime(10000)
    expect(got.length).toBe(n)
  })
})
