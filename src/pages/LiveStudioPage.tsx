// Live Studio: run a real TikTok LIVE session. The operator starts the actual LIVE in TikTok;
// the backend's read-only connector brings the real audience events into the same session
// pipeline Live Simulation uses (queue, decisions, responses, acknowledgements).
//
// Playback: the broadcast output (#/output, OBS Browser Source) owns playback of live sessions:
// it plays the speech, drives lip sync and acknowledges. This page is a muted monitor of the
// same session: its preview mirrors what is on air (behavior, subtitles, lip sync from a silent
// copy of the audio) and never acknowledges. Because it owns nothing, leaving or reloading this
// page never interrupts the broadcast, and it rejoins a running live session on return.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, errorMessage } from '../api/client.ts'
import type { ConnectorStatus, Session } from '../api/types.ts'
import { BackendLiveSession, type LiveSnapshot } from '../live/BackendLiveSession.ts'
import type { LiveEventOrigin } from '../live/events.ts'
import { canDisconnect, canReconnect, CONNECTOR_STATE, connectorErrorText } from '../live/connector.ts'
import { createLiveRuntime, type AvatarStatus, type LiveRuntime } from '../live/createLiveRuntime.ts'
import { checkTikTokUsername, OUTPUT_STALL_MS, outputUrl } from '../live/output.ts'
import { Icon } from '../playground/Icon.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { catalog as catalogStore } from '../studio/catalog.ts'
import { sceneCameras } from '../studio/scenes.ts'
import { describeSelection, lookFor, lookForSnapshot, type OutputAspect, type SessionConfig } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { useSelection } from '../studio/useSelection.ts'
import { BackendNotice } from '../ui/BackendNotice.tsx'
import { clockText, ProgramFrame, Section, useToast } from '../ui/controls.tsx'
import { EventFeed } from './live/EventFeed.tsx'
import { Inspector } from './live/Inspector.tsx'
import { ProblemNotice, type Problem } from './live/ProblemNotice.tsx'
import { ResponseStatus } from './live/ResponseStatus.tsx'
import { SessionSetup } from './live/SessionSetup.tsx'

const aspectOf = (a: string): OutputAspect => (a === '9:16' ? '9:16' : '16:9')
const NO_ORIGINS: ReadonlyMap<string, LiveEventOrigin> = new Map()

async function activeSession(): Promise<Session | null> {
  const list = await api.sessions({ limit: 10 }).catch(() => [])
  return list.find((s) => s.status === 'active') ?? null
}

export function LiveStudioPage() {
  const rt = useRuntime()
  const { light, tiktokUsername } = useStudio()
  const { catalog, config, sel, cpu } = useSelection()
  const [live, setLive] = useState<LiveRuntime | null>(null)
  const [session, setSession] = useState<BackendLiveSession | null>(null)
  const [snap, setSnap] = useState<LiveSnapshot | null>(null)
  const [last, setLast] = useState<LiveSnapshot | null>(null)
  const [starting, setStarting] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [rejoined, setRejoined] = useState(false)
  const [inspector, setInspector] = useState(false)
  const [avatar, setAvatar] = useState<AvatarStatus | null>(null)
  const [, setTick] = useState(0)
  const [toast, notify] = useToast()
  const sessionRef = useRef<BackendLiveSession | null>(null)
  const startingRef = useRef(false)
  const endingRef = useRef(false)
  const finished = useRef(new WeakSet<BackendLiveSession>())

  const running = !!session && snap?.session.status === 'active'
  const visual = running ? (snap!.session.characterSnapshot.visual ?? null) : null
  const health = catalog.health
  const liveEnabled = !!health?.liveEnabled
  const user = checkTikTokUsername(tiktokUsername)

  // ----- staging: preview from the selection; on air from the immutable session snapshot -----
  useEffect(() => rt?.reset(), [rt])
  const onAirCamera = running && snap ? snap.session.configuration.cameraPreset : config.camera
  const look = useMemo(() => {
    if (running && visual && snap) return lookForSnapshot(visual, snap.session.characterSnapshot.name, snap.session.configuration.pose, onAirCamera, light)
    return sel ? lookFor(sel, light, false) : null
  }, [running, visual, snap?.session.characterSnapshot.name, snap?.session.configuration.pose, onAirCamera, light, sel])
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

  // Leaving the page detaches the monitor; the live session and the output keep running.
  useEffect(
    () => () => {
      const ls = sessionRef.current
      sessionRef.current = null
      ls?.dispose()
    },
    [],
  )

  // ----- the monitor's avatar side: muted, mirrors what the output plays -----
  useEffect(() => {
    if (!rt) return
    let alive = true
    let made: LiveRuntime | null = null
    createLiveRuntime(rt, notify, { muted: true })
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

  // ----- session lifecycle -----
  const finish = useCallback((ls: BackendLiveSession, s: LiveSnapshot) => {
    if (finished.current.has(ls)) return
    finished.current.add(ls)
    if (sessionRef.current === ls) sessionRef.current = null
    ls.dispose()
    setSession((cur) => (cur === ls ? null : cur))
    setSnap(null)
    setLast(s)
    setRejoined(false)
    if (!endingRef.current) {
      if (s.session.status === 'failed') setProblem({ kind: 'failed', message: 'The backend ended this session as failed (for example no playback acknowledgement from the broadcast output, or a backend restart).' })
      else notify('The live session ended on the backend (the TikTok LIVE ended, or it was ended elsewhere).')
    }
    endingRef.current = false
  }, [notify])

  useEffect(() => {
    if (!session) return
    return session.subscribe((s) => {
      setSnap(s)
      if (s.session.status !== 'active') finish(session, s)
    })
  }, [session, finish])

  /** Follow a live session as a monitor (after starting it, or to rejoin one already running). */
  const monitor = useCallback(
    (s: Session) => {
      if (!live) return null
      const ls = new BackendLiveSession(s, { playback: (ports) => live.playback(ports, { role: 'follower' }), error: notify, giftValue: () => 0 })
      sessionRef.current = ls
      setSession(ls)
      ls.connect()
      return ls
    },
    [live, notify],
  )

  // Rejoin a live session that is already running (reload, or back from another page). A test
  // session belongs to Live Simulation: show it as a conflict.
  const checkActive = useCallback(async () => {
    if (sessionRef.current || startingRef.current || !rt || !live) return
    const active = await activeSession()
    if (!active || sessionRef.current || startingRef.current) return
    if (active.mode !== 'live') {
      setProblem({ kind: 'conflict', message: 'A Live Simulation session is active on the backend.', active })
      return
    }
    const v = active.characterSnapshot.visual
    const onAir = v ? lookForSnapshot(v, active.characterSnapshot.name, active.configuration.pose, active.configuration.cameraPreset, light) : null
    setStarting('Rejoining the live session…')
    try {
      if (onAir) await rt.stage(onAir, { requireRoom: !!onAir.room })
    } catch (e) {
      notify('Could not stage the live session. ' + errorMessage(e))
    } finally {
      setStarting('')
    }
    if (!sessionRef.current && monitor(active)) setRejoined(true)
  }, [rt, live, light, monitor, notify])
  useEffect(() => {
    if (catalog.status === 'ready') void checkActive()
  }, [catalog.status, checkActive])

  // Ticking clock and avatar status while on air.
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setTick((n) => n + 1)
      if (inspector && live) setAvatar(live.avatar())
    }, 500)
    return () => clearInterval(t)
  }, [running, inspector, live])

  const start = async () => {
    if (!live || !rt || !sel || starting || sessionRef.current || user.problem) return
    const preview = lookFor(sel, light, false)
    if (!preview || !sel.outfit || !sel.scene || !sel.camera) return
    live.player.prime() // user gesture: the monitor's muted copy drives lip sync
    setProblem(null)
    setLast(null)
    startingRef.current = true
    try {
      setStarting('Loading assets…')
      if (!(await rt.stage(preview, { requireRoom: !!preview.room }))) throw Error('Staging was interrupted. Try again.')
      setStarting('Starting the live session…')
      const s = await api.createSession({
        characterId: sel.character._id,
        voiceId: sel.voice?.id,
        mode: 'live',
        engine: config.engine,
        tiktokUsername: user.username,
        configuration: { assetMode: 'registry', outfitId: sel.outfit.id, sceneId: sel.scene.id, cameraPreset: sel.camera.id, aspectRatio: config.aspect, pose: sel.pose },
      })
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
      monitor(s)
    } catch (e) {
      if (e instanceof ApiError && e.conflict) setProblem({ kind: 'conflict', message: e.message, active: await activeSession() })
      else if (e instanceof ApiError && e.unavailable) setProblem({ kind: 'unavailable', message: e.message })
      else if (e instanceof ApiError && e.disconnected) {
        setProblem({ kind: 'error', message: e.message })
        void catalogStore.refresh()
      } else setProblem({ kind: 'error', message: errorMessage(e) })
    } finally {
      startingRef.current = false
      setStarting('')
    }
  }

  const end = async () => {
    const ls = sessionRef.current
    if (!ls || !globalThis.confirm('End the live session? TikTok events stop and the character stops responding. The TikTok LIVE itself keeps running.')) return
    endingRef.current = true
    try {
      await ls.end()
    } catch {
      /* reported by the session */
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

  const change = (patch: Partial<SessionConfig>) => studio.setSession(patch)

  // ----- view -----
  const p = snap?.playback
  const current = snap?.state?.currentResponse ?? null
  const stats = snap?.state?.statistics
  const connector = snap?.state?.connector ?? null
  const waiting = stats ? (stats.events.pending ?? 0) + (stats.events.deferred ?? 0) + (stats.events.processing ?? 0) : 0
  const camera = running && visual ? sceneCameras(visual.scene).find((c) => c.id === onAirCamera) : null
  const aspect = running && snap ? aspectOf(snap.session.configuration.aspectRatio) : config.aspect
  const engine = running && snap ? snap.session.engine : config.engine
  const canStart = !!live && !!sel && !sel.problems.length && catalog.status === 'ready' && liveEnabled && !user.problem && !starting
  const startedAt = snap ? Date.parse(snap.session.startedAt) : 0
  const stalled = !!current && current.status === 'ready' && !!current.readyAt && Date.now() - Date.parse(current.readyAt) > OUTPUT_STALL_MS
  const url = outputUrl({ light, captions: true, aspect: running && snap ? aspectOf(snap.session.configuration.aspectRatio) : config.aspect })

  return (
    <div className={'liveGrid' + (inspector && running ? ' withInspector' : '')}>
      <section className="programColumn">
        <header className="programHead">
          <div className="programTitle">
            {running ? (
              <span className="onAir">
                <i />
                Live
              </span>
            ) : (
              <span className="offAir">Setup</span>
            )}
            <span className={'engineTag ' + engine} title={engine === 'ai' ? 'Real Jev, Gemini and TTS calls (paid)' : 'No-cost mock decisions and text replies'}>
              {engine === 'ai' ? 'Real AI' : 'Mock AI'}
            </span>
            <div>
              <h1>Live Studio</h1>
              <p>
                {running && snap
                  ? `@${snap.session.tiktokUsername ?? ''} · ${snap.session.characterSnapshot.name} · ${visual?.outfitId ?? ''} · ${visual?.scene.name ?? ''} · ${snap.session.characterSnapshot.voice.name}`
                  : describeSelection(sel, config.aspect)}
              </p>
            </div>
          </div>
          <div className="programStats">
            {running && snap ? (
              <>
                {connector ? <ConnectorTag c={connector} /> : null}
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
                <span title="Different viewers seen in recorded events">
                  <Icon name="eye" />
                  {snap.audience.viewers}
                </span>
                <span title="Likes in recorded events">
                  <Icon name="heart" />
                  {snap.audience.likes}
                </span>
                <span title="Gifts in recorded events">
                  <Icon name="gift" />
                  {snap.audience.gifts}
                </span>
              </>
            ) : null}
            <button className={'ghostBtn' + (inspector ? ' active' : '')} aria-pressed={inspector} disabled={!running} onClick={() => setInspector(!inspector)}>
              <Icon name="activity" />
              Inspector
            </button>
            {running ? (
              <button className="stopBtn" title="End the live session" onClick={() => void end()}>
                <Icon name="stop" />
                End
              </button>
            ) : null}
          </div>
        </header>

        <div className="programBody">
          <div className="stageWell program" onPointerDown={() => live?.player.prime()}>
            <ProgramFrame aspect={aspect}>
              <RuntimeSlot />
              {p?.subtitle ? (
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
          <ResponseStatus p={p} current={current} idle={running ? ' · waiting for the audience' : ' · preview'} waiting={waiting} />
          <div className="programTools">
            {running ? (
              <span className="monitorNote" title="The broadcast output plays the speech; this preview is a muted monitor">
                <Icon name="monitor" />
                Muted monitor{camera ? ' · ' + camera.label : ''}
              </span>
            ) : null}
          </div>
        </footer>
      </section>

      <aside className="operatorPanel">
        {running && snap ? (
          <>
            {rejoined ? (
              <div className="notice compact rejoined" role="status">
                <Icon name="broadcast" />
                <div>
                  <b>Rejoined the running live session</b>
                  <p>Started {new Date(snap.session.startedAt).toLocaleTimeString()}. The broadcast output kept playing while this page was away.</p>
                </div>
                <div className="noticeActions">
                  <button className="iconBtn small" title="Dismiss" onClick={() => setRejoined(false)}>
                    <Icon name="close" />
                  </button>
                </div>
              </div>
            ) : null}
            {connector ? <ConnectorPanel session={snap.session} c={connector} notify={notify} /> : null}
            <OutputPanel url={url} stalled={stalled} performing={(stats?.responses.completed ?? 0) + (stats?.responses.playing ?? 0) + (stats?.responses.failed ?? 0) > 0} />
            <EventFeed events={snap.events} start={startedAt} origins={NO_ORIGINS} empty="Real TikTok events appear here once the connector is connected and viewers interact." />
          </>
        ) : (
          <div className="setupPanel">
            <div className="setupIntro">
              <h2>Live setup</h2>
              <p>Start the LIVE in TikTok first. The backend listens to its comments, likes, gifts, joins and follows; it never posts or streams video. The broadcast output carries the picture and speech to your streaming software.</p>
            </div>
            <BackendNotice state={catalog} compact />
            {catalog.status === 'ready' && !liveEnabled ? (
              <div className="notice warn compact" role="alert">
                <Icon name="lock" />
                <div>
                  <b>TikTok LIVE is disabled on the backend</b>
                  <p>Set TIKTOK_LIVE_ENABLED=true in the backend environment and restart it. Live Simulation remains available.</p>
                </div>
              </div>
            ) : null}
            {problem ? <ProblemNotice problem={problem} onEndOther={(id) => void endOther(id)} onDismiss={() => setProblem(null)} /> : null}
            {sel ? (
              <SessionSetup
                config={config}
                sel={sel}
                characters={catalog.characters}
                scenes={catalog.scenes}
                health={health}
                onChange={change}
                cpu={cpu}
                disabled={!!starting}
                audience="tiktok"
                header={<AccountSection value={tiktokUsername} problem={tiktokUsername ? user.problem : ''} disabled={!!starting} />}
              >
                <OutputPanel url={url} setup />
              </SessionSetup>
            ) : catalog.status === 'ready' ? (
              <p className="note pad">No active characters in the backend catalog.</p>
            ) : null}
            {last ? (
              <p className="lastSession">
                Last live · {clockText((last.session.endedAt ? Date.parse(last.session.endedAt) : Date.now()) - Date.parse(last.session.startedAt))} · {last.audience.events} events · {last.state?.statistics.responses.completed ?? 0} responses completed · {last.session.status}
              </p>
            ) : null}
            <div className="setupFoot">
              {sel?.problems.length ? <p className="note warn">{sel.problems[0]}</p> : !tiktokUsername ? <p className="note">Enter the TikTok username to go live.</p> : null}
              <button className="primaryBtn big" disabled={!canStart} onClick={() => void start()}>
                <Icon name="broadcast" />
                {starting || (config.engine === 'ai' ? 'Go live with real AI' : 'Go live · Mock AI')}
              </button>
            </div>
          </div>
        )}
      </aside>
      {toast}
    </div>
  )
}

function AccountSection({ value, problem, disabled }: { value: string; problem: string; disabled: boolean }) {
  return (
    <Section title="TikTok account">
      <label className="field">
        <span>Username of the account that is live</span>
        <input
          value={value}
          placeholder="@username"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          maxLength={40}
          disabled={disabled}
          aria-invalid={!!problem}
          onChange={(e) => studio.update({ tiktokUsername: e.target.value })}
        />
      </label>
      {problem ? <p className="note warn">{problem}</p> : <p className="note">Read-only: no login, no posting. A new LIVE room needs a new session.</p>}
    </Section>
  )
}

function ConnectorTag({ c }: { c: ConnectorStatus }) {
  const s = CONNECTOR_STATE[c.state] ?? { label: c.state, tone: 'off' as const }
  return (
    <span className={'connectorTag t-' + s.tone} title={'TikTok connector · @' + c.username}>
      <i />
      TikTok {s.label.toLowerCase()}
    </span>
  )
}

function ConnectorPanel({ session, c, notify }: { session: Session; c: ConnectorStatus; notify(m: string): void }) {
  const [busy, setBusy] = useState(false)
  const s = CONNECTOR_STATE[c.state] ?? { label: c.state, tone: 'off' as const }
  const retryIn = c.nextRetryAt ? Math.max(0, Math.ceil((Date.parse(c.nextRetryAt) - Date.now()) / 1000)) : null
  const act = async (kind: 'disconnect' | 'reconnect') => {
    setBusy(true)
    try {
      await (kind === 'disconnect' ? api.disconnectConnector(session._id) : api.reconnectConnector(session._id))
    } catch (e) {
      notify(`Could not ${kind}. ` + errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  let detail: ReactNode
  if (c.state === 'connected') detail = `Room ${c.roomId ?? '—'}${c.lastEventAt ? ' · last event ' + new Date(c.lastEventAt).toLocaleTimeString() : ' · no events yet'}`
  else if (c.state === 'connecting') detail = 'Session created; connecting to the LIVE room…'
  else if (c.state === 'reconnecting') detail = `Attempt ${c.retryAttempt}${retryIn !== null ? ` · next try in ${retryIn} s` : ''}`
  else if (c.state === 'disconnected') detail = 'Intake stopped. Responses already queued may still play. The session keeps the live slot until you end it.'
  else if (c.state === 'failed') detail = 'Intake stopped. Fix the cause, then reconnect, or end the session.'
  else detail = 'The connector is stopped.'
  return (
    <section className={'connectorPanel t-' + s.tone}>
      <div className="connectorHead">
        <span className="connectorState">
          <i />
          <b>{s.label}</b>
          <small>@{c.username}</small>
        </span>
        <div className="connectorActions">
          {canDisconnect(c) ? (
            <button className="ghostBtn small" disabled={busy} onClick={() => void act('disconnect')} title="Stop receiving TikTok events without ending the session">
              Disconnect
            </button>
          ) : null}
          {canReconnect(c) ? (
            <button className="primaryBtn small" disabled={busy} onClick={() => void act('reconnect')} title="Reconnect to the same LIVE room">
              Reconnect
            </button>
          ) : null}
        </div>
      </div>
      <p className="connectorDetail">{detail}</p>
      {c.error ? <p className="connectorError">{connectorErrorText(c.error)}</p> : null}
      <div className="connectorCounts" title="Connector runtime counters (not unique viewers)">
        <span>
          <b>{c.counters.received}</b> received
        </span>
        <span>
          <b>{c.counters.persisted}</b> stored
        </span>
        <span>
          <b>{c.counters.duplicates}</b> duplicate
        </span>
        <span>
          <b>{c.counters.dropped + c.counters.invalid + c.counters.ingestErrors}</b> dropped
        </span>
      </div>
    </section>
  )
}

function OutputPanel({ url, setup, stalled, performing }: { url: string; setup?: boolean; stalled?: boolean; performing?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      globalThis.prompt('Copy the broadcast output URL', url)
    }
  }
  const open = () => globalThis.open(url, 'rosequartz-output', 'popup,width=450,height=800')
  const body = (
    <>
      <div className="outputUrl">
        <code title={url}>{url}</code>
        <button className="ghostBtn small" onClick={() => void copy()}>
          {copied ? <Icon name="check" /> : null}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="outputActions">
        <button className="ghostBtn small" onClick={open}>
          <Icon name="monitor" />
          Open output window
        </button>
      </div>
      {stalled ? (
        <p className="note warn">
          <Icon name="alert" /> A response is waiting for the broadcast output. Click Open output window (and sign in there if asked); without it the backend ends the session after two minutes.
        </p>
      ) : setup ? (
        <p className="note">Open the output window, then capture that window and its audio in TikTok LIVE Studio. It opens already signed in; pasted into another browser or a browser source, it asks you to sign in first. The output plays the speech; this page stays muted. Use one output per session.</p>
      ) : performing ? (
        <p className="note">The output is playing responses.</p>
      ) : (
        <p className="note">The output plays the speech and acknowledges each response; keep it open while live.</p>
      )}
    </>
  )
  if (setup) return <Section title="Broadcast output">{body}</Section>
  return (
    <section className="outputPanel">
      <div className="feedHead">
        <h3>Broadcast output</h3>
      </div>
      <div className="outputPanelBody">{body}</div>
    </section>
  )
}
