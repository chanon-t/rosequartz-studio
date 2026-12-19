// Animation Lab: library, search/filter, transport, timeline, VRMA import.
import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { LibraryEntry } from '../data/animations/index.ts'
import type { AnimationState } from '../engine/animation/types.ts'
import { Icon } from './Icon.tsx'
import { Range } from './Range.tsx'

const BADGE: Record<string, string> = { template: 'Template · not animated yet', diagnostic: 'Diagnostic', ready: '' }
const secs = (v: number) => (v > 0 ? v.toFixed(2) + ' s' : '—')

export function AnimationPanel(p: {
  hidden: boolean
  entries: LibraryEntry[]
  selected: LibraryEntry | null
  select(id: string): void
  state: AnimationState
  loop: boolean
  speed: number
  busy: boolean
  seated: boolean
  onSeated?: (on: boolean) => void
  onPlayPause(): void
  onStop(): void
  onReplay(): void
  onSeek(t: number): void
  onSpeed(v: number): void
  onLoop(on: boolean): void
  onResetPose(): void
  onImport(e: ChangeEvent<HTMLInputElement>): void
  onDelete(e: LibraryEntry): void
}) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const input = useRef<HTMLInputElement>(null)
  const groups = useMemo(() => ['All', ...new Set(p.entries.map((e) => e.meta.category))], [p.entries])
  const q = query.trim().toLowerCase()
  const list = p.entries.filter(
    (e) =>
      (group === 'All' || e.meta.category === group) &&
      [e.meta.name, e.meta.id, e.meta.category, e.meta.description, ...e.meta.tags].join(' ').toLowerCase().includes(q),
  )
  const sel = p.selected
  const mine = !!sel && p.state.id === sel.meta.id && p.state.active
  const duration = mine ? p.state.duration : sel?.meta.duration || 0
  const time = mine ? p.state.time : 0
  const playing = mine && p.state.playing
  const canPlay = !!sel?.playable && !p.busy
  return (
    <section id="animation" hidden={p.hidden}>
      <div className="row">
        <h2>Animation library</h2>
        <span className="muted">{p.entries.length + ' animations'}</span>
      </div>
      {p.onSeated && (
        <label className="toggle" id="seatedControl">
          <span>Sitting Idle</span>
          <input id="animSeated" type="checkbox" checked={p.seated} disabled={p.busy}
            onChange={(e) => p.onSeated?.(e.target.checked)} />
          <i></i>
        </label>
      )}
      <label className="search">
        <i>
          <Icon name="search" />
        </i>
        <input type="search" placeholder="Search animations" aria-label="Search animations" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div id="animFilters" className="options">
        {groups.map((g) => (
          <button key={g} type="button" className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>
            {g}
          </button>
        ))}
      </div>
      <div id="animList">
        {list.map((e) => {
          const on = sel?.meta.id === e.meta.id
          const badge = e.error ? 'Invalid · ' + e.error : BADGE[e.meta.status]
          return (
            <div className="item" key={e.meta.id}>
              <button type="button" className="apply" style={on ? { color: 'var(--primary)' } : undefined} aria-pressed={on} onClick={() => p.select(e.meta.id)}>
                <span className="animName">
                  {e.meta.name}
                  <span className="animMeta">
                    {[e.meta.category, secs(e.meta.duration), e.origin === 'imported' ? 'Imported VRMA' : e.meta.source, badge].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
              {e.origin === 'imported' ? (
                <button type="button" className="iconBtn" title={'Delete ' + e.meta.name} onClick={() => p.onDelete(e)}>
                  <Icon name="remove" />
                </button>
              ) : null}
            </div>
          )
        })}
        {!list.length ? <div className="empty muted">No matching animations.</div> : null}
      </div>
      {sel ? (
        <p id="animInfo" className="helpText">
          <strong>{sel.meta.name}</strong> · {sel.meta.description}
        </p>
      ) : null}
      <div className="fileActions" id="transport">
        <button className="btn white" id="animPlay" disabled={!canPlay} onClick={p.onPlayPause}>
          <Icon name={playing ? 'pause' : 'play'} />
          {playing ? 'Pause' : mine && p.state.paused ? 'Resume' : 'Play'}
        </button>
        <button className="btn white" id="animStop" disabled={!p.state.active} onClick={p.onStop}>
          <Icon name="stop" />
          Stop
        </button>
        <button className="btn white" id="animReplay" disabled={!canPlay} onClick={p.onReplay}>
          <Icon name="reset" />
          Replay
        </button>
      </div>
      <Range
        name="Timeline"
        value={time}
        max={Math.max(0.01, duration)}
        step={0.01}
        disabled={!canPlay}
        fmt={(v) => v.toFixed(2) + ' / ' + duration.toFixed(2) + ' s'}
        onChange={p.onSeek}
      />
      <Range name="Playback speed" value={p.speed} min={0.1} max={2} step={0.05} reset={1} fmt={(v) => v.toFixed(2) + '×'} onChange={p.onSpeed} />
      <label className="toggle">
        <span>Loop</span>
        <input id="animLoop" type="checkbox" checked={p.loop} onChange={(e) => p.onLoop(e.target.checked)} />
        <i></i>
      </label>
      <div className="fileActions">
        <button className="btn white" id="animReset" onClick={p.onResetPose}>
          <Icon name="undo" />
          Reset pose
        </button>
        <button className="btn white" id="animImport" onClick={() => input.current?.click()}>
          <Icon name="upload" />
          Import VRMA
        </button>
        <input type="file" accept=".vrma,.glb" hidden ref={input} onChange={p.onImport} />
      </div>
      <p className="helpText" id="animHelp">
        Animations take over the bones they use; Living Idle keeps the rest and resumes afterwards. Expressions, blinking and gaze stay independent. Imported VRMA files are kept in this browser.
      </p>
    </section>
  )
}
