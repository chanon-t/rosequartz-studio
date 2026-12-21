// Viewer event feed: events as recorded by the backend, with their processing status.
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { EventStatus, LiveEvent } from '../../api/types.ts'
import { describeBackendEvent, type LiveEventOrigin } from '../../live/events.ts'
import { guardrailReason, isCooldownEvent } from '../../live/guardrail.ts'
import { Icon, type IconName } from '../../playground/Icon.tsx'
import { clockText } from '../../ui/controls.tsx'

export const EVENT_ICON: Record<LiveEvent['type'], IconName> = { join: 'userPlus', comment: 'message', like: 'heart', gift: 'gift', follow: 'star', director_command: 'bolt' }

/** Backend status → label and badge style (existing feed styles). */
export const EVENT_STATUS: Record<EventStatus, { label: string; style: string }> = {
  pending: { label: 'Queued', style: 'queued' },
  deferred: { label: 'Deferred', style: 'queued' },
  processing: { label: 'Deciding', style: 'processing' },
  handled: { label: 'Answered', style: 'completed' },
  ignored: { label: 'Ignored', style: 'ignored' },
  expired: { label: 'Expired', style: 'ignored' },
  cancelled: { label: 'Cancelled', style: 'ignored' },
  blocked: { label: 'Blocked', style: 'dropped' },
  failed: { label: 'Failed', style: 'dropped' },
}

function note(e: LiveEvent): string {
  const d = e.decision
  if (!d) return ''
  const reason = guardrailReason(e) ?? d.reason.replaceAll('_', ' ')
  if (isCooldownEvent(e) && e.viewerBehavior?.cooldownUntil) return reason + ' · until ' + new Date(e.viewerBehavior.cooldownUntil).toLocaleTimeString()
  return d.mode === 'ignore' || d.mode === 'defer' ? reason : `${d.mode} · ${d.intent} · ${d.emotion}${reason ? ' · ' + reason : ''}`
}

const Row = memo(function Row({ e, start, origin }: { e: LiveEvent; start: number; origin: LiveEventOrigin | undefined }) {
  const s = EVENT_STATUS[e.status] ?? { label: e.status, style: 'ignored' }
  const text = note(e)
  return (
    <li className={'feedRow ' + e.type + ' s-' + s.style}>
      <span className="feedIcon">
        <Icon name={EVENT_ICON[e.type]} />
      </span>
      <span className="feedBody">
        <span className="feedTop">
          <b>{e.viewer.name}</b>
          <time>{clockText(Date.parse(e.receivedAt) - start)}</time>
          {e.type === 'director_command' ? <span className="origin">private command</span> : origin === 'auto' ? <span className="origin">auto</span> : null}
        </span>
        <span className={'feedText' + (e.type === 'comment' || e.type === 'director_command' ? ' said' : '')}>{describeBackendEvent(e)}</span>
        {text ? <span className="feedNote" title={text}>{text}</span> : null}
      </span>
      <span className={'status s-' + s.style}>{isCooldownEvent(e) ? 'Cooldown' : e.type === 'director_command' && e.status === 'handled' ? 'Generated' : s.label}</span>
    </li>
  )
})

export function EventFeed({ events, start, origins, empty }: { events: readonly LiveEvent[]; start: number; origins: ReadonlyMap<string, LiveEventOrigin>; empty?: string }) {
  const [showLikes, setShowLikes] = useState(true)
  const list = useRef<HTMLOListElement>(null)
  const stick = useRef(true)
  const shown = showLikes ? events : events.filter((r) => r.type !== 'like')
  const last = shown.at(-1)
  useLayoutEffect(() => {
    const el = list.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [shown.length, last?._id, last?.status])
  return (
    <div className="feed">
      <div className="feedHead">
        <h3>Live events</h3>
        <label className="miniToggle">
          <input type="checkbox" checked={showLikes} onChange={(e) => setShowLikes(e.target.checked)} />
          Likes
        </label>
      </div>
      <ol
        className="feedList"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        {shown.length ? (
          shown.map((e) => <Row key={e._id} e={e} start={start} origin={origins.get(e.externalEventId)} />)
        ) : (
          <li className="feedEmpty">{empty ?? 'Events sent to the backend appear here. Use the quick events below or turn on the auto audience.'}</li>
        )}
      </ol>
    </div>
  )
}
