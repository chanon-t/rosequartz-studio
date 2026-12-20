// Mock event controls: quick actions, a custom event form and the automatic audience.
// Everything goes through the ManualEventSource / AutoEventSource into the same pipeline.
import { useState, type FormEvent } from 'react'
import { MOCK_GIFTS, QUICK_COMMENTS, giftByName } from '../../data/live/mock.ts'
import { viewerNamed, type LiveEventInput, type LiveEventType } from '../../live/events.ts'
import { AUTO_PACES, type AutoEventSource, type AutoPace, type ManualEventSource } from '../../live/mockSources.ts'
import { SPEECH_CATEGORIES, type SpeechLibrary } from '../../live/speech.ts'
import { Icon } from '../../playground/Icon.tsx'
import { Segmented } from '../../ui/controls.tsx'
import { EVENT_ICON } from './EventFeed.tsx'

interface Quick {
  label: string
  icon: LiveEventType
  make(name: string, manual: ManualEventSource): LiveEventInput
}

const QUICK: Quick[] = [
  { label: 'Viewer joins', icon: 'join', make: (n) => ({ type: 'join', viewer: viewerNamed(n) }) },
  { label: 'Says hello', icon: 'comment', make: (n) => ({ type: 'comment', viewer: viewerNamed(n), text: QUICK_COMMENTS.hello }) },
  { label: 'Asks a question', icon: 'comment', make: (n) => ({ type: 'comment', viewer: viewerNamed(n), text: QUICK_COMMENTS.question }) },
  { label: 'Random comment', icon: 'comment', make: (n, m) => ({ type: 'comment', viewer: viewerNamed(n), text: m.randomComment() }) },
  { label: 'Likes ×15', icon: 'like', make: (n) => ({ type: 'like', viewer: viewerNamed(n), count: 15 }) },
  { label: 'Rose ×1', icon: 'gift', make: (n) => ({ type: 'gift', viewer: viewerNamed(n), gift: 'Rose', quantity: 1, value: 1 }) },
  { label: 'Teddy Bear', icon: 'gift', make: (n) => ({ type: 'gift', viewer: viewerNamed(n), gift: 'Teddy Bear', quantity: 1, value: 99 }) },
  { label: 'Follows', icon: 'follow', make: (n) => ({ type: 'follow', viewer: viewerNamed(n) }) },
]

const TYPES: { id: LiveEventType; label: string }[] = [
  { id: 'comment', label: 'Comment' },
  { id: 'join', label: 'Join' },
  { id: 'like', label: 'Like' },
  { id: 'gift', label: 'Gift' },
  { id: 'follow', label: 'Follow' },
]

export function InjectPanel(p: { manual: ManualEventSource; auto: AutoEventSource; autoRunning: boolean; library: SpeechLibrary; onAuto(on: boolean): void }) {
  const [type, setType] = useState<LiveEventType>('comment')
  const [name, setName] = useState('Mochi')
  const [text, setText] = useState('วันนี้เป็นยังไงบ้าง')
  const [reply, setReply] = useState('')
  const [likes, setLikes] = useState(10)
  const [gift, setGift] = useState('Rose')
  const [qty, setQty] = useState(1)
  const [pace, setPace] = useState<AutoPace>(p.auto.pace)

  const send = (e: FormEvent) => {
    e.preventDefault()
    const viewer = viewerNamed(name.trim() || p.manual.nextViewerName())
    let input: LiveEventInput
    switch (type) {
      case 'comment':
        if (!text.trim()) return
        input = { type, viewer, text: text.trim().slice(0, 200), ...(reply ? { replyLineId: reply } : {}) }
        break
      case 'like':
        input = { type, viewer, count: Math.max(1, Math.min(999, Math.round(likes) || 1)) }
        break
      case 'gift':
        input = { type, viewer, gift, quantity: Math.max(1, Math.min(99, Math.round(qty) || 1)), value: giftByName(gift).value }
        break
      default:
        input = { type, viewer }
    }
    p.manual.send(input)
  }

  return (
    <div className="inject">
      <div className={'injectBlock autoBlock' + (p.autoRunning ? ' running' : '')}>
        <div className="autoHead">
          <div>
            <h3>Auto audience</h3>
            <small>{p.autoRunning ? 'Generating mock events…' : 'Generates joins, chat, likes, gifts and follows.'}</small>
          </div>
          <button className={p.autoRunning ? 'stopBtn' : 'ghostBtn'} onClick={() => p.onAuto(!p.autoRunning)}>
            <Icon name={p.autoRunning ? 'stop' : 'bolt'} />
            {p.autoRunning ? 'Stop' : 'Start'}
          </button>
        </div>
        <Segmented
          label="Pace"
          small
          value={pace}
          onChange={(v) => {
            setPace(v)
            p.auto.setPace(v)
          }}
          options={AUTO_PACES.map((a) => ({ id: a.id, label: a.label }))}
        />
      </div>
      <div className="injectBlock">
        <h3>Quick events</h3>
        <div className="quickGrid">
          {QUICK.map((q) => (
            <button key={q.label} className={'quick ' + q.icon} onClick={() => p.manual.send(q.make(p.manual.nextViewerName(), p.manual))}>
              <Icon name={EVENT_ICON[q.icon]} />
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <details className="injectBlock customBlock">
        <summary>
          <h3>Custom event</h3>
          <Icon name="down" />
        </summary>
        <form onSubmit={send}>
        <Segmented<LiveEventType> label="Event type" small value={type} onChange={setType} options={TYPES} />
        <div className="formRow">
          <label className="field grow">
            <span>Viewer</span>
            <input value={name} maxLength={32} onChange={(e) => setName(e.target.value)} placeholder="Random viewer" />
          </label>
          {type === 'like' ? (
            <label className="field narrow">
              <span>Likes</span>
              <input type="number" min={1} max={999} value={likes} onChange={(e) => setLikes(+e.target.value)} />
            </label>
          ) : null}
          {type === 'gift' ? (
            <>
              <label className="field grow">
                <span>Gift</span>
                <select value={gift} onChange={(e) => setGift(e.target.value)}>
                  {MOCK_GIFTS.map((g) => (
                    <option key={g.name} value={g.name}>
                      {g.name} · {g.value} coins
                    </option>
                  ))}
                </select>
              </label>
              <label className="field narrow">
                <span>Qty</span>
                <input type="number" min={1} max={99} value={qty} onChange={(e) => setQty(+e.target.value)} />
              </label>
            </>
          ) : null}
        </div>
        {type === 'comment' ? (
          <>
            <label className="field">
              <span>Comment</span>
              <textarea rows={2} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <label className="field">
              <span>Airina replies with</span>
              <select value={reply} onChange={(e) => setReply(e.target.value)}>
                <option value="">Automatic (rule-based)</option>
                {SPEECH_CATEGORIES.map((c) => (
                  <optgroup key={c.id} label={c.label}>
                    {p.library.list(c.id).map((l) => (
                      <option key={l.id} value={l.id}>
                        {(l.audio ? '♪ ' : '') + l.text.slice(0, 60)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </>
        ) : null}
        <button className="primaryBtn" type="submit">
          <Icon name="send" />
          Send {TYPES.find((t) => t.id === type)!.label.toLowerCase()}
        </button>
        </form>
      </details>

    </div>
  )
}
