// Lip Sync tab: local audio player, lip sync tuning and a live monitor.
// Per-frame values stay in the engine. This panel polls at ~12 Hz only while visible, writes the
// meters straight to the DOM and re-renders itself (not the Playground) for the timeline.
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { LIP_SYNC_DEFAULTS, LIP_SYNC_RANGES, saveLipSync, type LipSyncSlider } from '../data/lipsync.ts'
import type { AudioPlayer, AudioPlayerState } from '../engine/audio/AudioPlayer.ts'
import type { LipSyncController } from '../engine/audio/LipSyncController.ts'
import type { LipSyncConfig } from '../engine/audio/types.ts'
import { Icon } from './Icon.tsx'
import { Range } from './Range.tsx'

const MOUTH_LABELS = ['A', 'E', 'I', 'O', 'U'] as const
const ACCEPT = 'audio/*,.wav,.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm'
/** RMS shown at the right end of the Audio Level meter. */
const LEVEL_SCALE = 0.3
const time = (s: number) => {
  const m = Math.floor(s / 60)
  return m + ':' + (s - m * 60).toFixed(1).padStart(4, '0')
}
const pct = (v: number) => Math.round(v * 100) + '%'

export function LipSyncPanel(p: { hidden: boolean; player: AudioPlayer | null; lipSync: LipSyncController | null; notify(s: string): void }) {
  const { player, lipSync } = p
  const [st, setSt] = useState<AudioPlayerState>({ name: '', loaded: false, playing: false, duration: 0, loop: false, volume: 1 })
  const [now, setNow] = useState(0)
  const [enabled, setEnabledState] = useState(true)
  const [config, setConfigState] = useState<LipSyncConfig>(() => lipSync?.config ?? { ...LIP_SYNC_DEFAULTS })
  const input = useRef<HTMLInputElement>(null)
  const levelBar = useRef<HTMLElement>(null)
  const levelOut = useRef<HTMLOutputElement>(null)
  const mouthBar = useRef<HTMLElement>(null)
  const vowelBars = useRef<(HTMLElement | null)[]>([])
  const mouthOut = useRef<HTMLOutputElement>(null)

  useEffect(() => player?.onChange(setSt), [player])
  useEffect(() => {
    if (!lipSync) return
    setConfigState({ ...lipSync.config })
    setEnabledState(lipSync.enabled)
  }, [lipSync])

  // Timeline + meters at ~12 Hz while the tab is visible.
  useEffect(() => {
    if (p.hidden || !player || !lipSync) return
    const id = setInterval(() => {
      setNow(player.time)
      const level = lipSync.level, mouth = lipSync.mouth
      if (levelBar.current) levelBar.current.style.width = Math.min(100, (100 * level) / LEVEL_SCALE) + '%'
      if (levelOut.current) levelOut.current.textContent = level.toFixed(3) + ' RMS'
      if (mouthBar.current) mouthBar.current.style.width = 100 * mouth + '%'
      if (mouthOut.current) mouthOut.current.textContent = pct(mouth)
      const shape = lipSync.shape
      for (let i = 0; i < shape.length; i++) {
        const bar = vowelBars.current[i]
        if (bar) bar.style.width = pct(mouth * shape[i]!)
      }
    }, 80)
    return () => clearInterval(id)
  }, [p.hidden, player, lipSync])

  const setConfig = (patch: Partial<LipSyncConfig>) => {
    if (!lipSync) return
    const next = { ...config, ...patch }
    if (next.fullOpen <= next.gate + 0.005) next.fullOpen = Math.min(LIP_SYNC_RANGES.fullOpen[1], next.gate + 0.005)
    lipSync.config = next
    setConfigState(next)
    saveLipSync(next)
  }
  const setEnabled = (on: boolean) => {
    if (lipSync) lipSync.enabled = on
    setEnabledState(on)
  }
  const run = (fn: () => Promise<void> | void) => {
    Promise.resolve()
      .then(fn)
      .catch((e: unknown) => p.notify(e instanceof Error ? e.message : String(e)))
  }
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f || !player) return
    run(async () => {
      try {
        await player.load(f)
      } catch (err) {
        throw Error('Could not load ' + f.name + '. ' + (err instanceof Error ? err.message : ''))
      }
      lipSync?.reset()
      setEnabled(true) // lip sync is on by default for new audio
      setNow(0)
    })
  }

  const r = (k: LipSyncSlider) => ({ min: LIP_SYNC_RANGES[k][0], max: LIP_SYNC_RANGES[k][1], step: LIP_SYNC_RANGES[k][2], reset: LIP_SYNC_DEFAULTS[k] })
  const levelMark = (v: number) => Math.min(100, (100 * v) / LEVEL_SCALE) + '%'
  return (
    <section id="lipsync" hidden={p.hidden}>
      <div className="row">
        <h2>Audio player</h2>
        <span className="muted">{!st.loaded ? 'No audio' : st.playing ? 'Playing' : 'Ready'}</span>
      </div>
      <div className="fileActions">
        <button className="btn white" id="audioUpload" disabled={!player} onClick={() => input.current?.click()}>
          <Icon name="upload" />
          {st.loaded ? 'Replace audio' : 'Upload audio'}
        </button>
        <button className="btn white" id="audioRemove" disabled={!st.loaded} onClick={() => { player?.remove(); lipSync?.reset(); setNow(0) }}>
          <Icon name="remove" />
          Remove
        </button>
        <input type="file" accept={ACCEPT} hidden ref={input} onChange={onFile} />
      </div>
      <p className="helpText" id="audioName">{st.loaded ? st.name : 'WAV, MP3, M4A or OGG (if the browser supports it). Played locally, never uploaded or saved.'}</p>
      <div className="fileActions">
        <button className="btn white" id="audioPlay" disabled={!st.loaded} onClick={() => run(() => (st.playing ? player?.pause() : player?.play()))}>
          <Icon name={st.playing ? 'pause' : 'play'} />
          {st.playing ? 'Pause' : 'Play'}
        </button>
        <button className="btn white" id="audioStop" disabled={!st.loaded} onClick={() => { player?.stop(); setNow(0) }}>
          <Icon name="stop" />
          Stop
        </button>
        <button className="btn white" id="audioReplay" disabled={!st.loaded} onClick={() => run(() => player?.replay())}>
          <Icon name="reset" />
          Replay
        </button>
      </div>
      <Range
        name="Timeline"
        value={now}
        max={Math.max(0.01, st.duration)}
        step={0.01}
        disabled={!st.loaded}
        fmt={(v) => time(v) + ' / ' + time(st.duration)}
        onChange={(v) => { player?.seek(v); setNow(v) }}
      />
      <Range name="Volume" value={st.volume} reset={1} fmt={pct} onChange={(v) => player?.setVolume(v)} note=" speakers only" />
      <label className="toggle">
        <span>Loop</span>
        <input id="audioLoop" type="checkbox" checked={st.loop} onChange={(e) => player?.setLoop(e.target.checked)} />
        <i></i>
      </label>

      <div className="row lipHead">
        <h2>Lip sync settings</h2>
        <span className="muted">{enabled ? 'On' : 'Off'}</span>
      </div>
      <label className="toggle">
        <span>Enable lip sync</span>
        <input id="lipOn" type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <i></i>
      </label>
      <div className="lipModes" role="group" aria-label="Lip sync mode">
        <button id="lipV1" aria-pressed={config.mode !== 'vowels'} onClick={() => setConfig({ mode: 'volume' })}>
          V1 · Volume
        </button>
        <button id="lipV2" aria-pressed={config.mode === 'vowels'} onClick={() => setConfig({ mode: 'vowels' })}>
          V2 · Vowels
        </button>
      </div>
      <p className="helpText" id="lipModeHint">
        {config.mode === 'vowels' ? 'Estimates vowel shapes from the sound.' : 'Opens the A shape with the volume of the voice.'}
      </p>
      <div className="lipVowels" role="group" aria-label="Live mouth shapes">
        {MOUTH_LABELS.map((label, i) => (
          <div key={label}>
            <span>{label}</span>
            <div className="meterTrack">
              <i ref={(el) => { vowelBars.current[i] = el }}></i>
            </div>
          </div>
        ))}
      </div>
      <Range name="Sensitivity" value={config.sensitivity} {...r('sensitivity')} fmt={(v) => v.toFixed(2) + '×'} onChange={(v) => setConfig({ sensitivity: v })} />
      <Range name="Noise gate" value={config.gate} {...r('gate')} fmt={(v) => v.toFixed(3) + ' RMS'} onChange={(v) => setConfig({ gate: v })} />
      <Range name="Full opening at" value={config.fullOpen} {...r('fullOpen')} fmt={(v) => v.toFixed(3) + ' RMS'} onChange={(v) => setConfig({ fullOpen: v })} />
      <Range name="Maximum mouth opening" value={config.maxOpen} {...r('maxOpen')} fmt={pct} onChange={(v) => setConfig({ maxOpen: v })} />
      <Range name="Attack" value={config.attack} {...r('attack')} fmt={(v) => Math.round(v) + ' ms'} onChange={(v) => setConfig({ attack: v })} />
      <Range name="Release" value={config.release} {...r('release')} fmt={(v) => Math.round(v) + ' ms'} onChange={(v) => setConfig({ release: v })} />
      <div className="fileActions">
        <button className="btn white" id="lipDefaults" onClick={() => setConfig({ ...LIP_SYNC_DEFAULTS })}>
          <Icon name="undo" />
          Reset to defaults
        </button>
      </div>

      <div className="row lipHead">
        <h2>Live monitor</h2>
      </div>
      <div className="meter">
        <div className="row">
          <span className="name">Audio level</span>
          <output ref={levelOut}>0.000 RMS</output>
        </div>
        <div className="meterTrack">
          <i ref={levelBar}></i>
          <b className="mark" style={{ left: levelMark(config.gate) }} title="Noise gate"></b>
          <b className="mark full" style={{ left: levelMark(config.gate + (config.fullOpen - config.gate) / config.sensitivity) }} title="Full opening"></b>
        </div>
      </div>
      <div className="meter">
        <div className="row">
          <span className="name">Mouth opening</span>
          <output ref={mouthOut}>0%</output>
        </div>
        <div className="meterTrack mouth">
          <i ref={mouthBar}></i>
          <b className="mark full" style={{ left: 100 * config.maxOpen + '%' }} title="Maximum opening"></b>
        </div>
      </div>
      <p className="helpText" id="lipHelp">
        Markers show the noise gate, full opening level and maximum opening. Switch modes during playback to compare. Both modes keep your expression and body animation.
      </p>
    </section>
  )
}
