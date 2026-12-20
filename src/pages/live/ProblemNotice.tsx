// Operator-facing problem shown in a session setup panel (Live Simulation and Live Studio).
import type { Session } from '../../api/types.ts'
import { Icon } from '../../playground/Icon.tsx'

export type Problem =
  | { kind: 'conflict'; message: string; active: Session | null }
  | { kind: 'unavailable' | 'error' | 'failed'; message: string }

export function ProblemNotice({ problem, onEndOther, onDismiss }: { problem: Problem; onEndOther(id: string): void; onDismiss(): void }) {
  const title = { conflict: 'Session conflict', unavailable: 'Provider unavailable', error: 'Could not start', failed: 'Session failed' }[problem.kind]
  return (
    <div className={'notice ' + (problem.kind === 'conflict' ? 'warn' : 'error') + ' compact'} role="alert">
      <Icon name="alert" />
      <div>
        <b>{title}</b>
        <p>{problem.message}</p>
        {problem.kind === 'conflict' && problem.active ? (
          <p>
            Active: {problem.active.characterSnapshot.name} · {problem.active.mode === 'live' ? 'TikTok LIVE · ' : ''}
            {problem.active.engine === 'ai' ? 'Real AI' : 'Mock AI'} · started {new Date(problem.active.startedAt).toLocaleTimeString()}
          </p>
        ) : null}
        {problem.kind === 'unavailable' ? <p>The backend refused this configuration; nothing was started and no fallback was used.</p> : null}
      </div>
      <div className="noticeActions">
        {problem.kind === 'conflict' && problem.active ? (
          <button className="stopBtn" onClick={() => onEndOther(problem.active!._id)}>
            End it
          </button>
        ) : null}
        <button className="iconBtn small" title="Dismiss" onClick={onDismiss}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  )
}
