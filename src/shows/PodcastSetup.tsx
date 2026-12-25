import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { PreparedEpisode, ShowState } from '../api/types.ts'
import { navigate } from '../app/router.ts'
import type { Selection, SessionConfig } from '../studio/session.ts'
import { Section } from '../ui/controls.tsx'

export function usePodcastSetup(config: SessionConfig, sel: Selection | null) {
  const [episodes, setEpisodes] = useState<PreparedEpisode[] | null>(null)
  const [error, setError] = useState('')
  const podcast = config.show?.template === 'podcast'
  useEffect(() => {
    if (!podcast) return
    const abort = new AbortController()
    setError('')
    api.episodes(abort.signal).then(setEpisodes).catch((e) => {
      if (!abort.signal.aborted) setError(errorMessage(e))
    })
    return () => abort.abort()
  }, [podcast])
  const available = (episodes ?? []).filter((ep) => ep.ready && ep.characterId === sel?.character._id &&
    ep.voice.provider === sel.voice?.provider && ep.voice.model === sel.voice.model &&
    ep.voice.voiceId === sel.voice.voiceId && (ep.voice.instruction ?? '') === (sel.voice.instruction ?? ''))
  const episode = available.find((ep) => ep._id === config.show?.episodeId)
  const segment = episode?.segments[0]
  const preview: ShowState | undefined = podcast ? {
    template: 'podcast', title: episode?.title ?? 'Select an episode', topic: segment?.topic,
    layout: config.show?.layout ?? 'framed', imageRef: segment?.imageRef, imageDescription: segment?.imageDescription,
    index: 0, completed: 0, total: episode?.total ?? 0, revision: 0, paused: true, finished: false,
  } : undefined
  return { podcast, available, episode, preview, error, loaded: episodes !== null, ready: !podcast || (!!episode && sel?.scene?.id === 'simple') }
}

export function PodcastSetup({ config, data, disabled, onChange }: {
  config: SessionConfig
  data: ReturnType<typeof usePodcastSetup>
  disabled: boolean
  onChange: (patch: Partial<SessionConfig>) => void
}) {
  return (
    <Section title="Show format">
      <label className="field">
        <select aria-label="Show template" disabled={disabled} value={data.podcast ? 'podcast' : 'classic'}
          onChange={(e) => onChange(e.target.value === 'podcast'
            ? { show: { template: 'podcast', episodeId: '', layout: 'framed' }, sceneId: 'simple' }
            : { show: undefined })}>
          <option value="classic">Classic LIVE</option>
          <option value="podcast">Interactive podcast</option>
        </select>
      </label>
      {data.podcast && (
        <>
          <label className="field">Prepared episode
            <select disabled={disabled} value={data.episode?._id ?? ''} onChange={(e) => onChange({ show: { template: 'podcast', episodeId: e.target.value, layout: config.show?.layout ?? 'framed' } })}>
              <option value="">Select a ready episode</option>
              {data.available.map((ep) => <option key={ep._id} value={ep._id}>{ep.title} · {ep.total} segments</option>)}
            </select>
          </label>
          <label className="field">Presentation
            <select disabled={disabled} value={config.show?.layout ?? 'framed'} onChange={(e) => onChange({ show: { template: 'podcast', episodeId: config.show?.episodeId ?? '', layout: e.target.value === 'fullscreen' ? 'fullscreen' : 'framed' } })}>
              <option value="framed">Framed illustration</option><option value="fullscreen">Full-screen illustration</option>
            </select>
          </label>
          {config.show?.layout === 'fullscreen' && config.aspect === '9:16' && (
            <label className="miniToggle">
              <input type="checkbox" disabled={disabled} checked={config.podcastCaptions}
                onChange={(e) => onChange({ podcastCaptions: e.target.checked })} />
              One-line narration subtitles
            </label>
          )}
          <p className="note">Interactive sessions open for conversation first. Select Start narration when ready. Prepared audio plays even with Mock AI.</p>
          {!data.episode && <p className="note warn">{data.error || 'Prepare an episode with this character and matching voice settings first.'}</p>}
          <button className="linkBtn" disabled={disabled} onClick={() => navigate('episodes')}>Open Episode Studio</button>
        </>
      )}
    </Section>
  )
}

export function PodcastControl({ id, show, enabled, awaitingRoom, notify }: { id: string; show: ShowState; enabled: boolean; awaitingRoom?: boolean; notify: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const waiting = show.paused && show.revision === 0 && !show.finished
  const label = waiting ? 'Start narration' : show.paused ? 'Resume narration' : 'Pause after segment'
  const act = async () => {
    setBusy(true)
    try { await api.showControl(id, show.paused ? 'resume' : 'pause') }
    catch (e) { notify(errorMessage(e)) }
    finally { setBusy(false) }
  }
  return <section className="podcastControl">
    <h3>Podcast · {show.title}</h3>
    {waiting ? (
      <p className="note">{awaitingRoom ? 'Connect TikTok first. Narration will wait for you.' : 'Chat is open. Start when you’re ready to tell the story.'}</p>
    ) : (
      <>
        <p>{show.finished ? 'Episode complete' : show.paused ? 'Narration paused' : show.topic}</p>
        <progress max={show.total || 1} value={show.completed} />
        <small>{show.completed} / {show.total} segments completed</small>
      </>
    )}
    {show.error && <p className="note warn">{show.error}</p>}
    {!show.finished && (
      <button className={waiting ? 'primaryBtn' : 'ghostBtn small'} disabled={busy || !enabled || awaitingRoom} onClick={() => void act()}>
        {label}
      </button>
    )}
  </section>
}
