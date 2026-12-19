// Motion Lab: Living Idle controls, profiles and JSON import/export.
import { useRef, type ChangeEvent } from 'react'
import { IDLE_PROFILES, type IdleProfileId } from '../data/motions/idle.ts'
import type { IdleConfig } from '../engine/motion/types.ts'
import { Icon } from './Icon.tsx'
import { Range } from './Range.tsx'

export interface IdleState {
  enabled: boolean
  paused: boolean
  profile: IdleProfileId | 'custom'
  config: IdleConfig
}

const pct = (v: number) => Math.round(v * 100) + '%'
type Category = 'breathing' | 'sway' | 'head' | 'arms' | 'hands'
const CATEGORIES: [Category, string][] = [
  ['breathing', 'Breathing'],
  ['sway', 'Body sway'],
  ['head', 'Head movement'],
  ['arms', 'Shoulders & arms'],
  ['hands', 'Hands & fingers'],
]

export function MotionPanel(p: {
  hidden: boolean
  idle: IdleState
  auto: boolean
  canBlink: boolean
  setEnabled(on: boolean): void
  setPaused(on: boolean): void
  reset(): void
  setProfile(id: IdleProfileId): void
  edit(fn: (c: IdleConfig) => IdleConfig): void
  setAuto(on: boolean): void
  onImport(e: ChangeEvent<HTMLInputElement>): void
  onExport(): void
}) {
  const input = useRef<HTMLInputElement>(null)
  const { idle } = p
  const c = idle.config
  const status = !idle.enabled ? 'Off' : idle.paused ? 'Paused' : 'Running'
  return (
    <section id="motion" hidden={p.hidden}>
      <div className="row">
        <h2>Living Idle</h2>
        <span className="muted">{status}</span>
      </div>
      <label className="toggle">
        <span>Living Idle</span>
        <input id="idleOn" type="checkbox" checked={idle.enabled} onChange={(e) => p.setEnabled(e.target.checked)} />
        <i></i>
      </label>
      <div className="row" id="idleProfile">
        <span>Profile</span>
        <select aria-label="Idle profile" value={idle.profile} onChange={(e) => p.setProfile(e.target.value as IdleProfileId)}>
          {Object.entries(IDLE_PROFILES).map(([id, prof]) => (
            <option key={id} value={id}>
              {prof.label}
            </option>
          ))}
          {idle.profile === 'custom' ? <option value="custom">Custom</option> : null}
        </select>
      </div>
      <div className="fileActions">
        <button className="btn white" id="idlePause" disabled={!idle.enabled} onClick={() => p.setPaused(!idle.paused)}>
          <Icon name={idle.paused ? 'play' : 'pause'} />
          {idle.paused ? 'Resume' : 'Pause'}
        </button>
        <button className="btn white" id="idleReset" onClick={p.reset}>
          <Icon name="reset" />
          Reset
        </button>
      </div>
      <Range name="Motion speed" value={c.speed} min={0.25} max={2} step={0.05} reset={1} fmt={(v) => v.toFixed(2) + '×'} onChange={(v) => p.edit((x) => ({ ...x, speed: v }))} />
      <Range name="Overall intensity" value={c.intensity} max={1.5} reset={1} fmt={pct} onChange={(v) => p.edit((x) => ({ ...x, intensity: v }))} />
      {CATEGORIES.map(([k, label]) => (
        <Range key={k} name={label} value={c[k].intensity} max={2} reset={1} fmt={pct} onChange={(v) => p.edit((x) => ({ ...x, [k]: { ...x[k], intensity: v } }))} />
      ))}
      <label className="toggle">
        <span>Automatic gaze</span>
        <input id="idleGaze" type="checkbox" checked={c.gaze.auto} onChange={(e) => p.edit((x) => ({ ...x, gaze: { ...x.gaze, auto: e.target.checked } }))} />
        <i></i>
      </label>
      <label className="toggle">
        <span>Automatic blinking</span>
        <input id="idleBlink" type="checkbox" checked={p.auto} disabled={!p.canBlink} onChange={(e) => p.setAuto(e.target.checked)} />
        <i></i>
      </label>
      <label className="toggle">
        <span>Spring bone physics</span>
        <input id="idleSprings" type="checkbox" checked={c.physics.springs} onChange={(e) => p.edit((x) => ({ ...x, physics: { springs: e.target.checked } }))} />
        <i></i>
      </label>
      <div className="fileActions">
        <button className="btn white" id="idleImport" onClick={() => input.current?.click()}>
          <Icon name="upload" />
          Import JSON
        </button>
        <input type="file" accept=".json" hidden ref={input} onChange={p.onImport} />
        <button className="btn white" id="idleExport" onClick={p.onExport}>
          <Icon name="download" />
          Export JSON
        </button>
      </div>
      <p id="motionInfo" className="helpText">
        Off by default. Manual gaze and camera tracking take priority over automatic glances. Settings are kept in this browser; export JSON to share a profile.
      </p>
    </section>
  )
}
