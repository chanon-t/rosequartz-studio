// Runtime Inspector: read-only view of session, avatar, queue and decisions.
import type { DecisionOutcome, SessionSnapshot } from '../../live/LiveSessionController.ts'
import { Icon } from '../../playground/Icon.tsx'
import { clockText } from '../../ui/controls.tsx'

const OUTCOME: Record<DecisionOutcome, string> = {
  respond: 'Queued',
  merge: 'Merged',
  ignore: 'Ignored',
  start: 'Started',
  complete: 'Done',
  interrupt: 'Cut',
  drop: 'Dropped',
}
const sec = (ms: number) => (ms / 1000).toFixed(1) + ' s'

export function Inspector({ snap, onClose }: { snap: SessionSnapshot; onClose(): void }) {
  const p = snap.performer
  const s = snap.stats
  const t0 = snap.startedAt
  const speech =
    p.speech.mode === 'audio'
      ? `${p.speech.playing ? 'Playing' : 'Finishing'} · ${p.speech.audioName ?? 'audio'} ${p.speech.time.toFixed(1)}/${p.speech.duration.toFixed(1)} s`
      : p.speech.mode === 'loading'
        ? 'Loading paired audio…'
        : p.speech.mode === 'text'
          ? 'Subtitle only (no paired audio)'
          : 'Silent'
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
          <dd>{snap.phase === 'live' ? 'Live · ' + clockText(snap.now - t0) : snap.phase === 'ended' ? 'Ended' : 'Setup'}</dd>
          <dt>Decisions</dt>
          <dd>{snap.provider}</dd>
          <dt>Sources</dt>
          <dd>{snap.sources.map((x) => x.label + (x.running ? ' ●' : ' ○')).join(' · ')}</dd>
        </dl>

        <h4>Avatar</h4>
        <dl className="kv">
          <dt>Behavior</dt>
          <dd>
            {p.intent} · {p.phase}
          </dd>
          <dt>Expression</dt>
          <dd>{p.expression}</dd>
          <dt>Animation</dt>
          <dd>{p.animation.id ? `${p.animation.id} ${p.animation.playing ? '▶' : '■'} ${p.animation.time.toFixed(1)}/${p.animation.duration.toFixed(1)} s` : 'Living Idle only'}</dd>
          <dt>Speech</dt>
          <dd>{speech}</dd>
          <dt>Responding</dt>
          <dd>{p.planLabel ?? '—'}</dd>
        </dl>

        <h4>Counters</h4>
        <div className="counters">
          {(
            [
              ['Received', s.received],
              ['Ignored', s.ignored],
              ['Merged', s.merged],
              ['Queued', s.queued],
              ['Started', s.processed],
              ['Completed', s.completed],
              ['Dropped', s.dropped],
              ['Cut short', s.interrupted],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <b>{v}</b>
              <span>{k}</span>
            </div>
          ))}
        </div>

        <h4>Queue · {snap.queue.length} waiting</h4>
        {snap.queue.length ? (
          <ol className="queueList">
            {snap.queue.map((q) => (
              <li key={q.id}>
                <span className="prio">{q.priority}</span>
                <span className="qText">
                  <b>{q.label}</b>
                  <small>
                    {q.intent}
                    {q.speech ? (q.speech.audio ? ' · audio' : ' · subtitle') : ' · no speech'} · waited {sec(snap.now - q.createdAt)} · expires in {sec(Math.max(0, q.expiresAt - snap.now))}
                  </small>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="note">Nothing waiting.</p>
        )}

        <h4>Recent decisions</h4>
        <ol className="decisionList">
          {snap.decisions
            .slice(-40)
            .reverse()
            .map((d) => (
              <li key={d.id} className={'d-' + d.outcome}>
                <time>{clockText(d.at - t0)}</time>
                <span className="dOutcome">{OUTCOME[d.outcome]}</span>
                <span className="dText">
                  {d.text}
                  <small>{d.reason}</small>
                </span>
              </li>
            ))}
        </ol>
      </div>
    </aside>
  )
}
