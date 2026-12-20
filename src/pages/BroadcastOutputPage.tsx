// Broadcast output (#/output): the clean program for OBS Browser Source. Scene, avatar, camera
// and subtitles only; no operator controls. It follows whichever live session is active on the
// backend and is that session's playback owner: it plays the response audio, drives lip sync
// from it and sends the acknowledgements. Live Studio only monitors (muted, no acknowledgements),
// so opening, closing or reloading Live Studio never duplicates or resets speech.
//
// Several output windows in one browser: the first holds OUTPUT_LOCK and owns playback; the
// others mirror silently and take over if the owner closes. An OBS source and a browser window
// do not share locks; use one of them per live session.
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { Session } from '../api/types.ts'
import { BackendLiveSession, type LiveSnapshot } from '../live/BackendLiveSession.ts'
import { createLiveRuntime, type LiveRuntime } from '../live/createLiveRuntime.ts'
import { OUTPUT_LOCK, OUTPUT_POLL_MS, parseOutputParams } from '../live/output.ts'
import type { PlaybackRole } from '../live/responsePlayback.ts'
import { RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { lookForSnapshot, type OutputAspect } from '../studio/session.ts'
import { ProgramFrame } from '../ui/controls.tsx'

type Phase = 'standby' | 'loading' | 'on'

const aspectOf = (a: string, d: OutputAspect): OutputAspect => (a === '9:16' ? '9:16' : a === '16:9' ? '16:9' : d)

/** This window's playback role, decided by a Web Lock shared with other windows of this browser. */
function usePlaybackRole(): PlaybackRole | null {
  const [role, setRole] = useState<PlaybackRole | null>(null)
  useEffect(() => {
    const locks = globalThis.navigator?.locks
    if (!locks) {
      setRole('owner')
      return
    }
    let alive = true
    let release = () => {}
    const held = new Promise<void>((r) => (release = r))
    const abort = new AbortController()
    const own = (lock: Lock | null): Promise<void> | undefined => {
      if (!alive || !lock) return undefined
      setRole('owner')
      return held
    }
    locks
      .request(OUTPUT_LOCK, { ifAvailable: true }, (lock) => {
        if (lock) return own(lock)
        if (!alive) return undefined
        setRole('follower')
        // Wait in line: take over when the owning window closes.
        locks.request(OUTPUT_LOCK, { signal: abort.signal }, own).catch(() => {})
        return undefined
      })
      .catch(() => alive && setRole('owner'))
    return () => {
      alive = false
      abort.abort()
      release()
    }
  }, [])
  return role
}

export function BroadcastOutputPage() {
  const rt = useRuntime()
  const params = useMemo(() => parseOutputParams(), [])
  const role = usePlaybackRole()
  const [live, setLive] = useState<LiveRuntime | null>(null)
  const [snap, setSnap] = useState<LiveSnapshot | null>(null)
  const [phase, setPhase] = useState<Phase>('standby')
  const [problem, setProblem] = useState('')
  const [audioBlocked, setAudioBlocked] = useState(false)
  const sessionRef = useRef<BackendLiveSession | null>(null)

  useEffect(() => {
    document.documentElement.classList.add('outputMode')
    return () => document.documentElement.classList.remove('outputMode')
  }, [])

  // The avatar side of playback. Owner: audible. Follower: muted mirror.
  useEffect(() => {
    if (!rt || !role) return
    let alive = true
    let made: LiveRuntime | null = null
    rt.reset()
    createLiveRuntime(rt, (m) => console.warn('[output]', m), { muted: role === 'follower' })
      .then((l) => {
        if (!alive) return l.dispose()
        made = l
        // OBS allows audio without a gesture; a normal browser window may need one click.
        l.player.prime()
        setLive(l)
      })
      .catch((e: unknown) => alive && setProblem('Live runtime unavailable. ' + errorMessage(e)))
    return () => {
      alive = false
      made?.dispose()
      setLive(null)
    }
  }, [rt, role])

  // Follow the active live session: stage its snapshot, then perform its responses.
  useEffect(() => {
    if (!rt || !live || !role) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let current: BackendLiveSession | null = null

    const detach = (ls: BackendLiveSession) => {
      if (current !== ls) return
      current = null
      sessionRef.current = null
      ls.dispose()
      setSnap(null)
      setPhase('standby')
      schedule(OUTPUT_POLL_MS)
    }

    const attach = async (s: Session) => {
      const v = s.characterSnapshot.visual
      const look = v ? lookForSnapshot(v, s.characterSnapshot.name, s.configuration.pose, s.configuration.cameraPreset, params.light) : null
      if (!look) {
        setProblem('The live session has no visual snapshot (registry assets).')
        return false
      }
      setPhase('loading')
      setProblem('')
      // Assets load before any response is performed; the backend waits for acknowledgements.
      if (!(await rt.stage(look, { requireRoom: !!look.room }))) return false
      if (!alive) return false
      const ls = new BackendLiveSession(
        s,
        {
          playback: (ports) => live.playback(ports, { role, recoverOrphans: true }),
          error: (m) => console.warn('[output]', m),
          giftValue: () => 0,
        },
        { feed: false },
      )
      current = ls
      sessionRef.current = ls
      ls.subscribe((next) => {
        setSnap(next)
        if (next.session.status !== 'active' || next.connection === 'closed') queueMicrotask(() => detach(ls))
      })
      ls.connect()
      setPhase('on')
      return true
    }

    const poll = async () => {
      timer = undefined
      if (!alive || current) return
      try {
        const active = (await api.sessions({ limit: 5, mode: 'live' })).find((s) => s.status === 'active')
        if (alive && active && !current && (await attach(active))) return
      } catch (e) {
        if (alive) setProblem(errorMessage(e))
      }
      if (alive && !current) {
        setPhase('standby')
        schedule(OUTPUT_POLL_MS)
      }
    }
    const schedule = (ms: number) => {
      if (alive && !timer) timer = setTimeout(() => void poll(), ms)
    }

    void poll()
    return () => {
      alive = false
      clearTimeout(timer)
      const ls = current
      current = null
      sessionRef.current = null
      ls?.dispose()
      setSnap(null)
    }
  }, [rt, live, role, params.light])

  // A normal browser window may block audio until it is clicked (OBS does not).
  useEffect(() => {
    if (!live || role !== 'owner') return
    const t = setInterval(() => setAudioBlocked(!live.player.unlocked), 1000)
    return () => clearInterval(t)
  }, [live, role])

  useEffect(() => {
    const name = snap ? snap.session.characterSnapshot.name : 'Standby'
    document.title = `${name} · RoseQuartz output${role === 'follower' ? ' (mirror)' : ''}`
  }, [snap?.session.characterSnapshot.name, role])

  const aspect = snap ? aspectOf(snap.session.configuration.aspectRatio, params.aspect) : params.aspect
  const subtitle = params.captions ? snap?.playback.subtitle : null

  return (
    <div className="outputPage" onPointerDown={() => live?.player.prime()}>
      <ProgramFrame aspect={aspect} className="outputFrame">
        <RuntimeSlot />
        {subtitle ? (
          <div className="caption" lang="th">
            {subtitle}
          </div>
        ) : null}
        {phase !== 'on' ? (
          <div className="outputStandby" role="status">
            <span>{phase === 'loading' ? 'Loading the live scene…' : problem || 'Waiting for a live session'}</span>
          </div>
        ) : null}
        {audioBlocked && phase === 'on' ? (
          <button className="outputUnlock" onClick={() => live?.player.prime()}>
            Click to enable speech
          </button>
        ) : null}
      </ProgramFrame>
    </div>
  )
}
