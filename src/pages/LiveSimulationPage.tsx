// Live Simulation: rehearse an AI livestream with mock viewers. One workspace: the program
// preview stays in place while the side panel switches from session setup to operation.
import { useEffect, useReducer, useState } from 'react'
import { navigate, setLeaveGuard } from '../app/router.ts'
import { createLiveRuntime, type LiveRuntime } from '../live/createLiveRuntime.ts'
import type { SessionSnapshot } from '../live/LiveSessionController.ts'
import { speechLibrary } from '../live/speech.ts'
import { applyVoicePack, pairVoice } from '../live/voicePack.ts'
import { Icon } from '../playground/Icon.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { CAMERA_FRAME, describeSession, lookFor, sceneById, type CameraPreset, type SessionConfig } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { clockText, ProgramFrame, Segmented, useToast } from '../ui/controls.tsx'
import { EventFeed } from './live/EventFeed.tsx'
import { InjectPanel } from './live/InjectPanel.tsx'
import { Inspector } from './live/Inspector.tsx'
import { SessionSetup } from './live/SessionSetup.tsx'
import { SpeechLibraryDialog } from './live/SpeechLibraryDialog.tsx'

export function LiveSimulationPage() {
  const rt = useRuntime()
  const { session: config, light } = useStudio()
  const [live, setLive] = useState<LiveRuntime | null>(null)
  const [snap, setSnap] = useState<SessionSnapshot | null>(null)
  const [inspector, setInspector] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [captions, setCaptions] = useState(true)
  const [toast, notify] = useToast()
  const library = speechLibrary()
  const [, libVersion] = useReducer((x: number) => x + 1, 0)
  useEffect(() => library.subscribe(libVersion), [library])
  // Airina's pre-rendered voice (npm run voice): pair matching lines, also after edits/restores.
  useEffect(() => {
    let alive = true
    void applyVoicePack(library).then((n) => alive && n > 0 && notify(`Airina's voice ready · ${n} lines`))
    const off = library.subscribe(() => pairVoice(library))
    return () => {
      alive = false
      off()
    }
  }, [library, notify])

  const running = snap?.phase === 'live'
  const scene = sceneById(config.sceneId)

  // Stage the shared avatar for this session (outfit, scene, pose). Camera is applied
  // separately so switching cameras on air never re-stages the scene.
  useEffect(() => rt?.reset(), [rt])
  const { camera, ...staged } = config
  const stageKey = JSON.stringify([staged, light])
  useEffect(() => {
    if (!rt) return
    rt.stage(lookFor(studio.get().session, studio.get().light, false)).catch((e: unknown) =>
      notify('Could not stage the session. ' + (e instanceof Error ? e.message : String(e))),
    )
  }, [rt, stageKey, notify])
  useEffect(() => {
    rt?.viewer.setFrame(CAMERA_FRAME[camera])
  }, [rt, camera])

  // Live pipeline for this page: created on enter, fully torn down on leave.
  useEffect(() => {
    if (!rt) return
    let alive = true
    let made: LiveRuntime | null = null
    let unsub: (() => void) | null = null
    createLiveRuntime(rt, library, notify)
      .then((l) => {
        if (!alive) return l.dispose()
        made = l
        setLive(l)
        unsub = l.session.subscribe(setSnap)
      })
      .catch((e: unknown) => alive && notify('Live runtime unavailable. ' + (e instanceof Error ? e.message : String(e))))
    return () => {
      alive = false
      unsub?.()
      made?.dispose()
      setLive(null)
      setSnap(null)
    }
  }, [rt, library, notify])

  // Leaving the page ends a running simulation; ask first.
  useEffect(() => {
    setLeaveGuard(() => (live?.session.live ? 'End the running simulation and leave this page?' : null))
    return () => setLeaveGuard(null)
  }, [live])

  const start = () => {
    if (!live) return
    live.player.prime() // user gesture: later speech audio may start from timers
    live.session.start(config)
    live.session.startSource('manual')
  }
  const end = () => live?.session.end()
  const setAuto = (on: boolean) => (on ? live?.session.startSource('auto') : live?.session.stopSource('auto'))
  const change = (patch: Partial<SessionConfig>) => studio.setSession(patch)

  const autoRunning = !!snap?.sources.find((s) => s.id === 'auto')?.running
  const perf = snap?.performer
  const lastSession = snap?.phase === 'ended' ? snap : null
  const paired = library.list().filter((l) => l.audio).length

  return (
    <div className={'liveGrid' + (inspector ? ' withInspector' : '')}>
      <section className="programColumn">
        <header className="programHead">
          <div className="programTitle">
            {running ? (
              <span className="onAir">
                <i />
                Simulating
              </span>
            ) : (
              <span className="offAir">Setup</span>
            )}
            <div>
              <h1>Live Simulation</h1>
              <p>{describeSession(running && snap?.config ? snap.config : config)}</p>
            </div>
          </div>
          <div className="programStats">
            {running && snap ? (
              <>
                <span title="Session duration">
                  <Icon name="clock" />
                  {clockText(snap.now - snap.startedAt)}
                </span>
                <span title="Viewers seen this session">
                  <Icon name="eye" />
                  {snap.stats.viewers}
                </span>
                <span title="Likes">
                  <Icon name="heart" />
                  {snap.stats.likes}
                </span>
                <span title="Gift coins">
                  <Icon name="gift" />
                  {snap.stats.coins}
                </span>
              </>
            ) : null}
            <button className={'ghostBtn' + (inspector ? ' active' : '')} aria-pressed={inspector} onClick={() => setInspector(!inspector)}>
              <Icon name="activity" />
              Inspector
            </button>
            {running ? (
              <button className="stopBtn" title="End simulation" onClick={end}>
                <Icon name="stop" />
                End
              </button>
            ) : null}
          </div>
        </header>

        <div className="programBody">
          <div className="stageWell program">
            <ProgramFrame aspect={(running && snap?.config?.aspect) || config.aspect}>
              <RuntimeSlot />
              {captions && perf?.subtitle ? (
                <div className="caption" lang="th">
                  {perf.subtitle}
                </div>
              ) : null}
              <LoadingVeil busy={!live} title={rt && !live ? 'Preparing behaviors…' : undefined} />
            </ProgramFrame>
          </div>
          {inspector && snap ? <Inspector snap={snap} onClose={() => setInspector(false)} /> : null}
        </div>

        <footer className="programFoot">
          <div className="responseStatus" aria-live="polite">
            <span className={'dot ' + (perf?.planLabel ? (perf.speech.mode ? 'speaking' : 'reacting') : 'idle')} />
            {perf?.planLabel ? (
              <span>
                <b>{perf.speech.mode === 'loading' ? 'Preparing' : perf.speech.mode ? 'Speaking' : 'Reacting'}</b> · {perf.planLabel}
                {perf.speech.mode === 'text' ? <em> subtitle only</em> : perf.speech.mode === 'audio' ? <em> audio</em> : null}
              </span>
            ) : (
              <span>
                <b>Living Idle</b>
                {running ? ' · waiting for the audience' : ' · preview'}
              </span>
            )}
            {snap?.queue.length ? <span className="queued">{snap.queue.length} waiting</span> : null}
          </div>
          <div className="programTools">
            <label className="miniToggle">
              <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
              Captions
            </label>
            <Segmented
              label="Camera"
              small
              value={config.camera}
              onChange={(c: CameraPreset) => change({ camera: c })}
              options={(['close', 'medium', 'wide'] as const).map((id) => ({ id, label: scene.cameras[id] }))}
            />
          </div>
        </footer>
      </section>

      <aside className="operatorPanel">
        {running && live && snap ? (
          <>
            <EventFeed events={snap.events} start={snap.startedAt} />
            <InjectPanel manual={live.manual} auto={live.auto} autoRunning={autoRunning} library={library} onAuto={setAuto} />
            <button className="ghostBtn wide libraryBtn" onClick={() => setLibraryOpen(true)}>
              <Icon name="list" />
              Speech library · {library.list().length} lines{paired ? ` · ${paired} with audio` : ''}
            </button>
          </>
        ) : (
          <div className="setupPanel">
            <div className="setupIntro">
              <h2>Session setup</h2>
              <p>The preview shows exactly what goes on air. Events come from mock viewers; nothing is broadcast.</p>
            </div>
            <SessionSetup config={config} onChange={change} cpu={!!rt?.viewer.cpu}>
              <div className="panelSection">
                <div className="sectionHead">
                  <h3>Mock speech</h3>
                  <button className="linkBtn" onClick={() => setLibraryOpen(true)}>
                    Edit library
                  </button>
                </div>
                <p className="note">
                  {library.list().length} Thai response lines{paired ? `, ${paired} paired with local audio` : ', subtitles only'}. Pair your own recordings with fixed lines for lip-synced speech.
                </p>
              </div>
            </SessionSetup>
            {lastSession ? (
              <p className="lastSession">
                Last session · {clockText(lastSession.endedAt - lastSession.startedAt)} · {lastSession.stats.received} events · {lastSession.stats.completed} responses · {lastSession.stats.dropped} dropped
              </p>
            ) : null}
            <div className="setupFoot">
              <button className="primaryBtn big" disabled={!live} onClick={start}>
                <Icon name="play" />
                Start simulation
              </button>
              <button className="linkBtn" onClick={() => navigate('scenes')}>
                More scene and lighting options
              </button>
            </div>
          </div>
        )}
      </aside>
      <SpeechLibraryDialog
        library={library}
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        canSay={running}
        onSay={(id) => {
          if (live?.session.say(id)) notify('Queued for Airina')
        }}
        notify={notify}
      />
      {toast}
    </div>
  )
}
