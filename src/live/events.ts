// Mock audience events. The manual controls and the automatic audience are event generators
// only: every event they emit is sent to the backend session, which owns queueing, decisions
// and responses. (Real platform events will be ingested by a backend connector, not here.)
import type { EventInput, LiveEvent } from '../api/types.ts'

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

/** The backend event body for a generated event. Each call gets a new idempotency key. */
export function toEventInput(e: LiveEventInput, id: string = crypto.randomUUID()): EventInput {
  const base = { externalEventId: id, source: 'mock' as const, viewer: { id: e.viewer.id.slice(0, 150) || 'viewer', name: e.viewer.name.slice(0, 80) || 'Viewer' } }
  switch (e.type) {
    case 'comment':
      return { ...base, type: 'comment', payload: { text: e.text.trim().slice(0, 1000) } }
    case 'like':
      return { ...base, type: 'like', payload: { count: Math.max(1, Math.min(10000, Math.round(e.count))) } }
    case 'gift':
      return { ...base, type: 'gift', payload: { name: e.gift.slice(0, 100), quantity: Math.max(1, Math.min(1000, Math.round(e.quantity))) } }
    case 'join':
      return { ...base, type: 'join', payload: {} }
    case 'follow':
      return { ...base, type: 'follow', payload: {} }
  }
}

/** One-line description of a backend event. */
export function describeBackendEvent(e: LiveEvent): string {
  switch (e.type) {
    case 'join':
      return 'joined the live'
    case 'comment':
    case 'director_command':
      return e.payload.text
    case 'like':
      return `sent ${e.payload.count} like${e.payload.count === 1 ? '' : 's'}`
    case 'gift':
      return `sent ${e.payload.name} ×${e.payload.quantity}`
    case 'follow':
      return 'followed'
  }
}
