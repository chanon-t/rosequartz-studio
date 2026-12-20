// The response line under the program preview: what the character is doing right now.
import type { LiveResponse } from '../../api/types.ts'
import type { PlaybackStatus } from '../../live/responsePlayback.ts'

export function ResponseStatus({ p, current, idle, waiting }: { p: PlaybackStatus | undefined; current: LiveResponse | null; idle: string; waiting: number }) {
  return (
    <div className="responseStatus" aria-live="polite">
      <span className={'dot ' + (p?.responseId ? (p.mode === 'silent' ? 'reacting' : 'speaking') : current?.status === 'generating' ? 'reacting' : 'idle')} />
      {p?.responseId ? (
        <span>
          <b>{p.stage === 'loading' ? 'Preparing audio' : p.mode === 'silent' ? 'Reacting' : 'Speaking'}</b> · {p.intent} · {p.emotion}
          {p.mode === 'text' ? <em> subtitle only</em> : p.mode === 'audio' ? <em> audio</em> : null}
        </span>
      ) : current?.status === 'generating' ? (
        <span>
          <b>Backend is preparing a response…</b>
        </span>
      ) : (
        <span>
          <b>Living Idle</b>
          {idle}
        </span>
      )}
      {waiting ? <span className="queued">{waiting} waiting</span> : null}
    </div>
  )
}
