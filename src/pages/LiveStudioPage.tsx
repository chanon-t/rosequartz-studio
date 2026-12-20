// Live Studio: reserved for the real broadcast workflow. Nothing here can go live; it shows
// the shared session and what the real pipeline still needs.
import { navigate } from '../app/router.ts'
import { Icon } from '../playground/Icon.tsx'
import { describeSelection } from '../studio/session.ts'
import { useSelection } from '../studio/useSelection.ts'
import { PageHeader } from '../ui/controls.tsx'

const PIPELINE: { stage: string; now: string; later: string; ready: boolean }[] = [
  { stage: 'Event source', now: 'Mock viewers (manual + auto) sent to the backend', later: 'TikTok LIVE connector (backend)', ready: false },
  { stage: 'Backend session', now: 'Queue · priority · throttling · lifecycle (rosequartz-api)', later: 'Same session pipeline', ready: true },
  { stage: 'Decisions and replies', now: 'Mock AI or real AI (Jev decisions, Gemini replies)', later: 'Same providers', ready: true },
  { stage: 'Speech', now: 'Backend TTS (Paxa, Cartesia, Gemini) · subtitles', later: 'Same voices', ready: true },
  { stage: 'Assets', now: 'Asset registry · versioned VRM and scenes from storage', later: 'Same registry', ready: true },
  { stage: 'Avatar behavior', now: 'Behavior Controller · expressions · animation · lip sync', later: 'Same runtime', ready: true },
  { stage: 'Output', now: 'Program preview in the studio', later: 'Stream output (e.g. OBS)', ready: false },
]

export function LiveStudioPage() {
  const { config, sel } = useSelection()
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
        <p className="body">{describeSelection(sel, config.aspect)}</p>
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
