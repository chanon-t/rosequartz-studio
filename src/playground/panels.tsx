// Expression Lab panels: Presets, Morphs, Gaze and Saved.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react'
import { blinkControls, category, extra, label, mixes, presets, vowelControls, type ExtraId } from '../data/expressions.ts'
import type { SavedPreset } from '../data/presetStore.ts'
import { scaled, zero, type ExpressionName, type Gaze, type Weights } from '../engine/expressions.ts'
import type { LoadedModel } from '../engine/types.ts'
import type { Viewer } from '../engine/Viewer.ts'
import { Icon, type IconName } from './Icon.tsx'
import type { LabAction, LabState } from './labState.ts'
import { Range } from './Range.tsx'

export type Panel = 'presets' | 'morphs' | 'gaze' | 'motion' | 'animation' | 'lipsync' | 'behavior' | 'saved'

interface Card {
  id: string
  name: string
  weights: Weights
  gaze: Gaze
}

// ---------------------------------------------------------------- Presets

export function PresetsPanel(p: {
  hidden: boolean
  viewer: Viewer | null
  info: LoadedModel | null
  modelRev: number
  lab: LabState
  cardSet: 'vrm' | 'studio'
  setCardSet(s: 'vrm' | 'studio'): void
  valid(k: string): boolean
  kf(name: ExpressionName): string
  choose(id: string, w: Weights, g?: Gaze): void
  edit(k: string, v: number, quick?: boolean): void
  dispatch(a: LabAction): void
}) {
  const rose = !!p.info?.rose
  const { kf, valid, viewer, info, modelRev } = p
  const cards: Card[] = useMemo(
    () =>
      !info
        ? []
        : p.cardSet === 'studio' && rose
          ? mixes.map((m, i) => ({ ...m, id: 'mix-' + i }))
          : Object.entries(presets).map(([key, name]) => ({
              id: key,
              name,
              weights: key === 'neutral' ? {} : { [kf(key as ExpressionName)]: 1 },
              gaze: [0, 0] as Gaze,
            })),
    // kf depends on rose only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [info, p.cardSet, rose],
  )
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  useLayoutEffect(() => {
    if (!viewer || !info || viewer.isDisposed) return
    const next: Record<string, string> = {}
    for (const c of cards) if (Object.keys(c.weights).every(valid)) next[c.id] = viewer.thumbnail(c.id, c.weights, c.gaze)
    setThumbs(next)
  }, [viewer, info, cards, modelRev, valid])

  const { lab } = p
  const quick = (title: string, sym: IconName, items: readonly ExtraId[]) => (
    <details>
      <summary>
        <Icon name={sym} />
        {title}
        <Icon name="down" />
      </summary>
      {items.map((k) => (
        <QuickRange key={k} k={k} lab={lab} kf={kf} valid={valid} edit={p.edit} />
      ))}
    </details>
  )

  return (
    <section id="presets" hidden={p.hidden}>
      <div className="row">
        <h2>Expressions</h2>
        <select id="set" aria-label="Expression collection" value={p.cardSet} disabled={!!info && !rose} onChange={(e) => p.setCardSet(e.target.value as 'vrm' | 'studio')}>
          <option value="vrm">VRM presets</option>
          <option value="studio">Studio mixes</option>
        </select>
      </div>
      <div id="cards" className="cards">
        {cards.map((c) => {
          const disabled = !Object.keys(c.weights).every(valid)
          const on = c.id === lab.selected
          return (
            <button key={c.id} type="button" className={'card' + (on ? ' on' : '')} data-key={c.id} aria-pressed={on} disabled={disabled} onClick={() => p.choose(c.id, c.weights, c.gaze)}>
              <span className="thumb">
                {disabled ? <Icon name="face" /> : thumbs[c.id] ? <img alt="" src={thumbs[c.id]} /> : null}
                <i className="tick">
                  <Icon name="check" />
                </i>
              </span>
              <span>{c.name}</span>
            </button>
          )
        })}
      </div>
      <div id="mix">
        {info ? (
          <>
            <Range name="Intensity" value={lab.intensity} onChange={(v) => p.dispatch({ type: 'intensity', value: v })} reset={1} />
            <Range name="Smile opening" value={lab.opening} hidden={!(rose && (lab.weights.Fcl_ALL_Joy ?? 0) > 0)} onChange={(v) => p.dispatch({ type: 'opening', value: v })} reset={1} />
            <Range name="Transition" value={lab.fade} onChange={(v) => p.dispatch({ type: 'fade', value: v })} max={2000} step={50} reset={350} fmt={(v) => (v / 1000).toFixed(2) + ' s'} />
          </>
        ) : null}
      </div>
      <div id="quick">
        {info ? (
          <>
            {quick('Blink & wink', 'eye', blinkControls)}
            {quick('Mouth shapes', 'lips', vowelControls)}
          </>
        ) : null}
      </div>
    </section>
  )
}

function QuickRange({ k, lab, kf, valid, edit }: { k: ExtraId; lab: LabState; kf(n: ExpressionName): string; valid(k: string): boolean; edit(k: string, v: number, quick?: boolean): void }) {
  const key = kf(k)
  const ok = valid(key)
  return <Range name={extra[k]} value={lab.weights[key] || 0} onChange={(v) => edit(key, v, true)} disabled={!ok} note={ok ? '' : 'Unavailable'} />
}

// ---------------------------------------------------------------- Morphs

export function MorphsPanel(p: {
  hidden: boolean
  info: LoadedModel | null
  lab: LabState
  group: string
  setGroup(g: string): void
  search: string
  setSearch(s: string): void
  edit(k: string, v: number): void
  onIntensity(): void
  onSplit(): void
  onClear(): void
}) {
  const names = p.info?.names ?? []
  const rose = !!p.info?.rose
  const { weights, intensity } = p.lab
  const filters = useMemo(() => ['All', ...new Set(names.map(category)), 'Active'], [names])
  const q = p.search.trim().toLowerCase()
  const entries = names.filter(
    (k) =>
      (p.group === 'All' || category(k) === p.group || (p.group === 'Active' && (weights[k] ?? 0) > 0)) &&
      (k + ' ' + category(k) + ' ' + label(k)).toLowerCase().includes(q),
  )
  const n = Object.values(weights).filter((v) => v > 0).length
  const parts = Object.keys(weights).some((k) => k.startsWith('Fcl_ALL_') && !zero.includes(k))
  return (
    <section id="morphs" hidden={p.hidden}>
      <div className="row">
        <h2>Morph targets</h2>
        <span id="num" className="muted">
          {p.info ? entries.length + ' / ' + names.length : ''}
        </span>
      </div>
      <label className="search">
        <i>
          <Icon name="search" />
        </i>
        <input type="search" id="search" placeholder="Search morphs" aria-label="Search morphs" value={p.search} onChange={(e) => p.setSearch(e.target.value)} />
      </label>
      <div id="filters" className="options">
        {p.info
          ? filters.map((k) => (
              <button key={k} type="button" data-group={k} className={p.group === k ? 'on' : ''} onClick={() => p.setGroup(k)}>
                {k}
              </button>
            ))
          : null}
      </div>
      <div className="row" id="morphInfo">
        {p.info ? (
          <>
            <span>
              {n + ' active · '}
              <button type="button" className="gain" title="Edit intensity" style={{ display: 'inline' }} onClick={p.onIntensity}>
                {Math.round(intensity * 100) + '% intensity'}
              </button>
            </span>
            {parts && rose ? (
              <button type="button" className="textBtn" onClick={p.onSplit}>
                <Icon name="split" />
                Split face
              </button>
            ) : n > 0 ? (
              <button type="button" className="textBtn" onClick={p.onClear}>
                <Icon name="undo" />
                Clear mix
              </button>
            ) : null}
          </>
        ) : null}
      </div>
      <div id="sliders">
        {!p.hidden &&
          entries.map((k) => {
            const inert = rose && zero.includes(k)
            return (
              <Range
                key={k}
                name={category(k) + ' · ' + label(k)}
                value={weights[k] || 0}
                onChange={(v) => p.edit(k, v)}
                tag={k}
                disabled={inert}
                note={inert ? 'Base pose' : ''}
              />
            )
          })}
        {!p.hidden && p.info && !entries.length ? (
          <div className="empty muted">{p.group === 'Active' ? 'No matching active morphs.' : 'No matching morphs.'}</div>
        ) : null}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Gaze

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }

export function GazePanel(p: {
  hidden: boolean
  info: LoadedModel | null
  lab: LabState
  auto: boolean
  valid(k: string): boolean
  kf(n: ExpressionName): string
  edit(k: string, v: number, quick?: boolean): void
  setGaze(x: number, y: number): void
  setTrack(on: boolean): void
  setAuto(on: boolean): void
}) {
  const pad = useRef<HTMLDivElement>(null)
  const { gaze, track } = p.lab
  const lookAt = !!p.info?.hasLookAt
  const drag = (e: RPointerEvent<HTMLDivElement>) => {
    const b = pad.current!.getBoundingClientRect()
    p.setGaze(((e.clientX - b.left) / b.width - 0.5) / 0.46, ((e.clientY - b.top) / b.height - 0.5) / 0.44)
  }
  const fmt = (i: number) => (v: number) => Math.round(Math.abs(v) * 100) + '% ' + (v === 0 ? '' : i === 0 ? (v < 0 ? 'L' : 'R') : v < 0 ? 'Up' : 'Down')
  return (
    <section id="gaze" hidden={p.hidden}>
      <div className="row">
        <h2>Eye direction</h2>
        <button className="textBtn" id="center" onClick={() => p.setGaze(0, 0)}>
          <Icon name="focus" />
          Center
        </button>
      </div>
      <div
        id="pad"
        ref={pad}
        role="group"
        aria-label="Eye direction control"
        tabIndex={0}
        hidden={!!p.info && !lookAt}
        title={track ? 'Drag to switch to manual gaze' : 'Drag for eye direction'}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e)
        }}
        onKeyDown={(e) => {
          const d = ARROWS[e.key]
          if (d) {
            e.preventDefault()
            p.setGaze(gaze[0] + d[0], gaze[1] + d[1])
          }
        }}
      >
        <div id="dot" style={{ left: 50 + gaze[0] * 46 + '%', top: 50 + gaze[1] * 44 + '%', opacity: track ? 0.35 : 1 }}></div>
        <span>Up</span>
        <span>Right</span>
        <span>Down</span>
        <span>Left</span>
      </div>
      <div id="directions">
        {p.info
          ? (['Horizontal', 'Vertical'] as const).map((n, i) => (
              <Range key={n} name={n} value={gaze[i]!} min={-1} disabled={!lookAt} fmt={fmt(i)} onChange={(v) => p.setGaze(i === 0 ? v : gaze[0], i === 1 ? v : gaze[1])} />
            ))
          : null}
      </div>
      <label className="toggle">
        <span>Look at camera</span>
        <input id="track" type="checkbox" checked={track} disabled={!!p.info && !lookAt} onChange={(e) => p.setTrack(e.target.checked)} />
        <i></i>
      </label>
      <label className="toggle">
        <span>Auto blink</span>
        <input id="auto" type="checkbox" checked={p.auto} disabled={!!p.info && !p.valid(p.kf('blink'))} onChange={(e) => p.setAuto(e.target.checked)} />
        <i></i>
      </label>
      <div id="eyelids">
        {p.info ? blinkControls.map((k) => <QuickRange key={k} k={k} lab={p.lab} kf={p.kf} valid={p.valid} edit={p.edit} />) : null}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Saved

export function SavedPanel(p: {
  hidden: boolean
  viewer: Viewer | null
  modelRev: number
  saved: SavedPreset[]
  currentSaved: string
  storeWarning: boolean
  scrollRoot: RefObject<HTMLDivElement | null>
  onApply(item: SavedPreset): void
  onRename(item: SavedPreset): void
  onDelete(item: SavedPreset): void
  onImport(): void
  onExport(): void
  jsonInput: ReactNode
}) {
  return (
    <section id="saved" hidden={p.hidden}>
      <div className="row">
        <h2>Saved expressions</h2>
        <span id="savedCount" className="muted">
          {p.saved.length + ' saved'}
        </span>
      </div>
      <div id="collection">
        {!p.saved.length ? (
          <div className="empty">
            <Icon name="bookmark" />
            <p>No saved expressions</p>
            <div className="muted">Choose a preset or mix a face, then tap Save preset.</div>
          </div>
        ) : null}
        {!p.hidden &&
          [...p.saved].reverse().map((item) => (
            <SavedItem
              key={p.modelRev + ':' + JSON.stringify(item)}
              item={item}
              viewer={p.viewer}
              active={p.currentSaved === item.name}
              scrollRoot={p.scrollRoot}
              onApply={p.onApply}
              onRename={p.onRename}
              onDelete={p.onDelete}
            />
          ))}
      </div>
      <div className="fileActions">
        <button className="btn white" id="import" onClick={p.onImport}>
          <Icon name="upload" />
          Import JSON
        </button>
        {p.jsonInput}
        <button className="btn white" id="export" disabled={!p.saved.length} onClick={p.onExport}>
          <Icon name="download" />
          Export JSON
        </button>
      </div>
      <p id="storeInfo">
        {p.storeWarning
          ? 'Browser storage unavailable. Export JSON before closing this tab.'
          : 'Presets are stored in this browser. Export a copy to use them on another device.'}
      </p>
    </section>
  )
}

function SavedItem(p: {
  item: SavedPreset
  viewer: Viewer | null
  active: boolean
  scrollRoot: RefObject<HTMLDivElement | null>
  onApply(item: SavedPreset): void
  onRename(item: SavedPreset): void
  onDelete(item: SavedPreset): void
}) {
  const img = useRef<HTMLImageElement>(null)
  const [src, setSrc] = useState<string>()
  const { item, viewer } = p
  // Render the thumbnail lazily when the row scrolls into view.
  useEffect(() => {
    const el = img.current
    if (!el || !viewer) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !viewer.isDisposed) {
          setSrc(viewer.thumbnail('saved:' + JSON.stringify(item), scaled(item.weights, item.intensity), item.gaze, item.opening))
          io.disconnect()
        }
      },
      { root: p.scrollRoot.current },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [item, viewer, p.scrollRoot])
  return (
    <div className="item">
      <button type="button" className="apply" style={p.active ? { color: 'var(--primary)' } : undefined} onClick={() => p.onApply(item)}>
        <img ref={img} alt="" loading="lazy" src={src} />
        {item.name}
      </button>
      <button type="button" className="iconBtn" title={'Rename ' + item.name} onClick={() => p.onRename(item)}>
        <Icon name="edit" />
      </button>
      <button type="button" className="iconBtn" title={'Delete ' + item.name} onClick={() => p.onDelete(item)}>
        <Icon name="remove" />
      </button>
    </div>
  )
}
