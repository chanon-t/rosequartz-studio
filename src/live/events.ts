// Unified live event interface. Every source (manual mock controls, the automatic mock
// generator, a future TikTok adapter) produces these same shapes and hands them to the
// session controller through one `emit` function.

export type LiveEventType = 'join' | 'comment' | 'like' | 'gift' | 'follow'
export type LiveEventOrigin = 'manual' | 'auto' | 'platform'

export interface Viewer {
  /** Stable per platform when available; mock sources use the name. */
  id: string
  name: string
}

interface Base<T extends LiveEventType> {
  type: T
  viewer: Viewer
}
export type JoinInput = Base<'join'>
export interface CommentInput extends Base<'comment'> {
  text: string
  /** Operator override: answer with this speech line instead of the rule-based choice. */
  replyLineId?: string
}
export interface LikeInput extends Base<'like'> {
  count: number
}
export interface GiftInput extends Base<'gift'> {
  gift: string
  quantity: number
  /** Coin value of one gift (mock catalogue). */
  value: number
}
export type FollowInput = Base<'follow'>

/** What a source emits. */
export type LiveEventInput = JoinInput | CommentInput | LikeInput | GiftInput | FollowInput

/** What the pipeline works with: the input plus identity, origin and arrival time. */
export type LiveEvent = LiveEventInput & {
  id: string
  origin: LiveEventOrigin
  /** Source label, e.g. "Manual" or "Auto generator". */
  source: string
  /** Arrival time (ms, session clock). */
  at: number
}

export type Emit = (input: LiveEventInput, origin: LiveEventOrigin, source: string) => void

/** A producer of live events. Start begins emitting; stop must end emission immediately. */
export interface LiveEventSource {
  readonly id: string
  readonly label: string
  readonly running: boolean
  start(emit: Emit): void
  stop(): void
}

export const EVENT_LABEL: Record<LiveEventType, string> = {
  join: 'Joined',
  comment: 'Comment',
  like: 'Like',
  gift: 'Gift',
  follow: 'Follow',
}

/** One-line description for feeds and logs. */
export function describeEvent(e: LiveEventInput): string {
  switch (e.type) {
    case 'join':
      return 'joined the live'
    case 'comment':
      return e.text
    case 'like':
      return `sent ${e.count} like${e.count === 1 ? '' : 's'}`
    case 'gift':
      return `sent ${e.gift} ×${e.quantity}`
    case 'follow':
      return 'followed'
  }
}

export const viewerNamed = (name: string): Viewer => ({ id: name.trim().toLowerCase(), name: name.trim() })
