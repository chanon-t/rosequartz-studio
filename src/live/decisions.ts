// Response decisions. A DecisionProvider turns one live event into a decision: ignore it,
// merge it into a response that is already waiting, or plan a new response. Plans are
// intent-level (Behavior Controller requests + optional speech); they never touch bones.
// MockDecisionProvider is deterministic and rule-based. A future AI provider implements
// the same interface.
import type { BehaviorEmotion, BehaviorIntent } from '../engine/behavior/BehaviorController.ts'
import { BIG_GIFT_COINS } from '../data/live/mock.ts'
import type { LiveEvent, LiveEventType } from './events.ts'
import { fillTemplate, type SpeechCategory, type SpeechLibrary, type SpeechLine, type SpeechVars } from './speech.ts'

export interface PlannedSpeech {
  /** Library line the text came from (null for free text). */
  lineId: string | null
  /** Exactly what the subtitle shows. Equals the line's fixed text when audio is paired. */
  text: string
  /** Play this line's paired audio. */
  audio: boolean
}

export interface ResponsePlan {
  id: string
  kind: LiveEventType | 'operator'
  /** Short operator-facing description. */
  label: string
  /** Higher runs first. Equal priorities run in arrival order. */
  priority: number
  createdAt: number
  /** Dropped if still waiting at this time (stale chat is not answered). */
  expiresAt: number
  eventIds: string[]
  intent: BehaviorIntent
  emotion?: BehaviorEmotion
  intensity?: number
  speech: PlannedSpeech | null
  /** Non-speech reactions may be replaced by a more important response. */
  interruptible: boolean
  /** Minimum time on screen for reactions without speech (ms). */
  holdMs: number
  meta: { names?: string[]; viewerId?: string; gift?: string; quantity?: number; value?: number; category?: SpeechCategory }
}

export type PlanDraft = Omit<ResponsePlan, 'id' | 'createdAt' | 'eventIds'>

export interface DecisionContext {
  now: number
  queue: readonly ResponsePlan[]
  current: ResponsePlan | null
  /** Airina is delivering speech (audio or subtitle) right now. */
  speaking: boolean
}

export type Decision =
  | { kind: 'ignore'; reason: string }
  | { kind: 'respond'; plan: PlanDraft; reason: string }
  | { kind: 'merge'; planId: string; patch: Partial<PlanDraft>; reason: string }

export interface DecisionProvider {
  readonly id: string
  readonly label: string
  decide(event: LiveEvent, ctx: DecisionContext): Decision
  /** Operator-requested line (not a viewer event). */
  operatorLine?(lineId: string, ctx: DecisionContext): PlanDraft | null
  /** Forget per-session memory (greeted viewers, counters, cooldowns). */
  reset(): void
}

export type CommentTopic = 'hello' | 'wellbeing' | 'name' | 'compliment' | 'question' | 'chat'

/** Keyword topic of a (Thai or English) comment. */
export function classifyComment(text: string): CommentTopic {
  const t = text.toLowerCase()
  if (/สวัสดี|หวัดดี|ดีค่ะ|ดีครับ|\bhello\b|\bhi\b|\bhey\b/.test(t)) return 'hello'
  if (/เป็นยังไง|เป็นไงบ้าง|สบายดี|how are you/.test(t)) return 'wellbeing'
  if (/ชื่อ|your name/.test(t)) return 'name'
  if (/น่ารัก|สวย|เก่ง|ชอบ|เพราะ|cute|pretty|love/.test(t)) return 'compliment'
  if (/\?|ไหม|มั้ย|อะไร|ทำไม|ยังไง|เมื่อไหร่|กี่|ที่ไหน|หรอ|เหรอ/.test(t)) return 'question'
  return 'chat'
}

export const MOCK_RULES = {
  /** Minimum gap between two welcome greetings. */
  welcomeCooldownMs: 12_000,
  /** Likes needed for a silent positive reaction, and its cooldown. */
  likeReactionEvery: 40,
  likeReactionCooldownMs: 20_000,
  /** Every N total likes Airina thanks everyone aloud. */
  likeMilestone: 300,
  /** An ordinary comment gets a spoken reply only if Airina has not planned speech this recently. */
  chatGapMs: 8_000,
} as const

const PRIORITY = { bigGift: 60, gift: 50, follow: 40, operator: 35, milestone: 30, topic: 20, welcome: 15, chat: 10, nod: 5, like: 3 }
const S = 1000

export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? 'ทุกคน'
  if (names.length === 2) return `${names[0]} และ ${names[1]}`
  return `${names[0]}, ${names[1]} และอีก ${names.length - 2} คน`
}

export class MockDecisionProvider implements DecisionProvider {
  readonly id = 'mock'
  readonly label = 'Mock rules'
  private greeted = new Set<string>()
  private lastWelcome = -Infinity
  private likesTotal = 0
  private likesSince = 0
  private lastLikeReaction = -Infinity
  private lastTalkPlanned = -Infinity
  private readonly library: SpeechLibrary

  constructor(library: SpeechLibrary) { this.library = library }

  reset(): void {
    this.greeted.clear()
    this.lastWelcome = this.lastLikeReaction = this.lastTalkPlanned = -Infinity
    this.likesTotal = this.likesSince = 0
  }

  get likes(): number { return this.likesTotal }

  private line(category: SpeechCategory): SpeechLine | null {
    return this.library.next(category)
  }
  private speech(line: SpeechLine | null | undefined, vars: SpeechVars): PlannedSpeech | null {
    if (!line) return null
    const audio = !!line.audio && !!this.library.audioFor(line.id)
    return { lineId: line.id, text: audio ? line.text : fillTemplate(line.text, vars), audio }
  }
  private respeak(plan: ResponsePlan, vars: SpeechVars): PlannedSpeech | null {
    const line = plan.speech?.lineId ? this.library.get(plan.speech.lineId) : null
    return line ? this.speech(line, vars) : plan.speech
  }
  private busy(ctx: DecisionContext): boolean {
    return ctx.speaking || !!ctx.current?.speech || ctx.queue.some((p) => !!p.speech)
  }

  decide(e: LiveEvent, ctx: DecisionContext): Decision {
    const now = ctx.now
    switch (e.type) {
      case 'join': {
        if (this.greeted.has(e.viewer.id)) return { kind: 'ignore', reason: 'Already welcomed this session' }
        const waiting = ctx.queue.find((p) => p.kind === 'join')
        if (waiting) {
          this.greeted.add(e.viewer.id)
          const names = [...(waiting.meta.names ?? []), e.viewer.name]
          return {
            kind: 'merge', planId: waiting.id, reason: 'Added to the waiting welcome',
            patch: { meta: { ...waiting.meta, names }, label: 'Welcome ' + joinNames(names), speech: this.respeak(waiting, { name: joinNames(names) }) },
          }
        }
        if (now - this.lastWelcome < MOCK_RULES.welcomeCooldownMs) return { kind: 'ignore', reason: 'Welcome cooldown' }
        this.lastWelcome = now
        this.greeted.add(e.viewer.id)
        return {
          kind: 'respond', reason: 'Welcome new viewer',
          plan: {
            kind: 'join', label: 'Welcome ' + e.viewer.name, priority: PRIORITY.welcome, expiresAt: now + 15 * S,
            intent: 'greeting', emotion: 'happy', intensity: 0.75, interruptible: false, holdMs: 0,
            speech: this.speech(this.line('join'), { name: e.viewer.name }), meta: { names: [e.viewer.name], category: 'join' },
          },
        }
      }
      case 'follow': {
        const waiting = ctx.queue.find((p) => p.kind === 'follow')
        if (waiting) {
          const names = [...new Set([...(waiting.meta.names ?? []), e.viewer.name])]
          return {
            kind: 'merge', planId: waiting.id, reason: 'Added to the waiting follow thanks',
            patch: { meta: { ...waiting.meta, names }, label: 'Thank followers ' + joinNames(names), speech: this.respeak(waiting, { name: joinNames(names) }) },
          }
        }
        return {
          kind: 'respond', reason: 'Thank new follower',
          plan: {
            kind: 'follow', label: 'Thank follower ' + e.viewer.name, priority: PRIORITY.follow, expiresAt: now + 30 * S,
            intent: 'greeting', emotion: 'happy', intensity: 0.85, interruptible: false, holdMs: 0,
            speech: this.speech(this.line('follow'), { name: e.viewer.name }), meta: { names: [e.viewer.name], category: 'follow' },
          },
        }
      }
      case 'gift': {
        const waiting = ctx.queue.find((p) => p.kind === 'gift' && p.meta.viewerId === e.viewer.id && p.meta.gift === e.gift)
        if (waiting) {
          const quantity = (waiting.meta.quantity ?? 0) + e.quantity
          return {
            kind: 'merge', planId: waiting.id, reason: 'Gift combo: quantities combined',
            patch: {
              meta: { ...waiting.meta, quantity },
              label: `Thank ${e.viewer.name} · ${e.gift} ×${quantity}`,
              speech: this.respeak(waiting, { name: e.viewer.name, gift: e.gift, count: quantity }),
            },
          }
        }
        const big = e.value * e.quantity >= BIG_GIFT_COINS
        const category: SpeechCategory = big ? 'giftBig' : 'gift'
        return {
          kind: 'respond', reason: big ? 'Big gift: enthusiastic thanks' : 'Gift: thank the viewer',
          plan: {
            kind: 'gift', label: `Thank ${e.viewer.name} · ${e.gift} ×${e.quantity}`, priority: big ? PRIORITY.bigGift : PRIORITY.gift,
            expiresAt: now + 90 * S, intent: 'thankYou', emotion: 'happy', intensity: big ? 1 : 0.7, interruptible: false, holdMs: 0,
            speech: this.speech(this.line(category), { name: e.viewer.name, gift: e.gift, count: e.quantity }),
            meta: { viewerId: e.viewer.id, gift: e.gift, quantity: e.quantity, value: e.value, category },
          },
        }
      }
      case 'like': {
        const before = this.likesTotal
        this.likesTotal += e.count
        this.likesSince += e.count
        const milestone = Math.floor(this.likesTotal / MOCK_RULES.likeMilestone)
        if (milestone > Math.floor(before / MOCK_RULES.likeMilestone) && !ctx.queue.some((p) => p.meta.category === 'likes')) {
          const count = milestone * MOCK_RULES.likeMilestone
          this.likesSince = 0
          this.lastLikeReaction = now
          return {
            kind: 'respond', reason: `Like milestone ${count}`,
            plan: {
              kind: 'like', label: `Like milestone · ${count}`, priority: PRIORITY.milestone, expiresAt: now + 30 * S,
              intent: 'thankYou', emotion: 'happy', intensity: 0.8, interruptible: false, holdMs: 0,
              speech: this.speech(this.line('likes'), { count }), meta: { category: 'likes' },
            },
          }
        }
        if (this.likesSince < MOCK_RULES.likeReactionEvery) return { kind: 'ignore', reason: `Counted (${this.likesSince}/${MOCK_RULES.likeReactionEvery} for a reaction)` }
        if (now - this.lastLikeReaction < MOCK_RULES.likeReactionCooldownMs) return { kind: 'ignore', reason: 'Counted · like reaction cooldown' }
        if (this.busy(ctx) || ctx.current) return { kind: 'ignore', reason: 'Counted · Airina is busy' }
        this.likesSince = 0
        this.lastLikeReaction = now
        return {
          kind: 'respond', reason: 'Likes: quiet smile and nod',
          plan: {
            kind: 'like', label: 'Smile at the likes', priority: PRIORITY.like, expiresAt: now + 3 * S,
            intent: 'listening', emotion: 'happy', intensity: 0.55, interruptible: true, holdMs: 1800, speech: null, meta: {},
          },
        }
      }
      case 'comment': {
        const name = e.viewer.name
        if (e.replyLineId) {
          const line = this.library.get(e.replyLineId)
          if (line) {
            this.lastTalkPlanned = now
            return {
              kind: 'respond', reason: 'Operator-selected reply',
              plan: {
                kind: 'comment', label: 'Reply to ' + name, priority: PRIORITY.operator, expiresAt: now + 45 * S,
                intent: 'talking', emotion: 'relaxed', intensity: 0.4, interruptible: false, holdMs: 0,
                speech: this.speech(line, { name }), meta: { viewerId: e.viewer.id, category: line.category },
              },
            }
          }
        }
        const topic = classifyComment(e.text)
        if (topic !== 'chat') {
          this.lastTalkPlanned = now
          return {
            kind: 'respond', reason: `Comment topic: ${topic}`,
            plan: {
              kind: 'comment', label: 'Reply to ' + name, priority: PRIORITY.topic, expiresAt: now + 25 * S,
              intent: topic === 'hello' ? 'greeting' : 'talking',
              emotion: topic === 'compliment' || topic === 'hello' ? 'happy' : 'relaxed',
              intensity: topic === 'compliment' ? 0.65 : 0.4, interruptible: false, holdMs: 0,
              speech: this.speech(this.line(topic), { name }), meta: { viewerId: e.viewer.id, category: topic },
            },
          }
        }
        if (this.busy(ctx)) return { kind: 'ignore', reason: 'Read, not answered: Airina is busy' }
        if (now - this.lastTalkPlanned >= MOCK_RULES.chatGapMs) {
          this.lastTalkPlanned = now
          return {
            kind: 'respond', reason: 'Chat: Airina is free to talk',
            plan: {
              kind: 'comment', label: 'Chat with ' + name, priority: PRIORITY.chat, expiresAt: now + 12 * S,
              intent: 'talking', emotion: 'relaxed', intensity: 0.35, interruptible: false, holdMs: 0,
              speech: this.speech(this.line('chat'), { name }), meta: { viewerId: e.viewer.id, category: 'chat' },
            },
          }
        }
        if (ctx.current) return { kind: 'ignore', reason: 'Read, not answered: reacting to something else' }
        return {
          kind: 'respond', reason: 'Chat: listening nod (talked recently)',
          plan: {
            kind: 'comment', label: 'Nod to ' + name, priority: PRIORITY.nod, expiresAt: now + 4 * S,
            intent: 'listening', emotion: 'relaxed', intensity: 0.3, interruptible: true, holdMs: 1700, speech: null,
            meta: { viewerId: e.viewer.id },
          },
        }
      }
    }
  }

  operatorLine(lineId: string, ctx: DecisionContext): PlanDraft | null {
    const line = this.library.get(lineId)
    if (!line) return null
    return {
      kind: 'operator', label: 'Operator line', priority: PRIORITY.operator, expiresAt: ctx.now + 60 * S,
      intent: 'talking', emotion: 'relaxed', intensity: 0.4, interruptible: false, holdMs: 0,
      speech: this.speech(line, {}), meta: { category: line.category },
    }
  }
}
