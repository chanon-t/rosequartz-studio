// Runtime inspector: read-only view of the backend session, its queue and responses, and the
// avatar's local playback.
import type { LiveResponse, ResponseStatus } from '../../api/types.ts'
import type { LiveSnapshot } from '../../live/BackendLiveSession.ts'
import { CONNECTOR_STATE } from '../../live/connector.ts'
import type { AvatarStatus } from '../../live/createLiveRuntime.ts'
import { Icon } from '../../playground/Icon.tsx'
import { clockText } from '../../ui/controls.tsx'
import { EVENT_STATUS } from './EventFeed.tsx'

const RESPONSE_STATUS: Record<ResponseStatus, string> = {
  generating: 'Generating',
  ready: 'Ready',
  playing: 'Playing',
  completed: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

function latency(r: LiveResponse): string {
  const m = r.metrics as { queueMs?: number; tts?: { latencyMs?: number }; llm?: { latencyMs?: number } } | undefined
  const parts = [m?.queueMs != null ? `queue ${(m.queueMs / 1000).toFixed(1)} s` : '', m?.llm?.latencyMs != null ? `llm ${(m.llm.latencyMs / 1000).toFixed(1)} s` : '', m?.tts?.latencyMs != null ? `tts ${(m.tts.latencyMs / 1000).toFixed(1)} s` : '']
  return parts.filter(Boolean).join(' · ')
}

export function Inspector({ snap, avatar, onClose }: { snap: LiveSnapshot; avatar: AvatarStatus | null; onClose(): void }) {
  const s = snap.session
  const p = snap.playback
  const t0 = Date.parse(s.startedAt)
  const ev = snap.state?.statistics.events ?? {}
  const rs = snap.state?.statistics.responses ?? {}
  const c = snap.state?.connector
  const waiting = snap.events.filter((e) => e.status === 'pending' || e.status === 'deferred' || e.status === 'processing')
  const speech =
    p.mode === 'audio'
      ? `${p.audio.playing ? 'Playing' : 'Starting'} · ${p.audio.time.toFixed(1)}/${p.audio.duration.toFixed(1)} s`
      : p.stage === 'loading'
        ? 'Loading response audio…'
        : p.mode === 'text'
          ? 'Subtitle only (no audio in this response)'
          : p.mode === 'silent'
            ? 'Silent reaction'
            : 'Idle'
  return (
    <aside className="inspector" aria-label="Runtime inspector">
      <div className="inspectorHead">
        <h3>
          <Icon name="activity" />
          Runtime inspector
        </h3>
        <button className="iconBtn small" title="Close inspector" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="inspectorScroll">
        <dl className="kv">
          <dt>Session</dt>
          <dd title={s._id}>
            {s.status} · {s._id.slice(0, 8)}
          </dd>
          <dt>Engine</dt>
          <dd>{s.engine === 'ai' ? 'Real AI (paid)' : 'Mock AI'}</dd>
          <dt>Stream</dt>
          <dd>{snap.connection}</dd>
          <dt>Playback</dt>
          <dd>{p.role === 'owner' ? 'This tab (owner)' : 'Muted monitor · output owns playback'}</dd>
          <dt>Voice</dt>
          <dd>
            {s.characterSnapshot.voice.name} · {s.characterSnapshot.voice.provider}
          </dd>
          <dt>Visual</dt>
          <dd>
            {s.characterSnapshot.visual
              ? `${s.characterSnapshot.visual.model.assetId}@${s.characterSnapshot.visual.model.version} · ${s.characterSnapshot.visual.scene.id}${s.characterSnapshot.visual.scene.asset ? '@' + s.characterSnapshot.visual.scene.asset.version : ''}`
              : '—'}
          </dd>
        </dl>

        <h4>Avatar</h4>
        <dl className="kv">
          <dt>Behavior</dt>
          <dd>{avatar ? `${avatar.behavior.intent} · ${avatar.behavior.phase}` : '—'}</dd>
          <dt>Expression</dt>
          <dd>{avatar?.expression ?? '—'}</dd>
          <dt>Animation</dt>
          <dd>{avatar?.animation.id ? `${avatar.animation.id} ${avatar.animation.playing ? '▶' : '■'} ${avatar.animation.time.toFixed(1)}/${avatar.animation.duration.toFixed(1)} s` : 'Living Idle only'}</dd>
          <dt>Speech</dt>
          <dd>{speech}</dd>
          <dt>Response</dt>
          <dd>{p.responseId ? `${p.intent} · ${p.emotion} · ${p.responseId.slice(0, 8)}` : '—'}</dd>
        </dl>

        {c ? (
          <>
            <h4>TikTok connector</h4>
            <dl className="kv">
              <dt>State</dt>
              <dd>
                {CONNECTOR_STATE[c.state]?.label ?? c.state}
                {c.error ? ' · ' + c.error : ''}
                {c.retryAttempt ? ' · retry ' + c.retryAttempt : ''}
              </dd>
              <dt>Account</dt>
              <dd>@{c.username}</dd>
              <dt>Room</dt>
              <dd>{c.roomId ?? '—'}</dd>
              <dt>Last event</dt>
              <dd>{c.lastEventAt ? clockText(Date.parse(c.lastEventAt) - t0) : '—'}</dd>
              <dt>Intake</dt>
              <dd>{c.pendingIngress} buffered</dd>
            </dl>
            <div className="counters">
              {(
                [
                  ['Received', c.counters.received],
                  ['Stored', c.counters.persisted],
                  ['Duplicate', c.counters.duplicates],
                  ['Filtered', c.counters.ignored],
                  ['Invalid', c.counters.invalid],
                  ['Dropped', c.counters.dropped],
                  ['Errors', c.counters.ingestErrors],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <b>{v}</b>
                  <span>{k}</span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <h4>Backend counters</h4>
        <div className="counters">
          {(
            [
              ['Events', Object.values(ev).reduce((a, b) => a + (b ?? 0), 0)],
              ['Answered', ev.handled ?? 0],
              ['Ignored', (ev.ignored ?? 0) + (ev.expired ?? 0)],
              ['Blocked', (ev.blocked ?? 0) + (ev.failed ?? 0)],
              ['Responses', Object.values(rs).reduce((a, b) => a + (b ?? 0), 0)],
              ['Completed', rs.completed ?? 0],
              ['Failed', rs.failed ?? 0],
              ['Cancelled', rs.cancelled ?? 0],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <b>{v}</b>
              <span>{k}</span>
            </div>
          ))}
        </div>

        <h4>Backend queue · {waiting.length} waiting</h4>
        {waiting.length ? (
          <ol className="queueList">
            {waiting.map((e) => (
              <li key={e._id}>
                <span className="prio">{e.priority}</span>
                <span className="qText">
                  <b>
                    {e.viewer.name} · {e.type}
                  </b>
                  <small>
                    {EVENT_STATUS[e.status].label} · received {clockText(Date.parse(e.receivedAt) - t0)}
                  </small>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="note">Nothing waiting.</p>
        )}

        <h4>Recent responses</h4>
        <ol className="decisionList">
          {snap.responses.map((r) => (
            <li key={r._id} className={'d-' + (r.status === 'completed' ? 'complete' : r.status === 'failed' || r.status === 'cancelled' ? 'drop' : 'start')}>
              <time>{clockText(Date.parse(r.createdAt) - t0)}</time>
              <span className="dOutcome">{RESPONSE_STATUS[r.status]}</span>
              <span className="dText">
                {r.text ?? `${r.mode} · ${r.intent}`}
                <small>
                  {[`${r.intent} · ${r.emotion}`, r.audio ? 'audio' : r.text ? 'text' : 'silent', r.error, latency(r)].filter(Boolean).join(' · ')}
                </small>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  )
}
