// Mock event sources. Both feed the same `emit` as a future platform source would.
import { mockComments, MOCK_GIFTS, MOCK_VIEWERS } from '../data/live/mock.ts'
import { viewerNamed, type Emit, type LiveEventInput, type LiveEventSource } from './events.ts'

/** Small deterministic PRNG (mulberry32) so a seed replays the same audience. */
export function prng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(list: readonly T[], r: number): T => list[Math.floor(r * list.length) % list.length]!

/** Operator controls: events are pushed by the UI. */
export class ManualEventSource implements LiveEventSource {
  readonly id = 'manual'
  readonly label = 'Manual'
  private emitFn: Emit | null = null
  private rand = prng(Date.now())
  private turn = 0

  get running(): boolean { return !!this.emitFn }
  comments = mockComments('')
  start(emit: Emit, characterName = ''): void {
    this.comments = mockComments(characterName)
    this.emitFn = emit
  }
  stop(): void { this.emitFn = null }

  send(input: LiveEventInput): boolean {
    if (!this.emitFn) return false
    this.emitFn(input, 'manual', this.label)
    return true
  }

  /** A rotating mock viewer name for quick actions. */
  nextViewerName(): string {
    this.turn = (this.turn + 1 + Math.floor(this.rand() * 3)) % MOCK_VIEWERS.length
    return MOCK_VIEWERS[this.turn]!
  }
  randomComment(): string { return pick(this.comments.random, this.rand()) }
}

export type AutoPace = 'calm' | 'lively' | 'rush'
export const AUTO_PACES: { id: AutoPace; label: string; meanMs: number }[] = [
  { id: 'calm', label: 'Calm', meanMs: 3600 },
  { id: 'lively', label: 'Lively', meanMs: 1500 },
  { id: 'rush', label: 'Rush', meanMs: 520 },
]

/** Relative weights of generated event types. */
const MIX: [LiveEventInput['type'], number][] = [['like', 34], ['comment', 30], ['join', 18], ['gift', 9], ['follow', 9]]

/** Automatic audience. Stopping clears the pending timer, so nothing is emitted afterwards. */
export class AutoEventSource implements LiveEventSource {
  readonly id = 'auto'
  readonly label = 'Auto generator'
  pace: AutoPace = 'lively'
  private timer: ReturnType<typeof setTimeout> | null = null
  private emitFn: Emit | null = null
  private rand: () => number
  private present: string[] = []
  private comments = mockComments('')

  constructor(seed = Date.now()) { this.rand = prng(seed) }

  get running(): boolean { return !!this.emitFn }

  start(emit: Emit, characterName = ''): void {
    this.stop()
    this.comments = mockComments(characterName)
    this.emitFn = emit
    this.schedule()
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.emitFn = null
  }

  setPace(p: AutoPace): void {
    this.pace = p
    if (this.running) {
      if (this.timer) clearTimeout(this.timer)
      this.schedule()
    }
  }

  private schedule(): void {
    const mean = AUTO_PACES.find((p) => p.id === this.pace)!.meanMs
    // Exponential gaps feel like a real chat: mostly quick, sometimes quiet.
    const gap = Math.min(mean * 4, -Math.log(1 - this.rand() * 0.98) * mean)
    this.timer = setTimeout(() => {
      this.timer = null
      const emit = this.emitFn
      if (!emit) return
      emit(this.next(), 'auto', this.label)
      // The listener may have stopped this source while handling the event.
      if (this.running) this.schedule()
    }, Math.max(120, gap))
  }

  /** Next generated event. Viewers join before they chat. */
  next(): LiveEventInput {
    const total = MIX.reduce((s, [, w]) => s + w, 0)
    let r = this.rand() * total
    let type: LiveEventInput['type'] = 'like'
    for (const [t, w] of MIX) {
      if ((r -= w) < 0) {
        type = t
        break
      }
    }
    if (type !== 'join' && this.present.length < 2) type = 'join'
    if (type === 'join') {
      const absent = MOCK_VIEWERS.filter((n) => !this.present.includes(n))
      const name = absent.length ? pick(absent, this.rand()) : pick(MOCK_VIEWERS, this.rand())
      if (!this.present.includes(name)) this.present.push(name)
      return { type, viewer: viewerNamed(name) }
    }
    const viewer = viewerNamed(pick(this.present, this.rand()))
    switch (type) {
      case 'comment':
        return { type, viewer, text: pick(this.comments.random, this.rand()) }
      case 'like':
        return { type, viewer, count: 1 + Math.floor(this.rand() ** 2 * 24) }
      case 'gift': {
        // Mostly small gifts, rarely a big one.
        const g = MOCK_GIFTS[Math.min(MOCK_GIFTS.length - 1, Math.floor(this.rand() ** 2.6 * MOCK_GIFTS.length))]!
        const quantity = g.value >= 30 ? 1 : 1 + Math.floor(this.rand() ** 3 * 9)
        return { type, viewer, gift: g.name, quantity, value: g.value }
      }
      default:
        return { type: 'follow', viewer }
    }
  }
}
