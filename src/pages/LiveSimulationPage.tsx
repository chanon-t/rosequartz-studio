// Live Simulation: rehearse an AI livestream with mock viewers against the backend session
// pipeline. The backend owns queueing, decisions and responses; this page stages the avatar
// from the session's visual snapshot, sends mock audience events and performs returned
// responses. The program preview stays in place while the side panel switches from setup to
// operation.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError, errorMessage } from '../api/client.ts'
import type { Session } from '../api/types.ts'
import { navigate, setLeaveGuard } from '../app/router.ts'
import { giftByName } from '../data/live/mock.ts'
import { BackendLiveSession, type LiveSnapshot } from '../live/BackendLiveSession.ts'
import { createLiveRuntime, type AvatarStatus, type LiveRuntime } from '../live/createLiveRuntime.ts'
import type { LiveEventInput, LiveEventOrigin } from '../live/events.ts'
import { AutoEventSource, ManualEventSource } from '../live/mockSources.ts'
import { Icon } from '../playground/Icon.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { catalog as catalogStore } from '../studio/catalog.ts'
import { sceneCameras } from '../studio/scenes.ts'
import { describeSelection, lookFor, lookForSnapshot, type OutputAspect, type SessionConfig } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { useSelection } from '../studio/useSelection.ts'
import { BackendNotice } from '../ui/BackendNotice.tsx'
import { clockText, ProgramFrame, Segmented, useToast } from '../ui/controls.tsx'
import { EventFeed } from './live/EventFeed.tsx'
import { InjectPanel } from './live/InjectPanel.tsx'
import { Inspector } from './live/Inspector.tsx'
import { SessionSetup } from './live/SessionSetup.tsx'

type Problem =
  | { kind: 'conflict'; message: string; active: Session | null }
  | { kind: 'unavailable' | 'error' | 'failed'; message: string }

const aspectOf = (a: string): OutputAspect => (a === '9:16' ? '9:16' : '16:9')

async function findActiveSession(): Promise<Session | null> {
  const list = await api.sessions({ limit: 10, mode: 'test' }).catch(() => [])
  return list.find((s) => s.status === 'active') ?? null
}

export function LiveSimulationPage() {
  const rt = useRuntime()
  const { light } = useStudio()
  const { catalog, config, sel, cpu } = useSelection()
  const [live, setLive] = useState<LiveRuntime | null>(null)
  const [session, setSession] = useState<BackendLiveSession | null>(null)
  const [snap, setSnap] = useState<LiveSnapshot | null>(null)
  const [last, setLast] = useState<LiveSnapshot | null>(null)
  const [starting, setStarting] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [inspector, setInspector] = useState(false)
  const [captions, setCaptions] = useState(true)
  const [autoRunning, setAutoRunning] = useState(false)
  const [avatar, setAvatar] = useState<AvatarStatus | null>(null)
  const [, setTick] = useState(0)
  const [toast, notify] = useToast()
  const sources = useMemo(() => ({ manual: new ManualEventSource(), auto: new AutoEventSource() }), [])
  const sessionRef = useRef<BackendLiveSession | null>(null)
  const endingRef = useRef(false)
  const finished = useRef(new WeakSet<BackendLiveSession>())

  const running = !!session && snap?.session.status === 'active'
  const visual = running ? snap!.session.characterSnapshot.visual ?? null : null

  // ----- staging: preview from the selection; on air from the immutable session snapshot -----
  useEffect(() => rt?.reset(), [rt])
  const look = useMemo(() => {
    if (running && visual && snap) return lookForSnapshot(visual, snap.session.characterSnapshot.name, snap.session.configuration.pose, config.camera, light)
    return sel ? lookFor(sel, light, false) : null
  }, [running, visual, snap?.session.characterSnapshot.name, snap?.session.configuration.pose, config.camera, light, sel])
  const stageKey = look ? JSON.stringify([look.model.key, look.room?.key ?? null, look.seated, light]) : ''
  useEffect(() => {
    if (!rt || !look || starting) return
    rt.stage(look).catch((e: unknown) => notify('Could not stage the session. ' + errorMessage(e)))
    // Camera changes only reframe (below); everything else re-stages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rt, stageKey, notify])
  useEffect(() => {
    if (look) rt?.viewer.setFrame(look.frame)
  }, [rt, look?.frame])

  // Leaving the page ends a running session. Declared before the avatar services so this
  // cleanup runs first (playback stops before the player is disposed).
  useEffect(
    () => () => {
      const ls = sessionRef.current
      sessionRef.current = null
      sources.auto.stop()
      sources.manual.stop()
      if (ls) {
        endingRef.current = true
        void ls.end().catch(() => {}).finally(() => ls.dispose())
      }
    },
    [sources],
  )

  // ----- avatar side of the live pipeline: created on enter, torn down on leave -----
  useEffect(() => {
    if (!rt) return
    let alive = true
    let made: LiveRuntime | null = null
    createLiveRuntime(rt, notify)
      .then((l) => {
        if (!alive) return l.dispose()
        made = l
        setLive(l)
      })
      .catch((e: unknown) => alive && notify('Live runtime unavailable. ' + errorMessage(e)))
    return () => {
      alive = false
      made?.dispose()
      setLive(null)
    }
  }, [rt, notify])

  // Another session may already be active (other tab, previous page load).
  const checkActive = useCallback(async () => {
    const active = await findActiveSession()
    if (active && active._id !== sessionRef.current?.id) setProblem({ kind: 'conflict', message: 'Another session is already active on the backend.', active })
  }, [])
  useEffect(() => {
    if (catalog.status === 'ready') void checkActive()
  }, [catalog.status, checkActive])

  // ----- session lifecycle -----
  const finish = useCallback(
    (ls: BackendLiveSession, s: LiveSnapshot) => {
      if (finished.current.has(ls)) return
      finished.current.add(ls)
      sources.auto.stop()
      sources.manual.stop()
      setAutoRunning(false)
      if (sessionRef.current === ls) sessionRef.current = null
      ls.dispose()
      setSession((cur) => (cur === ls ? null : cur))
      setSnap(null)
      setLast(s)
      if (s.session.status === 'failed' && !endingRef.current)
        setProblem({ kind: 'failed', message: 'The backend ended this session as failed (for example a playback acknowledgement timeout or a backend restart).' })
      endingRef.current = false
    },
    [sources],
  )

  useEffect(() => {
    if (!session) return
    return session.subscribe((s) => {
      setSnap(s)
      if (s.session.status !== 'active') finish(session, s)
    })
  }, [session, finish])

  // Ticking clock and avatar status while on air.
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setTick((n) => n + 1)
      if (inspector && live) setAvatar(live.avatar())
    }, 500)
    return () => clearInterval(t)
  }, [running, inspector, live])

  // Leaving the page ends a running session; ask first.
  useEffect(() => {
    setLeaveGuard(() => (sessionRef.current?.active ? 'End the running simulation and leave this page?' : null))
    return () => setLeaveGuard(null)
  }, [])

  const send = (ls: BackendLiveSession) => (input: LiveEventInput, origin: LiveEventOrigin) => void ls.send(input, origin)

  const start = async () => {
    if (!live || !rt || !sel || starting || sessionRef.current) return
    const preview = lookFor(sel, light, false)
    if (!preview || !sel.outfit || !sel.scene || !sel.camera) return
    live.player.prime() // user gesture: later response audio may start from timers
    setProblem(null)
    setLast(null)
    try {
      // 1. The selected assets must load before a session exists.
      setStarting('Loading assets…')
      if (!(await rt.stage(preview, { requireRoom: !!preview.room }))) throw Error('Staging was interrupted. Try again.')
      // 2. Create the backend session (registry mode: the backend validates and snapshots).
      setStarting('Starting session…')
      const s = await api.createSession({
        characterId: sel.character._id,
        voiceId: sel.voice?.id,
        mode: 'test',
        engine: config.engine,
        configuration: { assetMode: 'registry', outfitId: sel.outfit.id, sceneId: sel.scene.id, cameraPreset: sel.camera.id, aspectRatio: config.aspect, pose: sel.pose },
      })
      // 3. Stage exactly the snapshot (same versions; already in memory).
      const v = s.characterSnapshot.visual
      const onAir = v ? lookForSnapshot(v, s.characterSnapshot.name, s.configuration.pose, s.configuration.cameraPreset, light) : null
      try {
        if (!onAir) throw Error('The backend returned no usable visual snapshot')
        setStarting('Preparing the stage…')
        await rt.stage(onAir, { requireRoom: !!onAir.room })
      } catch (e) {
        await api.endSession(s._id).catch(() => {})
        throw e
      }
      // 4. Follow the session and open the mock event sources.
      const ls = new BackendLiveSession(s, { playback: (ports) => live.playback(ports), error: notify, giftValue: (n) => giftByName(n).value })
      sessionRef.current = ls
      setSession(ls)
      ls.connect()
      sources.manual.start(send(ls))
    } catch (e) {
      if (e instanceof ApiError && e.conflict) setProblem({ kind: 'conflict', message: e.message, active: await findActiveSession() })
      else if (e instanceof ApiError && e.unavailable) setProblem({ kind: 'unavailable', message: e.message })
      else if (e instanceof ApiError && e.disconnected) {
        setProblem({ kind: 'error', message: e.message })
        void catalogStore.refresh()
      } else setProblem({ kind: 'error', message: errorMessage(e) })
    } finally {
      setStarting('')
    }
  }

  const end = async () => {
    const ls = sessionRef.current
    if (!ls) return
    endingRef.current = true
    sources.auto.stop()
    sources.manual.stop()
    setAutoRunning(false)
    try {
      await ls.end()
    } catch {
      /* reported by the session; local playback already stopped */
    }
    finish(ls, ls.snapshot())
  }

  const endOther = async (id: string) => {
    try {
      await api.endSession(id)
      setProblem(null)
      notify('The other session was ended')
    } catch (e) {
      notify('Could not end that session. ' + errorMessage(e))
    }
  }

  const setAuto = (on: boolean) => {
    const ls = sessionRef.current
    if (on && ls) sources.auto.start(send(ls))
    else sources.auto.stop()
    setAutoRunning(on && !!ls)
  }
  const change = (patch: Partial<SessionConfig>) => studio.setSession(patch)

  // ----- view -----
  const p = snap?.playback
  const current = snap?.state?.currentResponse ?? null
  const stats = snap?.state?.statistics
  const waiting = stats ? (stats.events.pending ?? 0) + (stats.events.deferred ?? 0) + (stats.events.processing ?? 0) : 0
  const cameras = running && visual ? sceneCameras(visual.scene) : (sel?.cameras ?? [])
  const cameraId = cameras.find((c) => c.id === config.camera)?.id ?? (running ? cameras[0]?.id : sel?.camera?.id) ?? ''
  const aspect = running && snap ? aspectOf(snap.session.configuration.aspectRatio) : config.aspect
  const engine = running && snap ? snap.session.engine : config.engine
  const canStart = !!live && !!sel && !sel.problems.length && catalog.status === 'ready' && !starting
  const startedAt = snap ? Date.parse(snap.session.startedAt) : 0

  return (
    <div className={'liveGrid' + (inspector && running ? ' withInspector' : '')}>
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
            <span className={'engineTag ' + engine} title={engine === 'ai' ? 'Real Jev, Gemini and TTS calls (paid)' : 'No-cost mock decisions and text replies'}>
              {engine === 'ai' ? 'Real AI' : 'Mock AI'}
            </span>
            <div>
              <h1>Live Simulation</h1>
              <p>
                {running && snap ? `${snap.session.characterSnapshot.name} · ${visual?.outfitId ?? ''} · ${visual?.scene.name ?? ''} · ${snap.session.characterSnapshot.voice.name}` : describeSelection(sel, config.aspect)}
              </p>
            </div>
          </div>
          <div className="programStats">
            {running && snap ? (
              <>
                {snap.connection !== 'live' ? (
                  <span className={'connTag ' + snap.connection} title="Backend snapshot stream">
                    <Icon name="wifiOff" />
                    {snap.connection === 'reconnecting' ? 'Reconnecting…' : snap.connection === 'connecting' ? 'Connecting…' : 'Disconnected'}
                  </span>
                ) : null}
                <span title="Session duration">
                  <Icon name="clock" />
                  {clockText(Date.now() - startedAt)}
                </span>
                <span title="Viewers in this simulation">
                  <Icon name="eye" />
                  {snap.tallies.viewers}
                </span>
                <span title="Likes sent">
                  <Icon name="heart" />
                  {snap.tallies.likes}
                </span>
                <span title="Gift coins sent">
                  <Icon name="gift" />
                  {snap.tallies.coins}
                </span>
              </>
            ) : null}
            <button className={'ghostBtn' + (inspector ? ' active' : '')} aria-pressed={inspector} disabled={!running} onClick={() => setInspector(!inspector)}>
              <Icon name="activity" />
              Inspector
            </button>
            {running ? (
              <button className="stopBtn" title="End simulation" onClick={() => void end()}>
                <Icon name="stop" />
                End
              </button>
            ) : null}
          </div>
        </header>

        <div className="programBody">
          <div className="stageWell program">
            <ProgramFrame aspect={aspect}>
              <RuntimeSlot />
              {captions && p?.subtitle ? (
                <div className="caption" lang="th">
                  {p.subtitle}
                </div>
              ) : null}
              <LoadingVeil
                busy={!live || !look || !!starting}
                title={starting || (!look ? (catalog.status === 'error' ? 'Backend unavailable' : (sel?.problems[0] ?? 'Loading the catalog…')) : rt && !live ? 'Preparing behaviors…' : undefined)}
              />
            </ProgramFrame>
          </div>
          {inspector && running && snap ? <Inspector snap={snap} avatar={avatar} onClose={() => setInspector(false)} /> : null}
        </div>

        <footer className="programFoot">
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
                {running ? ' · waiting for the audience' : ' · preview'}
              </span>
            )}
            {waiting ? <span className="queued">{waiting} waiting</span> : null}
          </div>
          <div className="programTools">
            <label className="miniToggle">
              <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
              Captions
            </label>
            <Segmented label="Camera" small value={cameraId} onChange={(camera: string) => change({ camera })} options={cameras.map((c) => ({ id: c.id, label: c.label }))} />
          </div>
        </footer>
      </section>

      <aside className="operatorPanel">
        {running && snap ? (
          <>
            <EventFeed events={snap.events} start={startedAt} origins={snap.origins} />
            <InjectPanel manual={sources.manual} auto={sources.auto} autoRunning={autoRunning} onAuto={setAuto} />
          </>
        ) : (
          <div className="setupPanel">
            <div className="setupIntro">
              <h2>Session setup</h2>
              <p>The preview shows exactly what goes on air. Events come from mock viewers and are answered by the backend; nothing is broadcast.</p>
            </div>
            <BackendNotice state={catalog} compact />
            {problem ? <ProblemNotice problem={problem} onEndOther={(id) => void endOther(id)} onDismiss={() => setProblem(null)} /> : null}
            {sel ? (
              <SessionSetup config={config} sel={sel} characters={catalog.characters} scenes={catalog.scenes} health={catalog.health} onChange={change} cpu={cpu} disabled={!!starting} />
            ) : catalog.status === 'ready' ? (
              <p className="note pad">No active characters in the backend catalog.</p>
            ) : null}
            {last ? (
              <p className="lastSession">
                Last session · {clockText((last.session.endedAt ? Date.parse(last.session.endedAt) : Date.now()) - Date.parse(last.session.startedAt))} · {last.tallies.sent} events sent · {last.state?.statistics.responses.completed ?? 0} responses completed · {last.session.status}
              </p>
            ) : null}
            <div className="setupFoot">
              {sel?.problems.length ? <p className="note warn">{sel.problems[0]}</p> : null}
              <button className="primaryBtn big" disabled={!canStart} onClick={() => void start()}>
                <Icon name="play" />
                {starting || (config.engine === 'ai' ? 'Start with real AI' : 'Start simulation')}
              </button>
              <button className="linkBtn" onClick={() => navigate('scenes')}>
                More scene and lighting options
              </button>
            </div>
          </div>
        )}
      </aside>
      {toast}
    </div>
  )
}

function ProblemNotice({ problem, onEndOther, onDismiss }: { problem: Problem; onEndOther(id: string): void; onDismiss(): void }) {
  const title = { conflict: 'Session conflict', unavailable: 'Provider unavailable', error: 'Could not start', failed: 'Session failed' }[problem.kind]
  return (
    <div className={'notice ' + (problem.kind === 'conflict' ? 'warn' : 'error') + ' compact'} role="alert">
      <Icon name="alert" />
      <div>
        <b>{title}</b>
        <p>{problem.message}</p>
        {problem.kind === 'conflict' && problem.active ? (
          <p>
            Active: {problem.active.characterSnapshot.name} · {problem.active.engine === 'ai' ? 'Real AI' : 'Mock AI'} · started {new Date(problem.active.startedAt).toLocaleTimeString()}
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
