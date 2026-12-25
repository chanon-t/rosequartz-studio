import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import { assetBytes } from '../assets/registry.ts'
import { createLiveRuntime, type LiveRuntime } from '../live/createLiveRuntime.ts'
import type { PlaybackStatus } from '../live/responsePlayback.ts'
import { useRuntime, useRuntimeError } from '../runtime/RuntimeContext.tsx'
import { usePodcastSetup } from '../shows/PodcastSetup.tsx'
import { ShowComposition } from '../shows/ShowComposition.tsx'
import { storyFrame, storyTake } from '../shows/storyPlayback.ts'
import { storyWindowConfig } from '../shows/storyWindow.ts'
import { lookFor } from '../studio/session.ts'
import { useStudio } from '../studio/store.ts'
import { useSelection } from '../studio/useSelection.ts'
import { ProgramFrame } from '../ui/controls.tsx'

type Phase = 'loading' | 'lead' | 'unlock' | 'playing' | 'failed' | 'finished'

/** Authenticated, read-only 9:16 output. No live session, broadcast lease or audience. */
export function StoryPlayerPage() {
  const [config] = useState(storyWindowConfig)
  const { catalog, sel } = useSelection(config)
  const { light } = useStudio()
  const { episode, loaded, error, ready } = usePodcastSetup(config, sel)
  const rt = useRuntime()
  const runtimeError = useRuntimeError()
  const [live, setLive] = useState<LiveRuntime | null>(null)
  const [stageError, setStageError] = useState('')
  const [take, setTake] = useState({ from: 0 })
  const [index, setIndex] = useState(0)
  const [status, setStatus] = useState<PlaybackStatus>()
  const [phase, setPhase] = useState<Phase>('loading')
  const [message, setMessage] = useState('')

  const problem = runtimeError || stageError || error || catalog.error ||
    (!config.show?.episodeId ? 'Open a prepared episode from Live Simulation.' :
      loaded && catalog.status === 'ready' && !ready ? 'Choose a ready episode with matching character and voice.' : '')

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('outputMode')
    const title = document.title
    return () => {
      root.classList.remove('outputMode')
      document.title = title
    }
  }, [])

  useEffect(() => {
    if (!rt || !sel || !ready || !episode) return
    const look = lookFor(sel, light, false)
    if (!look) {
      setStageError('Could not stage this character.')
      return
    }
    let closed = false
    let runtime: LiveRuntime | undefined
    const prepare = async () => {
      rt.reset()
      const cover = episode.segments[0]?.imageRef
      const [staged] = await Promise.all([rt.stage(look), cover && assetBytes(cover)])
      if (closed) return
      if (!staged) throw Error('Character loading was interrupted.')
      runtime = await createLiveRuntime(rt, (m) => { if (!closed) setMessage(m) })
      if (closed) return runtime.dispose()
      setLive(runtime)
    }
    void prepare().catch((e) => { if (!closed) setStageError(errorMessage(e)) })
    return () => {
      closed = true
      runtime?.dispose()
    }
  }, [rt, sel, light, ready, episode])

  useEffect(() => {
    if (!episode || !live) return
    live.player.prime()
    setPhase('lead')
    setIndex(take.from)
    setStatus(undefined)
    setMessage('')
    const sequence = storyTake(live, episode, take.from, {
      audio: api.episodeAudio,
      change(i, s) { setIndex(i); setStatus(s) },
      finish() { setPhase('finished') },
      fail(m) { setMessage(m); setPhase('failed') },
    })
    // Keep the countdown outside the captured pixels. Hold the final frame after the last clip.
    let seconds = 3
    document.title = 'Starting in 3 · ' + episode.title
    const timer = window.setInterval(() => {
      seconds--
      if (seconds > 0) {
        document.title = 'Starting in ' + seconds + ' · ' + episode.title
        return
      }
      clearInterval(timer)
      if (!live.player.unlocked) {
        setPhase('unlock')
        return
      }
      document.title = episode.title
      setPhase('playing')
      sequence.play()
    }, 1000)
    return () => { clearInterval(timer); sequence.dispose() }
  }, [episode, live, take])

  const restart = (from: number) => {
    live?.player.prime()
    setTake({ from })
  }
  useEffect(() => {
    if (!live || !episode) return
    if (phase === 'finished') document.title = 'Finished · R to replay · ' + episode.title
    if (phase === 'failed' || phase === 'unlock') document.title = 'Click to play · ' + episode.title
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.altKey || e.ctrlKey || e.code !== 'KeyR') return
      live.player.prime()
      setTake({ from: 0 })
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [live, episode, phase])

  const show = episode && config.show ? storyFrame(episode, config.show.layout, index) : undefined
  return (
    <main className="outputPage storyPlayer" data-phase={phase}>
      <ProgramFrame aspect="9:16" className="outputFrame">
        <ShowComposition aspect="9:16" show={show} playback={config.podcastCaptions ? status : undefined} player={live?.player} />
        {problem || phase === 'loading' ? (
          <div className="storyNotice" role="status">
            <p>{problem || 'Preparing story…'}</p>
            {problem && <button className="ghostBtn" onClick={() => location.reload()}>Reload</button>}
          </div>
        ) : phase === 'unlock' || phase === 'failed' ? (
          <div className="storyNotice">
            <p>{phase === 'unlock' ? 'Click to enable sound.' : message}</p>
            <button className="primaryBtn" onClick={() => restart(index)}>{phase === 'unlock' ? 'Play story' : 'Retry segment'}</button>
          </div>
        ) : null}
      </ProgramFrame>
    </main>
  )
}
