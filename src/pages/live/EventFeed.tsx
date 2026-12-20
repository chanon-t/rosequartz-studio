// Viewer event feed with the pipeline status of every event.
import { memo, useLayoutEffect, useRef, useState } from 'react'
import { describeEvent, type LiveEventType } from '../../live/events.ts'
import type { EventRecord, EventStatus } from '../../live/LiveSessionController.ts'
import { Icon, type IconName } from '../../playground/Icon.tsx'
import { clockText } from '../../ui/controls.tsx'

export const EVENT_ICON: Record<LiveEventType, IconName> = { join: 'userPlus', comment: 'message', like: 'heart', gift: 'gift', follow: 'star' }
const STATUS_LABEL: Record<EventStatus, string> = {
  received: 'Received',
  ignored: 'Ignored',
  queued: 'Queued',
  processing: 'Responding',
  completed: 'Done',
  dropped: 'Dropped',
}

const Row = memo(function Row({ r, start }: { r: EventRecord; start: number }) {
  const e = r.event
  return (
    <li className={'feedRow ' + e.type + ' s-' + r.status}>
      <span className="feedIcon">
        <Icon name={EVENT_ICON[e.type]} />
      </span>
      <span className="feedBody">
        <span className="feedTop">
          <b>{e.viewer.name}</b>
          <time>{clockText(e.at - start)}</time>
          {e.origin === 'auto' ? <span className="origin">auto</span> : null}
        </span>
        <span className={'feedText' + (e.type === 'comment' ? ' said' : '')}>{describeEvent(e)}</span>
        {r.note ? <span className="feedNote" title={r.note}>{(r.merged ? 'Merged · ' : '') + r.note}</span> : null}
      </span>
      <span className={'status s-' + r.status}>{STATUS_LABEL[r.status]}</span>
    </li>
  )
})

export function EventFeed({ events, start }: { events: readonly EventRecord[]; start: number }) {
  const [showLikes, setShowLikes] = useState(true)
  const list = useRef<HTMLOListElement>(null)
  const stick = useRef(true)
  const shown = showLikes ? events : events.filter((r) => r.event.type !== 'like')
  useLayoutEffect(() => {
    const el = list.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [shown.length, shown.at(-1)])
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
        {shown.length ? shown.map((r) => <Row key={r.event.id} r={r} start={start} />) : <li className="feedEmpty">Events from the audience appear here. Use the quick actions below or turn on the auto audience.</li>}
      </ol>
    </div>
  )
}
