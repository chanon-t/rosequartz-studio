import { useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { AssetRef, PreparedEpisode, Story, StoryInput } from '../api/types.ts'
import { navigate, setLeaveGuard } from '../app/router.ts'
import { useSelection } from '../studio/useSelection.ts'
import { studio } from '../studio/store.ts'
import { PageHeader } from '../ui/controls.tsx'
import { describeIllustration, uploadIllustration, type Illustration } from '../episodes/illustrations.ts'
import { readEpisodePackage } from '../episodes/episodePackage.ts'
import { storyGesture } from '../engine/behavior/storyGestures.ts'
import { BEHAVIOR_PRESETS } from '../engine/behavior/BehaviorController.ts'

const EXAMPLE = JSON.stringify({
  title: 'ความทรงจำในวันวาน',
  language: 'th',
  segments: [
    { id: 'intro', topic: 'ความทรงจำ', text: 'เคยไหมคะ อยู่ดี ๆ เพลงเพลงหนึ่งก็ทำให้เรานึกถึงใครบางคน', summary: 'เพลงอาจพาเรากลับไปนึกถึงใครบางคน', keyFacts: ['เสียงเพลงกับความทรงจำ'], allowInteractionAfter: true },
    { id: 'chapter-01', gesture: 'reflective', topic: 'สิ่งที่เราคิดถึง', text: 'บางทีสิ่งที่เราคิดถึงอาจไม่ใช่ตัวเขา แต่อาจเป็นตัวเราเองในช่วงเวลานั้นค่ะ', summary: 'ความคิดถึงอาจเป็นความคิดถึงตัวเราในอดีต', keyFacts: ['ตัวเราในช่วงเวลานั้น'], recap: 'เพลงพาเรานึกถึงอดีต และบางครั้งเราอาจคิดถึงตัวเราในช่วงนั้นเอง', allowInteractionAfter: true },
  ],
}, null, 2)

export function EpisodesPage() {
  const { catalog, sel } = useSelection()
  const [stories, setStories] = useState<Story[]>([])
  const [episodes, setEpisodes] = useState<PreparedEpisode[]>([])
  const [storyId, setStoryId] = useState('')
  const [episode, setEpisode] = useState<PreparedEpisode | null>(null)
  const [titleDraft, setTitleDraft] = useState<{ storyId: string; title: string } | null>(null)
  const [input, setInput] = useState(EXAMPLE)
  const [episodePackage, setEpisodePackage] = useState<{ name: string; story: StoryInput; images: Illustration[] } | null>(null)
  const [images, setImages] = useState<File[]>([])
  const [imageVersion, setImageVersion] = useState('v1')
  const [imageRefs, setImageRefs] = useState<AssetRef[]>([])
  const [characterId, setCharacterId] = useState('')
  const [voiceId, setVoiceId] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [audio, setAudio] = useState<{ id: string; url: string } | null>(null)
  const stop = useRef(false)
  const working = useRef(false)

  const characters = catalog.characters.filter((c) => c.status === 'active')
  const character = characters.find((c) => c._id === characterId) ?? sel?.character ?? characters[0]
  const voice = character?.voices.find((v) => v.id === voiceId) ?? character?.voices.find((v) => v.id === character.defaultVoiceId) ?? character?.voices[0]
  const story = stories.find((s) => s._id === storyId)
  const shownEpisodes = episodes.filter((e) => e.storyId === storyId)
  const count = episode?.segments.filter((s) => s.audio).length ?? 0

  const refresh = async (signal?: AbortSignal) => {
    const [s, e] = await Promise.all([api.stories(signal), api.episodes(signal)])
    if (signal?.aborted) return
    setStories(s); setEpisodes(e)
    setStoryId((current) => s.some((story) => story._id === current) ? current : s[0]?._id ?? '')
  }
  useEffect(() => {
    const controller = new AbortController()
    stop.current = false
    void refresh(controller.signal).catch((e) => { if (!controller.signal.aborted) setError(errorMessage(e)) })
    setLeaveGuard(() => working.current ? 'Stop after the current operation and leave Episode Studio?' : null)
    return () => { controller.abort(); stop.current = true; setLeaveGuard(null) }
  }, [])
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio.url) }, [audio])

  const run = async (label: string, operation: () => Promise<void>) => {
    if (working.current) return
    working.current = true; stop.current = false
    setError(''); setNotice(''); setBusy(label)
    try { await operation() }
    catch (e) { setError(errorMessage(e)) }
    finally { working.current = false; setBusy('') }
  }
  const update = (ep: PreparedEpisode) => {
    setEpisode(ep)
    setEpisodes((items) => [ep, ...items.filter((e) => e._id !== ep._id)])
  }
  const importStory = () => run('Importing story…', async () => {
    const parsed = JSON.parse(input) as StoryInput
    const imported = await api.importStory(parsed)
    setStoryId(imported._id); setEpisode(null); setAudio(null); setTitleDraft(null)
    await refresh()
    setNotice('Story imported. Choose a voice to prepare the episode.')
  })
  const inspectPackage = (file: File) => run('Checking episode ZIP…', async () => {
    setEpisodePackage(null)
    const mapped = await readEpisodePackage(file)
    // Validate with the very same backend schema as JSON import before creating assets.
    const validated = await api.validateStory(mapped.input)
    if (!stop.current) setEpisodePackage({ name: file.name, story: validated, images: mapped.illustrations })
  })
  const importPackage = () => run('Importing episode package…', async () => {
    if (!episodePackage) return
    // Pre-existing registry refs (not included in the archive) must already be ready.
    const packed = new Set(episodePackage.images.map((image) => image.ref.assetId + '@' + image.ref.version))
    for (const segment of episodePackage.story.segments) {
      const ref = segment.imageRef
      if (!ref || packed.has(ref.assetId + '@' + ref.version)) continue
      if (stop.current) return
      const asset = await api.assetRecord(ref)
      if (asset.status !== 'ready' || (asset.kind !== 'texture' && asset.kind !== 'thumbnail'))
        throw Error('Existing illustration is not ready: ' + ref.assetId)
    }
    for (const [index, image] of episodePackage.images.entries()) {
      if (stop.current) return
      setBusy(`Uploading illustration ${index + 1}/${episodePackage.images.length}: ${image.file.name}`)
      await uploadIllustration(image)
    }
    if (stop.current) return
    setBusy('Importing story…')
    const imported = await api.importStory(episodePackage.story)
    setStoryId(imported._id); setEpisode(null); setAudio(null); setEpisodePackage(null); setTitleDraft(null)
    await refresh()
    setNotice('Episode package imported. Choose a voice to prepare narration.')
  })
  const uploadImages = () => run('Uploading illustrations…', async () => {
    const result: AssetRef[] = []
    for (const file of images) {
      if (stop.current) break
      setBusy('Uploading ' + file.name)
      result.push(await uploadIllustration(await describeIllustration(file, imageVersion)))
      setImageRefs((items) => [...items.filter((r) => !result.some((x) => x.assetId === r.assetId && x.version === r.version)), ...result])
    }
    setNotice('Use the image references in your story JSON, then import your story.')
  })
  const saveTitle = () => run('Saving title…', async () => {
    if (!story || titleDraft?.storyId !== story._id) return
    const saved = await api.renameStory(story._id, titleDraft.title.trim())
    setStories((items) => items.map((s) => s._id === saved._id ? saved : s))
    setEpisodes((items) => items.map((ep) => ep.storyId === saved._id ? { ...ep, title: saved.title } : ep))
    setEpisode((ep) => ep?.storyId === saved._id ? { ...ep, title: saved.title } : ep)
    setTitleDraft(null)
    setNotice('Episode title updated. Prepared audio is unchanged.')
  })
  const clearSavedEpisode = (ids: string[]) => {
    const selected = studio.get().session.show
    if (selected && ids.includes(selected.episodeId)) studio.setSession({ show: { ...selected, episodeId: '' } })
  }
  const deleteStory = () => {
    if (!story || !globalThis.confirm(`Delete “${story.title}” and all its prepared voice versions? This cannot be undone. Shared images, cached audio and past live sessions will be kept.`)) return
    void run('Deleting episode…', async () => {
      await api.deleteStory(story._id)
      clearSavedEpisode(shownEpisodes.map((ep) => ep._id))
      setStories((items) => items.filter((s) => s._id !== story._id))
      setEpisodes((items) => items.filter((ep) => ep.storyId !== story._id))
      setStoryId(stories.find((s) => s._id !== story._id)?._id ?? '')
      setTitleDraft(null); setEpisode(null); setAudio(null)
      setNotice('Episode deleted.')
    })
  }
  const deleteVersion = () => {
    if (!episode || !globalThis.confirm(`Delete the prepared version for “${episode.voice.name}”? The story and its other voice versions will be kept.`)) return
    void run('Deleting prepared version…', async () => {
      await api.deleteEpisode(episode._id)
      clearSavedEpisode([episode._id])
      setEpisodes((items) => items.filter((ep) => ep._id !== episode._id))
      setEpisode(null); setAudio(null)
      setNotice('Prepared version deleted.')
    })
  }
  const prepare = () => run('Preparing episode…', async () => {
    if (!story || !character || !voice) return
    update(await api.prepareEpisode(story._id, character._id, voice.id))
  })
  const generate = (ids: string[], regenerate: boolean) => run('Preparing audio…', async () => {
    if (!episode) return
    const episodeId = episode._id
    for (let i = 0; i < ids.length; i++) {
      if (stop.current) break
      setBusy(`Preparing audio ${i + 1}/${ids.length}`)
      update(await api.generateSegment(episodeId, ids[i]!, regenerate))
    }
    setNotice(stop.current ? 'Stopped after the current request. Progress was saved.' : 'Audio preparation complete.')
  })
  const preview = (id: string, url: string) => run('Loading preview…', async () => {
    const blob = await api.episodeAudio(url)
    if (!stop.current) setAudio({ id, url: URL.createObjectURL(blob) })
  })
  const useEpisode = (route: 'live' | 'studio') => {
    if (!episode?.ready) return
    studio.setSession({
      characterId: episode.characterId, voiceId: episode.voice.id, outfitId: '',
      sceneId: 'simple', camera: 'medium', show: { template: 'podcast', episodeId: episode._id, layout: 'framed' },
    })
    navigate(route)
  }

  return (
    <div className="episodePage">
      <PageHeader title="Episodes" subtitle="Import a story, prepare reusable narration and take it live." />
      {error && <p className="episodeAlert" role="alert">{error}</p>}
      {notice && <p className="episodeNotice" role="status">{notice}</p>}
      <div className="episodeGrid">
        <aside className="episodePanel">
          <h2>Story library</h2>
          <div className="episodeList">
            {stories.map((s) => <button className={'choice ' + (storyId === s._id ? 'selected' : '')} aria-pressed={storyId === s._id} key={s._id} disabled={!!busy} onClick={() => { setStoryId(s._id); setEpisode(null); setAudio(null); setTitleDraft(null) }}>
              <span className="choiceText"><b>{s.title}</b><small>{s.segments.length} segments · {s.language}</small></span>
            </button>)}
          </div>
          <h3>Import episode package</h3>
          <p className="note">One ZIP containing episode.json and an optional images/ folder. Illustration references are resolved automatically.</p>
          <input aria-label="Episode ZIP" type="file" accept=".zip,application/zip" disabled={!!busy} onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void inspectPackage(file)
            e.target.value = ''
          }} />
          {episodePackage && <div className="episodePackage">
            <b>{episodePackage.story.title}</b>
            <small>{episodePackage.name} · {episodePackage.story.segments.length} segments · {episodePackage.images.length} unique illustrations</small>
            <p className="note">Validated. No assets uploaded yet. Existing identical images are reused.</p>
            <div className="episodeActions">
              <button className="primaryBtn" disabled={!!busy} onClick={() => void importPackage()}>Import package</button>
              <button className="ghostBtn" disabled={!!busy} onClick={() => setEpisodePackage(null)}>Clear</button>
            </div>
          </div>}
          {busy && <p role="status" className="episodeNotice">{busy}</p>}
          <details className="episodeImages">
          <summary>Import story JSON manually</summary>
          <input type="file" accept=".json,application/json" disabled={!!busy} onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file) setInput(await file.text())
            e.target.value = ''
          }} />
          <textarea className="episodeJson" aria-label="Story JSON" spellCheck={false} value={input} onChange={(e) => setInput(e.target.value)} disabled={!!busy} />
          <button className="primaryBtn" disabled={!!busy} onClick={() => void importStory()}>Import story</button>
          <p className="note">Optional summary, keyFacts and recap fields improve AI memory. They are never spoken by TTS.</p>
          </details>
          <details className="episodeImages">
            <summary>Upload illustrations (optional)</summary>
            <p>Choose PNG, JPEG or WebP files named by asset ID (e.g. memory-01.webp). An image version is immutable.</p>
            <label className="field">Version <input value={imageVersion} disabled={!!busy} onChange={(e) => setImageVersion(e.target.value)} /></label>
            <input type="file" multiple accept=".png,.jpg,.jpeg,.webp" disabled={!!busy} onChange={(e) => setImages(Array.from(e.target.files ?? []))} />
            <button className="ghostBtn" disabled={!!busy || !images.length} onClick={() => void uploadImages()}>Upload {images.length} images</button>
            {!!imageRefs.length && <pre>{JSON.stringify(imageRefs, null, 2)}</pre>}
            <small>Use <code>"imageRef": {"{ \"assetId\": \"memory-01\", \"version\": \"v1\" }"}</code> for each segment, or omit it.</small>
          </details>
        </aside>
        <section className="episodePanel episodeWork">
          {!story ? <p className="note">Import or select a story to begin.</p> : <>
            <header className="episodeWorkHead">
              <div><h2>{story.title}</h2><p>{story.segments.length} segments · {story.language}</p></div>
              <div className="episodeActions">
                <button className="ghostBtn small" disabled={!!busy || titleDraft?.storyId === story._id} onClick={() => setTitleDraft({ storyId: story._id, title: story.title })}>Edit title</button>
                <button className="ghostBtn small" disabled={!!busy} onClick={() => {
                  setInput(JSON.stringify({ title: story.title, language: story.language, segments: story.segments }, null, 2)); setNotice('Edit the JSON and import it as a new story. Unchanged speech is reused from the cache.')
                }}>Copy to editor</button>
                <button className="ghostBtn small episodeDanger" disabled={!!busy} onClick={deleteStory}>Delete episode</button>
              </div>
            </header>
            {titleDraft?.storyId === story._id && <form className="episodeTitleForm" onSubmit={(e) => { e.preventDefault(); void saveTitle() }}>
              <label className="field">Episode title
                <input autoFocus required maxLength={200} value={titleDraft.title} disabled={!!busy}
                  onChange={(e) => setTitleDraft({ storyId: story._id, title: e.target.value })} />
              </label>
              <div className="episodeActions">
                <button type="submit" className="primaryBtn" disabled={!!busy || !titleDraft.title.trim() || titleDraft.title.trim() === story.title}>Save title</button>
                <button type="button" className="ghostBtn" disabled={!!busy} onClick={() => setTitleDraft(null)}>Cancel</button>
              </div>
            </form>}
            <div className="episodeVoice">
              <label className="field">Character<select value={character?._id ?? ''} disabled={!!busy} onChange={(e) => { setCharacterId(e.target.value); setVoiceId('') }}>
                {characters.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select></label>
              <label className="field">Voice<select value={voice?.id ?? ''} disabled={!!busy} onChange={(e) => setVoiceId(e.target.value)}>
                {character?.voices.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.provider}</option>)}
              </select></label>
              <button className="primaryBtn" disabled={!!busy || !voice} onClick={() => void prepare()}>Prepare voice</button>
            </div>
            {shownEpisodes.length > 0 && <label className="field">Prepared versions
              <select value={episode?._id ?? ''} disabled={!!busy} onChange={(e) => { setEpisode(shownEpisodes.find((ep) => ep._id === e.target.value) ?? null); setAudio(null) }}>
                <option value="">Select a prepared version</option>
                {shownEpisodes.map((ep) => <option key={ep._id} value={ep._id}>{ep.voice.name} · {ep.voice.provider} · {ep.ready ? 'Ready' : 'Draft'}</option>)}
              </select>
            </label>}
            {episode && <div className="episodeProgress">
              <div><b>{count} / {episode.total} prepared</b><small> · {episode.voice.name} ({episode.voice.provider})</small></div>
              <progress max={episode.total} value={count} />
              <div className="episodeActions">
                <button className="primaryBtn" disabled={!!busy || episode.ready} onClick={() => void generate(episode.segments.filter((s) => !s.audio).map((s) => s.id), false)}>Generate missing audio</button>
                <button className="ghostBtn small episodeDanger" disabled={!!busy} onClick={deleteVersion}>Delete prepared version</button>
                {busy.startsWith('Preparing audio') && <button className="ghostBtn" onClick={() => { stop.current = true }}>Stop after current</button>}
              </div>
              <p className="note">Missing clips use the cache where possible; otherwise TTS is a paid call. Regenerate explicitly creates a new immutable recording.</p>
            </div>}
            <div className="episodeSegments">
              {(episode?.segments ?? story.segments).map((segment, index) => {
                const prepared = episode?.segments.find((v) => v.id === segment.id)?.audio
                return <article key={segment.id} className="episodeSegment">
                  <div className="segmentHeading"><span className="segmentIndex">{String(index + 1).padStart(2, '0')}</span><strong>{segment.topic}</strong><small className={prepared ? 'episodeReady' : ''}>{prepared ? 'Ready' : 'Pending'}{prepared?.durationMs ? ' · ' + (prepared.durationMs / 1000).toFixed(1) + 's' : ''}</small></div>
                  <p lang="th">{segment.text}</p>
                  <small>Acting: {segment.emotion ?? BEHAVIOR_PRESETS[segment.intent ?? 'talking'].emotion} · {storyGesture(segment.gesture)?.label ?? segment.intent ?? 'talking'}</small>
                  {(segment.summary || segment.keyFacts?.length || segment.recap) ? <details>
                    <summary>Story memory</summary>
                    {segment.summary && <p><b>Summary:</b> {segment.summary}</p>}
                    {!!segment.keyFacts?.length && <p><b>Key facts:</b> {segment.keyFacts.join(' · ')}</p>}
                    {segment.recap && <p><b>Recap:</b> {segment.recap}</p>}
                  </details> : <small>No authored memory · uses narration excerpts</small>}
                  <small>{segment.imageRef ? segment.imageRef.assetId + '@' + segment.imageRef.version : 'No illustration'} · {segment.allowInteractionAfter === false ? 'Continue' : 'Interaction boundary'}</small>
                  {episode && <div className="episodeActions">
                    {prepared && <button className="ghostBtn small" disabled={!!busy} onClick={() => void preview(segment.id, prepared.url)}>Preview</button>}
                    <button className="ghostBtn small" disabled={!!busy} onClick={() => {
                      if (!prepared || confirm('Regenerate this recording with a paid TTS call?')) void generate([segment.id], !!prepared)
                    }}>{prepared ? 'Regenerate' : 'Generate'}</button>
                  </div>}
                  {audio?.id === segment.id && <audio controls src={audio.url} />}
                </article>
              })}
            </div>
            <div className="episodeActions">
              <button className="primaryBtn" disabled={!episode?.ready || !!busy} onClick={() => useEpisode('live')}>Rehearse episode</button>
              <button className="ghostBtn" disabled={!episode?.ready || !!busy} onClick={() => useEpisode('studio')}>Prepare LIVE</button>
            </div>
          </>}
        </section>
      </div>
    </div>
  )
}
