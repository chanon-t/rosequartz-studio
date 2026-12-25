import { useEffect, useRef, useState } from 'react'
import type { AssetRef, ShowState } from '../api/types.ts'
import { assetBytes, assetKey } from '../assets/registry.ts'
import { RuntimeSlot } from '../runtime/RuntimeContext.tsx'
import type { OutputAspect } from '../studio/session.ts'
import type { PlaybackStatus } from '../live/responsePlayback.ts'
import { NarrationSubtitle, type NarrationClock } from './NarrationSubtitle.tsx'
import layouts from './layouts.json'

interface Picture { key: string; url: string }
const FADE_MS = 360

/** Keep the previous decoded illustration visible until its replacement is ready.
 * Both the backdrop and the frame share the same verified asset and object URL. */
function usePictures(image: AssetRef | undefined): Picture[] {
  const key = image ? assetKey(image) : ''
  const [pictures, setPictures] = useState<Picture[]>([])
  const current = useRef<Picture[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  function publish(next: Picture[]) {
    for (const old of current.current) {
      if (!next.includes(old)) URL.revokeObjectURL(old.url)
    }
    current.current = next
    setPictures(next)
  }

  useEffect(() => () => {
    clearTimeout(timer.current)
    for (const p of current.current) URL.revokeObjectURL(p.url)
    current.current = []
  }, [])

  useEffect(() => {
    if (!image) {
      clearTimeout(timer.current)
      publish([])
      return
    }
    let active = true
    void assetBytes(image).then(async (bytes) => {
      if (!active) return
      const signature = new Uint8Array(bytes.slice(0, 12))
      const mime = signature[0] === 0x89 && signature[1] === 0x50 ? 'image/png'
        : signature[0] === 0xff && signature[1] === 0xd8 ? 'image/jpeg' : 'image/webp'
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
      try {
        const decoded = new Image()
        decoded.src = url
        await decoded.decode()
      } catch {
        URL.revokeObjectURL(url)
        return
      }
      if (!active) {
        URL.revokeObjectURL(url)
        return
      }
      clearTimeout(timer.current)
      const pic = { key, url }
      publish([...current.current.slice(-1), pic])
      timer.current = setTimeout(() => publish([pic]), FADE_MS + 80)
    }).catch(() => { /* Keep the last valid image on download failure. */ })
    return () => { active = false }
  // Asset versions are immutable.
  }, [key])

  return pictures
}

function Illustration({ pictures, description = '', decorative = false }: {
  pictures: Picture[]; description?: string; decorative?: boolean
}) {
  return pictures.map((pic, index) => (
    <img key={pic.url} className={pictures.length > 1 && index === 1 ? 'showImageEnter' : undefined}
      src={pic.url} alt={decorative || index !== pictures.length - 1 ? '' : description}
      aria-hidden={decorative || index !== pictures.length - 1 ? true : undefined} />
  ))
}

/** Keep the episode title intact in the library. A short format label can sit above it on air. */
function StoryTitle({ title, portrait }: { title: string; portrait: boolean }) {
  const label = portrait ? /^(.*\S)\s+·\s+([^·]{1,24})$/u.exec(title.trim()) : null
  return (
    <header className="showTopic">
      {label && <span className="storyFormat">{label[2]}</span>}
      <strong lang="th">{label?.[1] ?? title}</strong>
    </header>
  )
}

/** Render-only consumer of a show snapshot. The one VRM runtime stays mounted. */
export function ShowComposition({ show, aspect, playback, player }: {
  show?: ShowState
  aspect: OutputAspect
  playback?: PlaybackStatus
  player?: NarrationClock
}) {
  const pictures = usePictures(show?.imageRef)
  const next = show?.nextImageRef
  const nextKey = next ? assetKey(next) : ''
  useEffect(() => { if (next) void assetBytes(next).catch(() => {}) }, [nextKey])

  const layout = show ? layouts[show.layout][aspect] : null
  const portraitStory = show?.layout === 'fullscreen' && aspect === '9:16'
  // Follow the local performance, not a later server snapshot or a held caption.
  const narrating = playback?.purpose === 'narration' && playback.stage === 'playing' && playback.mode === 'audio'

  return (
    <div className={show ? 'showComposition ' + show.layout : 'showComposition classic'} data-portrait-story={portraitStory || undefined}>
      {show && layout ? (
        <>
          {show.layout === 'framed' && <div className="showBackdrop" aria-hidden="true"><Illustration pictures={pictures} decorative /></div>}
          <div className="showImage" style={layout.image}>
            <Illustration pictures={pictures} description={show.imageDescription} />
          </div>
          <div className="showTint" aria-hidden="true" />
        </>
      ) : null}
      <div className="showAvatar">
        <RuntimeSlot placement={layout?.avatar ?? null} />
      </div>
      {portraitStory && narrating && playback.subtitle && player && (
        <NarrationSubtitle key={playback.responseId} text={playback.subtitle} player={player} />
      )}
      {show ? <StoryTitle title={show.title} portrait={portraitStory} /> : null}
    </div>
  )
}
