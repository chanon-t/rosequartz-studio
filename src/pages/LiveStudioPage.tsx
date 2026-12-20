// Live Studio: reserved for the real broadcast workflow. Nothing here can go live; it shows
// the shared session and what the real pipeline still needs.
import { navigate } from '../app/router.ts'
import { Icon } from '../playground/Icon.tsx'
import { describeSession } from '../studio/session.ts'
import { useStudio } from '../studio/store.ts'
import { PageHeader } from '../ui/controls.tsx'

const PIPELINE: { stage: string; now: string; later: string; ready: boolean }[] = [
  { stage: 'Event source', now: 'Mock viewers (manual + auto)', later: 'TikTok LIVE events', ready: false },
  { stage: 'Live event interface', now: 'Join · Comment · Like · Gift · Follow', later: 'Same interface', ready: true },
  { stage: 'Session controller', now: 'Queue · priority · throttling · lifecycle', later: 'Same controller', ready: true },
  { stage: 'Decisions', now: 'Rule-based mock responses', later: 'LLM decision provider', ready: false },
  { stage: 'Speech', now: 'Local audio paired with fixed lines · subtitles', later: 'Text-to-speech stream', ready: false },
  { stage: 'Avatar behavior', now: 'Behavior Controller · expressions · animation · lip sync', later: 'Same runtime', ready: true },
  { stage: 'Output', now: 'Program preview in the studio', later: 'Stream output (e.g. OBS)', ready: false },
]

export function LiveStudioPage() {
  const { session } = useStudio()
  return (
    <div className="pageScroll">
      <div className="readable">
        <PageHeader title="Live Studio" subtitle="The real broadcast workspace. Not available yet: it will use the same session setup and live runtime as Live Simulation." />
        <div className="callout">
          <Icon name="lock" />
          <div>
            <b>Broadcasting is not connected.</b>
            <p>No platform account, stream key or output is configured in this version, and nothing in the studio goes on air. Rehearse in Live Simulation.</p>
          </div>
          <button className="primaryBtn small" onClick={() => navigate('live')}>
            Open Live Simulation
            <Icon name="arrowRight" />
          </button>
        </div>

        <h2 className="sectionTitle">Shared session</h2>
        <p className="body">{describeSession(session)}</p>
        <p className="note">Session setup is shared: what you configure for simulation is what Live Studio will put on air.</p>

        <h2 className="sectionTitle">Pipeline readiness</h2>
        <ol className="pipeline">
          {PIPELINE.map((p) => (
            <li key={p.stage} className={p.ready ? 'ready' : 'todo'}>
              <span className="pStage">{p.stage}</span>
              <span className="pNow">{p.now}</span>
              <span className="pLater">{p.ready ? 'Shared with broadcast' : 'Future · ' + p.later}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
