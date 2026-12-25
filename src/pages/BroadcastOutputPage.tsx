// Broadcast output (#/output?session=…&token=…): the clean program for TikTok LIVE Studio (Link
// source) or OBS (Browser Source). Scene, avatar, camera and speech: no operator
// controls and no sign-in. It authenticates with the session's broadcast token (src/api/
// broadcast.ts), never with the operator login, and follows exactly that session.
//
// Playback ownership is decided by the backend: every output claims a renewable lease for the
// session. The holder plays the audio, drives lip sync and acknowledges; every other output
// (another app, browser or window) mirrors silently and takes over only after the owner's lease
// runs out. A new owner acknowledges a response that was already playing as failed instead of
// replaying it, so reloads, reconnects and takeovers never repeat speech. Live Studio only
// monitors (muted, no acknowledgements).
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ApiError, errorMessage } from '../api/client.ts'
import { BroadcastDenied, broadcastClient, forgetBroadcastCredential, takeBroadcastCredential, type BroadcastClient } from '../api/broadcast.ts'
import type { BroadcastDenialReason, BroadcastSession, BroadcastState } from '../api/types.ts'
import { setAssetSource } from '../assets/registry.ts'
import { BackendLiveSession, type LiveSnapshot, type LiveTransport } from '../live/BackendLiveSession.ts'
import { createLiveRuntime, type LiveRuntime } from '../live/createLiveRuntime.ts'
import { LEASE_RENEW_MS, parseOutputParams } from '../live/output.ts'
import type { PlaybackRole } from '../live/responsePlayback.ts'
import { useRuntime } from '../runtime/RuntimeContext.tsx'
import { lookForSnapshot, type OutputAspect } from '../studio/session.ts'
import { ProgramFrame } from '../ui/controls.tsx'
import { ShowComposition } from '../shows/ShowComposition.tsx'

type Phase = 'connecting' | 'loading' | 'on' | 'ended'

const RETRY_MS = 2500

const DENIED_TEXT: Record<BroadcastDenialReason, string> = {
  session_ended: 'The live session has ended.',
  revoked: 'This broadcast URL was replaced or revoked. Paste the current Broadcast URL from Live Studio.',
  expired: 'This broadcast URL has expired. Generate a new one in Live Studio.',
  invalid: 'This broadcast URL is not valid. Copy the Broadcast URL from Live Studio.',
  wrong_session: 'This broadcast URL is not valid. Copy the Broadcast URL from Live Studio.',
}

const aspectOf = (a: string, d: OutputAspect): OutputAspect => (a === '9:16' ? '9:16' : a === '16:9' ? '16:9' : d)

/**
 * This output's playback role, from the backend lease. Owners renew it; mirrors retry, and take
 * over once the owner's lease has run out. The lease is released when the page goes away.
 */
function usePlaybackLease(client: BroadcastClient | null): { role: PlaybackRole | null; lease: RefObject<string | null> } {
  const [role, setRole] = useState<PlaybackRole | null>(null)
  const lease = useRef<string | null>(null)
  // Claims and releases of this page run one after another, so a release can never overtake
  // the next claim (React re-runs effects; reloads release before the new page claims).
  const chain = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    if (!client) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const queue = (step: () => Promise<void>) => {
      chain.current = chain.current.then(step, step)
    }
    const release = () =>
      queue(async () => {
        const id = lease.current
        lease.current = null
        if (id) await client.release(id).catch(() => {})
      })
    const tick = () =>
      queue(async () => {
        if (!alive) return
        try {
          const claim = await client.claim(lease.current)
          lease.current = claim.role === 'owner' ? claim.leaseId : null
          if (alive) setRole(claim.role === 'owner' ? 'owner' : 'follower')
        } catch (e) {
          if (e instanceof BroadcastDenied) return // the page shows why and stops
          // Network trouble: keep the current role; the backend decides on the next claim.
        }
        if (alive) timer = setTimeout(tick, LEASE_RENEW_MS)
      })
    tick()
    globalThis.addEventListener('pagehide', release)
    return () => {
      alive = false
      clearTimeout(timer)
      globalThis.removeEventListener('pagehide', release)
      release()
      setRole(null)
    }
  }, [client])
  return { role, lease }
}

export function BroadcastOutputPage() {
  // Read once: the token is removed from the address bar and kept for reloads only.
  const cred = useMemo(() => takeBroadcastCredential(), [])
  const [denied, setDenied] = useState<BroadcastDenialReason | null>(cred ? null : 'invalid')
  const client = useMemo(() => (cred ? broadcastClient(cred, (reason) => setDenied((cur) => cur ?? reason)) : null), [cred])

  useEffect(() => {
    document.documentElement.classList.add('outputMode')
    return () => document.documentElement.classList.remove('outputMode')
  }, [])
  useEffect(() => {
    if (denied) forgetBroadcastCredential()
  }, [denied])

  return <BroadcastProgram client={denied ? null : client} denied={denied} />
}

function BroadcastProgram({ client, denied }: { client: BroadcastClient | null; denied: BroadcastDenialReason | null }) {
  const rt = useRuntime()
  const params = useMemo(() => parseOutputParams(), [])
  const { role, lease } = usePlaybackLease(client)
  const [live, setLive] = useState<LiveRuntime | null>(null)
  const [snap, setSnap] = useState<LiveSnapshot<BroadcastState> | null>(null)
  const [phase, setPhase] = useState<Phase>('connecting')
  const [problem, setProblem] = useState('')
  const [audioBlocked, setAudioBlocked] = useState(false)

  // Assets come from this session's snapshot only, with the broadcast token.
  useEffect(() => {
    if (!client) return
    setAssetSource({ resolve: client.assetDownload, fetch: client.assetFetch })
    return () => setAssetSource(null)
  }, [client])

  // The avatar side of playback. Owner: audible. Mirror: muted (lip sync still follows).
  useEffect(() => {
    if (!rt || !role || !client) return
    let alive = true
    let made: LiveRuntime | null = null
    rt.reset()
    createLiveRuntime(rt, (m) => console.warn('[output]', m), { muted: role === 'follower' })
      .then((l) => {
        if (!alive) return l.dispose()
        made = l
        // Streaming apps allow audio without a gesture; a normal browser window may need a click.
        l.player.prime()
        setLive(l)
      })
      .catch((e: unknown) => alive && setProblem('Live runtime unavailable. ' + errorMessage(e)))
    return () => {
      alive = false
      made?.dispose()
      setLive(null)
    }
  }, [rt, role, client])

  // Follow the session: stage its snapshot, then perform (owner) or mirror its responses.
  useEffect(() => {
    if (!rt || !live || !role || !client) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let current: BackendLiveSession<BroadcastState> | null = null

    const transport: LiveTransport<BroadcastState> = {
      state: client.state,
      stream: client.stream,
      audio: client.audio,
      // Only the lease holder acknowledges; the backend rejects anyone else.
      ack: (_id, responseId, status, reason) =>
        lease.current ? client.ack(lease.current, responseId, status, reason) : Promise.reject(new ApiError('http', 409, 'This output does not own playback')),
    }

    const detach = (ls: BackendLiveSession<BroadcastState>, ended: boolean) => {
      if (current !== ls) return
      current = null
      ls.dispose()
      if (ended) {
        setSnap(null)
        setPhase('ended')
        return
      }
      setPhase('connecting')
      schedule()
    }

    const attach = async (s: BroadcastSession) => {
      if (s.status !== 'active') {
        setPhase('ended')
        return true
      }
      const v = s.characterSnapshot.visual
      const look = v ? lookForSnapshot(v, s.characterSnapshot.name, s.configuration.pose, s.configuration.cameraPreset, params.light) : null
      if (!look) {
        setProblem('The live session has no visual snapshot (registry assets).')
        return false
      }
      setPhase('loading')
      setProblem('')
      // Assets load before any response is performed; the backend waits for acknowledgements.
      if (!(await rt.stage(look, { requireRoom: !!look.room })) || !alive) return false
      const ls = new BackendLiveSession<BroadcastState>(
        s,
        { transport, playback: (ports) => live.playback(ports, { role, recoverOrphans: true }), error: (m) => console.warn('[output]', m), giftValue: () => 0 },
        { feed: false },
      )
      current = ls
      ls.subscribe((next) => {
        setSnap(next)
        if (next.session.status !== 'active') queueMicrotask(() => detach(ls, true))
        else if (next.connection === 'closed') queueMicrotask(() => detach(ls, false))
      })
      ls.connect()
      setPhase('on')
      return true
    }

    const connect = async () => {
      timer = undefined
      if (!alive || current) return
      try {
        if (await attach(await client.session())) return
      } catch (e) {
        if (e instanceof BroadcastDenied || !alive) return
        setProblem(e instanceof ApiError && e.disconnected ? 'Reconnecting to RoseQuartz…' : errorMessage(e))
      }
      schedule()
    }
    const schedule = () => {
      if (alive && !timer) timer = setTimeout(() => void connect(), RETRY_MS)
    }

    void connect()
    return () => {
      alive = false
      clearTimeout(timer)
      const ls = current
      current = null
      ls?.dispose()
      setSnap(null)
    }
  }, [rt, live, role, client, lease, params.light])

  // A normal browser window may block audio until it is clicked (streaming apps do not).
  useEffect(() => {
    if (!live || role !== 'owner') return
    const t = setInterval(() => setAudioBlocked(!live.player.unlocked), 1000)
    return () => clearInterval(t)
  }, [live, role])

  const name = snap?.session.characterSnapshot.name
  useEffect(() => {
    document.title = `${name ?? 'Standby'} · RoseQuartz output${role === 'follower' ? ' (mirror)' : ''}`
  }, [name, role])

  const aspect = snap ? aspectOf(snap.session.configuration.aspectRatio, params.aspect) : params.aspect
  const standby = denied
    ? DENIED_TEXT[denied]
    : phase === 'ended'
      ? DENIED_TEXT.session_ended
      : phase === 'loading'
        ? 'Loading the live scene…'
        : phase === 'connecting'
          ? problem || 'Connecting…'
          : null

  return (
    <div className="outputPage" onPointerDown={() => live?.player.prime()}>
      <ProgramFrame aspect={aspect} className="outputFrame">
        {!denied && (
          <ShowComposition
            show={snap?.session.show} aspect={aspect}
            playback={params.captions && phase === 'on' ? snap?.playback : undefined} player={live?.player}
          />
        )}
        {standby ? (
          <div className="outputStandby" role="status">
            <span>{standby}</span>
          </div>
        ) : null}
        {audioBlocked && phase === 'on' && !denied ? (
          <button className="outputUnlock" onClick={() => live?.player.prime()}>
            Click to enable speech
          </button>
        ) : null}
      </ProgramFrame>
    </div>
  )
}
