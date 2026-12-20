import { useEffect, useRef } from 'react'
import gem from '../assets/gem.svg?inline'
import { backgrounds } from '../data/expressions.ts'
import { OUTFITS, type OutfitId } from '../data/characters.ts'
import { BACKGROUNDS } from '../engine/background.ts'
import { DEFAULT_LIGHT, type Frame, type LightSettings } from '../engine/types.ts'
import { Viewer } from '../engine/Viewer.ts'
import { RuntimeSlot } from '../runtime/RuntimeContext.tsx'
import { Icon } from './Icon.tsx'
import type { Overlay } from './Playground.tsx'
import { Range } from './Range.tsx'

/**
 * Creates a standalone Viewer on mount and disposes it on unmount (Strict Mode and HMR safe).
 * The studio pages share one viewer through RuntimeSlot; this host remains for isolated use and tests.
 */
export function ViewerHost({ forceCpu, onViewer, onStartError }: { forceCpu: boolean; onViewer(v: Viewer | null): void; onStartError(msg: string): void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    let viewer: Viewer | null = null
    try {
      viewer = new Viewer({ container: host, forceCpu })
      onViewer(viewer)
    } catch (error) {
      console.error(error)
      onStartError(error instanceof Error ? error.message : String(error))
    }
    return () => {
      onViewer(null)
      viewer?.dispose()
    }
  }, [forceCpu, onViewer, onStartError])
  return <div className="viewHost" ref={ref} />
}

export interface StageProps {
  room: boolean
  canRoom: boolean
  toggleRoom():void
  portrait:boolean
  togglePortrait():void
  startError: string
  viewer: Viewer | null
  busy: boolean
  outfitLabel: string
  modelKey: string
  localFile: File | null
  popover: 'wardrobe' | 'scene' | null
  setPopover(p: 'wardrobe' | 'scene' | null): void
  expanded: boolean
  setExpanded(fn: (e: boolean) => boolean): void
  frame: Frame
  chooseFrame(f: Frame): void
  light: LightSettings
  setLight(s: Partial<LightSettings>): void
  overlay: Overlay
  chooseOutfit(id: OutfitId): void
  chooseLocal(): void
}

const FRAME_LABELS: [Frame, string][] = [['face', 'Face'], ['bust', 'Bust'], ['body', 'Full body']]

export function Stage(p: StageProps) {
  const toggle = (which: 'wardrobe' | 'scene') => p.setPopover(p.popover === which ? null : which)
  const overlayTitle = p.startError ? 'Unable to start viewer' : p.overlay.title
  const overlayDetail = p.startError || p.overlay.detail
  return (
    <section id="stage" aria-label="3D viewport" className={(p.expanded ? 'expanded ' : '') + (p.room ? 'lavender ' : '') + (p.portrait ? 'portrait' : '')}>
      <RuntimeSlot />
      <div className="dressTop">
        <button className="floating" id="outfit" aria-expanded={p.popover === 'wardrobe'} title="Choose outfit" disabled={p.busy} onClick={() => toggle('wardrobe')}>
          <Icon name="shirt" />
          <b id="outfitLabel">{p.outfitLabel}</b>
          <i>
            <Icon name="down" />
          </i>
        </button>
        <div className="popover" hidden={p.popover !== 'wardrobe'} id="wardrobe">
          {p.modelKey
            ? OUTFITS.map((o) => (
                <button key={o.id} type="button" className={p.modelKey === o.id ? 'on' : ''} onClick={() => p.chooseOutfit(o.id)}>
                  <Icon name="shirt" />
                  {o.label}
                  {p.modelKey === o.id ? <Icon name="check" /> : null}
                </button>
              ))
            : null}
          {p.localFile ? (
            <button type="button" className={p.modelKey === 'local' ? 'on' : ''} onClick={p.chooseLocal}>
              <Icon name="bust" />
              {p.localFile.name}
            </button>
          ) : null}
        </div>
      </div>
      <div className="sceneTop">
        {p.canRoom && <button id="studio" className="floating" title={p.room?'Return to the plain stage':'Sit at the desk in Lavender Hour'} aria-pressed={p.room} onClick={p.toggleRoom}>{p.room?'Lavender Hour':'3D room'}</button>}
        {p.room && <button id="vertical" className="floating" title="Portrait preview" aria-pressed={p.portrait} onClick={p.togglePortrait}>9:16</button>}
        <button id="light" className="floating" aria-expanded={p.popover === 'scene'} title="Lighting and background" onClick={() => toggle('scene')}>
          <Icon name="sun" />
        </button>
        <button id="full" className="floating" title={p.expanded ? 'Restore layout' : 'Expand viewport'} onClick={() => p.setExpanded((e) => !e)}>
          <Icon name={p.expanded ? 'shrink' : 'expand'} />
        </button>
      </div>
      <section className="popover" id="scene" hidden={p.popover !== 'scene'}>
        <div className="row">
          <strong>Scene</strong>
          <button id="resetLight" title="Reset scene" onClick={() => p.setLight({ ...DEFAULT_LIGHT })}>
            <Icon name="undo" />
          </button>
        </div>
        {p.room ? <p>Room lighting is baked. Adjust the light on Airina below.</p> : <><div className="smallTitle">Background</div>
        <div id="swatches">
          {BACKGROUNDS.map(([a, b], i) => (
            <button
              key={i}
              type="button"
              className={p.light.theme === i ? 'on' : ''}
              title={backgrounds[i]}
              style={{ background: 'linear-gradient(135deg,' + a + ',' + b + ')' }}
              onClick={() => p.setLight({ theme: i })}
            />
          ))}
        </div>
        </>}
        <div id="lighting">
          <Range name="Brightness" value={p.light.brightness} onChange={(v) => p.setLight({ brightness: v })} min={30} max={160} step={1} reset={100} fmt={(x) => x + '%'} />
          <Range name="Light angle" value={p.light.angle} onChange={(v) => p.setLight({ angle: v })} min={-140} max={140} step={1} reset={-30} fmt={(x) => x + '°'} />
        </div>
      </section>
      <div className="bottom">
        <div className="dock">
          {FRAME_LABELS.map(([f, label]) => (
            <button key={f} className={p.frame === f ? 'on' : ''} data-frame={f} onClick={() => p.chooseFrame(f)}>
              <Icon name={f} />
              {p.room ? ({face:'Close',bust:'Live',body:'Room'}[f]) : label}
            </button>
          ))}
          <span className="divider"></span>
          <button id="out" title="Zoom out" onClick={() => p.viewer?.zoom(1.18)}>
            <Icon name="minus" />
          </button>
          <button id="in" title="Zoom in" onClick={() => p.viewer?.zoom(1 / 1.18)}>
            <Icon name="plus" />
          </button>
          <button id="reframe" title="Reset camera" onClick={() => p.viewer?.reframe()}>
            <Icon name="reset" />
          </button>
        </div>
      </div>
      <div id="loading" role="status" hidden={!p.startError && !p.overlay.visible}>
        <img src={gem} alt="" />
        <b>{overlayTitle}</b>
        <span id="detail">{overlayDetail}</span>
        <button className="btn white" hidden={!p.overlay.retry} id="retry" onClick={() => p.overlay.retry?.()}>
          Try again
        </button>
      </div>
    </section>
  )
}
