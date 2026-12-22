import { useEffect, useState } from 'react'
import type { ShowState } from '../api/types.ts'
import { assetBytes, assetKey } from '../assets/registry.ts'
import { RuntimeSlot } from '../runtime/RuntimeContext.tsx'
import type { OutputAspect } from '../studio/session.ts'
import layouts from './layouts.json'

/** Render-only consumer of the backend show snapshot. The one VRM runtime stays mounted. */
export function ShowComposition({ show, aspect }: { show?: ShowState; aspect: OutputAspect }) {
  const image = show?.imageRef
  const key = image ? assetKey(image) : ''
  const next = show?.nextImageRef
  const nextKey = next ? assetKey(next) : ''
  const [picture, setPicture] = useState<{ key: string; url: string } | null>(null)
  useEffect(() => {
    if (!image) return
    let active = true
    let url: string | undefined
    void assetBytes(image).then((bytes) => {
      if (!active) return
      // Only ready PNG/JPEG/WebP assets are allowed by the episode API.
      const signature = new Uint8Array(bytes.slice(0, 12))
      const mime = signature[0] === 0x89 && signature[1] === 0x50 ? 'image/png'
        : signature[0] === 0xff && signature[1] === 0xd8 ? 'image/jpeg' : 'image/webp'
      url = URL.createObjectURL(new Blob([bytes], { type: mime }))
      setPicture({ key, url })
    }).catch(() => { if (active) setPicture(null) })
    return () => { active = false; if (url) URL.revokeObjectURL(url) }
  // Asset versions are immutable.
  }, [key])
  useEffect(() => { if (next) void assetBytes(next).catch(() => {}) }, [nextKey])

  const layout = show ? layouts[show.layout][aspect] : null
  return (
    <div className={show ? 'showComposition ' + show.layout : 'showComposition classic'}>
      {show && layout ? (
        <div className="showImage" style={layout.image}>
          {picture?.key === key ? <img src={picture.url} alt={show.imageDescription ?? ''} /> : <div className="showImageFallback" />}
        </div>
      ) : null}
      <div className="showAvatar" style={layout?.avatar}>
        <RuntimeSlot />
      </div>
      {show ? (
        <header className="showTopic">
          <span>{show.title}</span>
          <strong lang="th">{show.topic ?? show.title}</strong>
        </header>
      ) : null}
    </div>
  )
}
