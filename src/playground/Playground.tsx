// Playground: the technical workspace (expressions, gaze, motion, animation, lip sync,
// behavior, presets). React owns UI state and user commands; the shared AvatarRuntime's
// framework-independent Viewer owns rendering and per-frame animation.
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { CHARACTER, DEFAULT_OUTFIT, outfitById, type OutfitId } from '../data/characters.ts'
import {
  exportJson,
  loadPresets,
  MAX_IMPORT_BYTES,
  mergeImported,
  nameTaken,
  parseImport,
  sanitize,
  storageKey,
  writePresets,
  type SavedPreset,
} from '../data/presetStore.ts'
import { fileSource } from '../engine/assets.ts'
import { keyFor, scaled, type ExpressionName, type Gaze, type Weights } from '../engine/expressions.ts'
import { DEFAULT_LIGHT, type Frame, type LightSettings, type LoadedModel, type ModelSource } from '../engine/types.ts'
import { StaleLoadError } from '../engine/Viewer.ts'
import { outfitSource } from '../runtime/AvatarRuntime.ts'
import { useRuntime, useRuntimeError } from '../runtime/RuntimeContext.tsx'
import { cloneIdle, exportIdleJson, IDLE_PROFILES, loadIdle, parseIdleJson, saveIdle, type IdleProfileId } from '../data/motions/idle.ts'
import type { IdleConfig } from '../engine/motion/types.ts'
import { HelpContent } from './HelpContent.tsx'
import { MotionPanel, type IdleState } from './MotionPanel.tsx'
import { AnimationPanel } from './AnimationPanel.tsx'
import { BehaviorController, BEHAVIOR_PRESETS, type BehaviorRequest } from '../engine/behavior/BehaviorController.ts'
import { BehaviorPanel } from './BehaviorPanel.tsx'
import type { ClipData } from '../engine/animation/types.ts'
import { LipSyncPanel } from './LipSyncPanel.tsx'
import { AudioPlayer } from '../engine/audio/AudioPlayer.ts'
import { LipSyncController } from '../engine/audio/LipSyncController.ts'
import { EXPRESSION_MOUTH, loadLipSync } from '../data/lipsync.ts'
import { BUILT_IN_ANIMATIONS, forget, type LibraryEntry } from '../data/animations/index.ts'
import { deleteImported, importVrma, listImported, loadPrefs, savePrefs } from '../data/animations/imported.ts'
import { needsStanding } from '../engine/animation/AnimationPlayer.ts'
import { IDLE_STATE, type AnimationState } from '../engine/animation/types.ts'
import { Icon } from './Icon.tsx'
import { labReducer, initialLab, viewerTarget, type LabAction, type LabState } from './labState.ts'
import { Modal, type DialogSpec } from './Modal.tsx'
import { GazePanel, MorphsPanel, PresetsPanel, SavedPanel, type Panel } from './panels.tsx'
import { Stage } from './Stage.tsx'
import { download } from './download.ts'

export interface ModelState {
  key: string
  info: LoadedModel | null
  title: string
}
export interface Overlay {
  visible: boolean
  title: string
  detail: string
  retry: (() => void) | null
}

const FRAMES: Frame[] = ['face', 'bust', 'body']

/** Does the current model have this morph (`Fcl_*`) or VRM expression (`@name`)? */
export function isValidKey(k: string, info: LoadedModel | null): boolean {
  if (!info) return false
  return k.startsWith('@') ? info.expressions.includes(k.slice(1)) : info.names.includes(k)
}

export function Playground() {
  // One shared Viewer for the whole studio; the Playground borrows it while mounted.
  const runtime = useRuntime()
  const viewer = runtime?.viewer ?? null
  const viewerRef = useRef(viewer)
  const startError = useRuntimeError()

  const [lab, setLab] = useState<LabState>(initialLab)
  const labRef = useRef<LabState>(initialLab)
  const [model, setModel] = useState<ModelState>({ key: '', info: null, title: '' })
  const modelRef = useRef(model)
  const [modelRev, setModelRev] = useState(0)
  const [localFile, setLocalFile] = useState<File | null>(null)
  const localFileRef = useRef<File | null>(null)
  const [busy, setBusyState] = useState(false)
  const busyRef = useRef(false)
  const loadSeq = useRef(0)
  const [overlay, setOverlay] = useState<Overlay>({ visible: true, title: 'Loading RoseQuartz…', detail: '', retry: null })

  const behaviorRef = useRef<BehaviorController | null>(null)
  const [panel, setPanel] = useState<Panel>('presets')
  const [cardSet, setCardSet] = useState<'vrm' | 'studio'>('vrm')
  const [group, setGroup] = useState('All')
  const [search, setSearch] = useState('')
  const [auto, setAutoState] = useState(false)
  const [saved, setSavedState] = useState<SavedPreset[]>([])
  const savedRef = useRef<SavedPreset[]>([])
  const storeKeyRef = useRef('')
  const [storeWarning, setStoreWarning] = useState(false)

  // Living Idle: OFF by default (approved static baseline); tuning persists in this browser.
  const [idle, setIdle] = useState<IdleState>(() => ({ enabled: false, paused: false, ...loadIdle() }))

  const [wantRoom,setWantRoom] = useState(true)
  const [portrait,setPortrait] = useState(false)
  const [seated, setSeated] = useState(false)
  const beforeSeat = useRef<Pick<IdleState, 'enabled' | 'paused'> | null>(null)
  const [frame, setFrameState] = useState<Frame>('face')
  const [light, setLightState] = useState<LightSettings>({ ...DEFAULT_LIGHT })
  const [popover, setPopover] = useState<'wardrobe' | 'scene' | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [dialog, setDialog] = useState<DialogSpec | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const modelInput = useRef<HTMLInputElement>(null)
  const jsonInput = useRef<HTMLInputElement>(null)

  const info = model.info
  const rose = info?.rose ?? false
  const valid = useCallback((k: string) => isValidKey(k, modelRef.current.info), [])
  const kf = (name: ExpressionName) => keyFor(name, rose)

  const setBusy = (b: boolean) => {
    busyRef.current = b
    setBusyState(b)
  }
  const setSaved = (list: SavedPreset[]) => {
    savedRef.current = list
    setSavedState(list)
  }

  const notify = useCallback((s: string) => {
    setToast(s)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2400)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  /** Send lab state to the viewer (instant or with the configured transition). */
  const pushLab = useCallback((s: LabState, smooth: boolean) => {
    const v = viewerRef.current
    if (!v) return
    v.opening = s.opening
    v.track = s.track
    const t = viewerTarget(s)
    v.target(t.weights, t.gaze, smooth ? s.fade : 0)
  }, [])

  const dispatch = useCallback(
    (a: LabAction) => {
      const r = labReducer(labRef.current, a)
      labRef.current = r.state
      setLab(r.state)
      if (r.push !== 'none') pushLab(r.state, r.push === 'smooth')
    },
    [pushLab],
  )

  const showTab = useCallback((next: Panel) => {
    if (next !== 'behavior') behaviorRef.current?.release()
    setPanel(next)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [])

  const writeStore = (list: SavedPreset[]) => {
    const ok = writePresets(storeKeyRef.current, list)
    if (!ok) setStoreWarning(true)
    return ok
  }

  const load = useCallback(
    async (source: ModelSource, file?: File): Promise<void> => {
      const v = viewerRef.current
      if (!v || !runtime || busyRef.current) return
      const token = ++loadSeq.current
      setBusy(true)
      setOverlay({ visible: true, title: 'Loading ' + source.label + '…', detail: '', retry: null })
      try {
        const cur = modelRef.current
        const keep = !!cur.key && cur.key !== 'local' && source.rose
        const loaded = await runtime.load(source)
        if (token !== loadSeq.current) return
        if (file) {
          localFileRef.current = file
          setLocalFile(file)
        }
        const title = loaded.title || (file ? file.name : CHARACTER.name)
        const next: ModelState = { key: loaded.key, info: loaded, title }
        modelRef.current = next
        setModel(next)
        setModelRev((r) => r + 1)
        if (!keep) {
          const r = labReducer(labRef.current, { type: 'resetModel' })
          labRef.current = r.state
          setLab(r.state)
          setCardSet('vrm')
          setSearch('')
          setGroup('All')
          storeKeyRef.current = storageKey(loaded.rose, title)
          setSaved(loadPresets(storeKeyRef.current))
          const canBlink = isValidKey(keyFor('blink', loaded.rose), loaded)
          v.auto = canBlink
          setAutoState(canBlink)
          showTab('presets')
        }
        pushLab(labRef.current, false)
        setOverlay((o) => ({ ...o, visible: false }))
      } catch (error) {
        if (error instanceof StaleLoadError || token !== loadSeq.current) return
        console.error(error)
        const msg = error instanceof Error ? error.message : String(error)
        if (modelRef.current.key) {
          setOverlay((o) => ({ ...o, visible: false }))
          notify('Could not open model. ' + msg)
        } else
          setOverlay({ visible: true, title: 'Could not load model', detail: msg, retry: () => void load(source, file) })
      } finally {
        if (token === loadSeq.current) setBusy(false)
      }
    },
    [notify, pushLab, showTab, runtime],
  )

  // Latest values for document-level listeners.
  const latest = useRef({ lab, cardSet, panel, expanded, light, frame, auto })
  latest.current = { lab, cardSet, panel, expanded, light, frame, auto }

  // On mount the shared viewer is reset to a neutral baseline, then gets this page's
  // scene settings and model (already-loaded outfits are reused, not re-parsed).
  useEffect(() => {
    viewerRef.current = viewer
    if (!viewer) return
    runtime?.reset()
    viewer.setSeated(false)
    void viewer.setRoom(false)
    loadSeq.current++
    busyRef.current = false
    const L = latest.current
    viewer.setLight(L.light)
    viewer.frame = L.frame
    viewer.reframe()
    viewer.auto = L.auto
    const cur = modelRef.current
    const file = localFileRef.current
    if (cur.key === 'local' && file) void load(fileSource(file), file)
    else {
      // Keep the model the shared runtime already shows (e.g. a registry outfit staged by
      // Characters or Live Simulation); otherwise the bundled default outfit.
      const shown = runtime?.source
      void load(shown && shown.key !== 'local' ? shown : outfitSource(cur.key && cur.key !== 'local' ? cur.key : DEFAULT_OUTFIT))
    }
  }, [viewer, load, runtime])

  // ----- Living Idle → viewer (config objects are replaced, never mutated) -----
  useEffect(() => {
    viewer?.configureIdle(idle.config)
  }, [viewer, idle.config])
  useEffect(() => {
    viewer?.setIdleEnabled(idle.enabled)
  }, [viewer, idle.enabled])
  useEffect(() => {
    viewer?.setIdlePaused(idle.paused)
  }, [viewer, idle.paused])
  useEffect(() => {
    saveIdle({ profile: idle.profile, config: idle.config })
  }, [idle.profile, idle.config])

  // ----- Animation Lab (per-frame playback lives in the engine; React gets ~10 Hz state) -----
  const [animState, setAnimState] = useState<AnimationState>(IDLE_STATE)
  const [imported, setImported] = useState<LibraryEntry[]>([])
  const [animPrefs, setAnimPrefs] = useState(loadPrefs)
  const [animBusy, setAnimBusy] = useState(false)
  const inRoom = !!(wantRoom && viewer && !viewer.cpu && rose)
  const changeSeat = (on: boolean) => {
    if(!on && inRoom) setWantRoom(false)
    if (on) {
      beforeSeat.current = { enabled: idle.enabled, paused: idle.paused }
      setIdle((s) => ({ ...s, enabled: true, paused: false }))
      chooseFrame('bust')
    } else {
      const previous = beforeSeat.current
      beforeSeat.current = null
      if (previous) setIdle((s) => ({ ...s, ...previous }))
    }
    viewerRef.current?.setSeated(on)
    setSeated(on)
  }
  useEffect(() => {
    if (seated && !rose) changeSeat(false)
    else if (seated) viewer?.setSeated(true)
  }, [seated, rose, viewer, modelRev])

  useEffect(() => {
    if(!viewer) return
    if(inRoom && !seated)changeSeat(true)
    if(!inRoom)setPortrait(false)
    void viewer.setRoom(inRoom).catch(error=>{
      console.error(error)
      setWantRoom(false)
      notify('Room could not open. Using the standard stage.')
    })
  },[viewer,inRoom])
  const animEntries = [...BUILT_IN_ANIMATIONS, ...imported]
  const animSel = animEntries.find((e) => e.meta.id === animPrefs.selected) ?? animEntries.find((e) => e.playable) ?? null
  const animItem = (e: LibraryEntry | null) => (e ? (animPrefs.items[e.meta.id] ?? { loop: e.meta.loop, speed: e.meta.speed }) : { loop: false, speed: 1 })
  const animOpts = animItem(animSel)
  useEffect(() => viewer?.onAnimationState(setAnimState), [viewer])
  useEffect(() => {
    let live = true
    listImported()
      .then((list) => live && setImported(list))
      .catch(() => notify('Imported animations are unavailable in this browser.'))
    return () => {
      live = false
    }
  }, [notify])
  useEffect(() => savePrefs(animPrefs), [animPrefs])
  const setAnimItem = (patch: Partial<{ loop: boolean; speed: number }>) => {
    if (!animSel) return
    setAnimPrefs((p) => ({ ...p, items: { ...p.items, [animSel.meta.id]: { ...animOpts, ...patch } } }))
  }
  const loadClip = async (entry: LibraryEntry) => {
    const clip = await entry.load()
    if (seated && needsStanding(clip)) {
      changeSeat(false)
      notify('Switched to standing for lower-body motion.')
    }
    return clip
  }
  const playEntry = async (e: LibraryEntry, opts: { at?: number; paused?: boolean } = {}) => {
    const v = viewerRef.current
    if (!v || !e.playable) return
    setAnimBusy(true)
    try {
      const clip = await loadClip(e)
      const o = animItem(e)
      viewerRef.current?.playAnimation(e.meta.id, clip, { loop: o.loop, speed: o.speed, fade: e.meta.fade, ...opts })
    } catch (err) {
      notify('Could not play animation. ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setAnimBusy(false)
    }
  }
  const animMine = !!animSel && animState.active && animState.id === animSel.meta.id
  const animPlayPause = () => {
    if (!animSel) return
    if (animMine) viewerRef.current?.setAnimationPaused(animState.playing)
    else void playEntry(animSel)
  }
  const animSeek = (t: number) => {
    if (!animSel) return
    if (animMine) viewerRef.current?.seekAnimation(t)
    else void playEntry(animSel, { at: t, paused: true })
  }
  const importAnimation = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setAnimBusy(true)
    try {
      const { entry, info, stored } = await importVrma(f)
      setImported((l) => [...l, entry])
      setAnimPrefs((p) => ({ ...p, selected: entry.meta.id }))
      notify(
        `Imported ${entry.meta.name} · ${info.bones} bones, ${info.duration.toFixed(2)} s` +
          (stored ? '' : ' · not saved (browser storage unavailable)'),
      )
      const clip = await loadClip(entry)
      viewerRef.current?.playAnimation(entry.meta.id, clip, { loop: false, speed: 1, fade: entry.meta.fade })
    } catch (err) {
      notify('Could not import VRMA. ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setAnimBusy(false)
    }
  }
  const deleteAnimation = (entry: LibraryEntry) =>
    setDialog({
      title: 'Delete animation?',
      body: 'Remove “' + entry.meta.name + '” from this browser?',
      ok: 'Delete',
      onConfirm: () => {
        if (viewerRef.current?.animationState().id === entry.meta.id) viewerRef.current.stopAnimation(false)
        forget(entry.meta.id)
        setImported((l) => l.filter((x) => x !== entry))
        setAnimPrefs((p) => {
          const items = { ...p.items }
          delete items[entry.meta.id]
          return { selected: p.selected === entry.meta.id ? undefined : p.selected, items }
        })
        deleteImported(entry.meta.id).catch(() => notify('Could not delete the stored file.'))
      },
    })

  const editIdle = (fn: (c: IdleConfig) => IdleConfig) => setIdle((s) => ({ ...s, profile: 'custom', config: fn(s.config) }))
  const exportIdle = () =>
    download(new Blob([exportIdleJson(idle.profile, idle.config)], { type: 'application/json' }), 'RoseQuartz-Idle-' + idle.profile + '.json')
  const importIdle = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      if (f.size > MAX_IMPORT_BYTES) throw Error('Too large')
      const { config } = parseIdleJson(await f.text())
      setIdle((s) => ({ ...s, profile: 'custom', config }))
      notify('Imported idle settings')
    } catch {
      notify('Choose a valid idle motion JSON file.')
    }
  }

  // ----- expression commands -----
  const choose = (id: string, weights: Weights, gaze: Gaze = [0, 0], intensity = 1, track = false, opening = 1) =>
    dispatch({ type: 'choose', id, weights, gaze, intensity, track, opening })
  const edit = (key: string, value: number, quick = false) => dispatch({ type: 'edit', key, value, quick, rose })
  const setGaze = (x: number, y: number) => {
    if (!modelRef.current.info?.hasLookAt) return
    dispatch({ type: 'gaze', x, y })
  }
  const reset = () => {
    setGroup('All')
    setSearch('')
    choose('neutral', {})
    if (latest.current.cardSet !== 'vrm') setCardSet('vrm')
    if (latest.current.panel === 'saved') showTab('presets')
  }
  const compare = useCallback((on: boolean) => {
    const v = viewerRef.current
    if (!v) return
    v.comparing = on
    v.invalidate()
    setComparing(on)
  }, [])
  /** Automatic blinking: one shared setting for the Gaze panel and Motion Lab. */
  const setAutoBoth = (on: boolean) => {
    setAutoState(on)
    if (viewerRef.current) {
      viewerRef.current.auto = on
      viewerRef.current.invalidate()
    }
  }
  const chooseFrame = (f: Frame) => {
    viewerRef.current?.setFrame(f)
    setFrameState(f)
  }
  const setLight = (s: Partial<LightSettings>) => {
    viewerRef.current?.setLight(s)
    setLightState((l) => ({ ...l, ...s }))
  }

  const actions = useRef({ reset, chooseFrame, compare, load, notify })
  actions.current = { reset, chooseFrame, compare, load, notify }

  // ----- keyboard, focus, popovers, drag & drop -----
  useEffect(() => {
    const modalOpen = () => (document.getElementById('modal') as HTMLDialogElement | null)?.open === true
    const down = (e: KeyboardEvent) => {
      if (modalOpen() || !viewerRef.current) return
      if (e.key === 'Escape') {
        if (latest.current.expanded) setExpanded(false)
        setPopover(null)
      }
      if ((e.target as Element | null)?.matches?.('input,select,textarea')) return
      if (e.code === 'Space') {
        e.preventDefault()
        actions.current.compare(true)
      }
      if (e.repeat) return
      if (e.key === 'r' || e.key === 'R') actions.current.reset()
      if (['1', '2', '3'].includes(e.key)) actions.current.chooseFrame(FRAMES[+e.key - 1]!)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') actions.current.compare(false)
    }
    const blur = () => actions.current.compare(false)
    const pointer = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('.popover,#light,#outfit')) setPopover(null)
    }
    const over = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      const f = e.dataTransfer?.files[0]
      if (f && f.name.toLowerCase().endsWith('.vrm')) void actions.current.load(fileSource(f), f)
      else actions.current.notify('Drop a .vrm file to open a model.')
    }
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    document.addEventListener('pointerdown', pointer)
    window.addEventListener('blur', blur)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
      document.removeEventListener('pointerdown', pointer)
      window.removeEventListener('blur', blur)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [])

  // ----- saved presets -----
  const openNameDialog = (title: string, initial: string, entry: SavedPreset, act: (name: string) => void) => {
    const v = viewerRef.current
    if (!v) return
    const src = v.thumbnail('draft', scaled(entry.weights, entry.intensity), entry.gaze, entry.opening)
    v.forgetThumbnail('draft')
    const inputRef: { current: HTMLInputElement | null } = { current: null }
    setDialog({
      title,
      ok: 'Save',
      content: <NameFields src={src} initial={initial} inputRef={inputRef} />,
      onConfirm: () => {
        const input = inputRef.current
        if (!input) return false
        const value = input.value.trim()
        if (!value || nameTaken(savedRef.current, value, entry)) {
          input.setCustomValidity('Enter a unique name.')
          input.reportValidity()
          return false
        }
        act(value)
      },
    })
  }

  const savePreset = () => {
    const s = labRef.current
    const entry = sanitize({ name: 'New preset', weights: s.weights, intensity: s.intensity, gaze: s.gaze, track: s.track, opening: s.opening, smileVersion: 2 })
    openNameDialog('Save preset', '', entry, (name) => {
      const list = [...savedRef.current, { ...entry, name }]
      setSaved(list)
      notify(writeStore(list) ? 'Saved “' + name + '”' : 'Saved for this tab only. Export a copy.')
      dispatch({ type: 'currentSaved', name })
      showTab('saved')
    })
  }

  const applySaved = (item: SavedPreset) => {
    choose('saved:' + JSON.stringify(item), item.weights, item.gaze, item.intensity, item.track, item.opening)
    dispatch({ type: 'currentSaved', name: item.name })
  }
  const renameSaved = (item: SavedPreset) =>
    openNameDialog('Rename preset', item.name, item, (name) => {
      if (item.name === labRef.current.currentSaved) dispatch({ type: 'currentSaved', name })
      const list = savedRef.current.map((s) => (s === item ? { ...s, name } : s))
      setSaved(list)
      writeStore(list)
    })
  const deleteSaved = (item: SavedPreset) =>
    setDialog({
      title: 'Delete preset?',
      body: 'Remove “' + item.name + '” from this browser?',
      ok: 'Delete',
      onConfirm: () => {
        const list = savedRef.current.filter((s) => s !== item)
        setSaved(list)
        writeStore(list)
        viewerRef.current?.forgetThumbnail('saved:' + JSON.stringify(item))
      },
    })

  const exportPresets = () =>
    download(
      new Blob([exportJson(rose ? CHARACTER.exportName : model.title, savedRef.current)], { type: 'application/json' }),
      'RoseQuartz-Presets.json',
    )
  const importPresets = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      if (f.size > MAX_IMPORT_BYTES) throw Error('Too large')
      const rows = parseImport(await f.text())
      if (!rows.every((item) => Object.keys(item.weights).every(valid))) return notify('Some morphs are unavailable on this model.')
      const { saved: list, added } = mergeImported(savedRef.current, rows)
      setSaved(list)
      notify(writeStore(list) ? 'Imported ' + added + ' new presets' : 'Imported for this tab only.')
    } catch {
      notify('Choose a valid Expression Lab JSON file.')
    }
  }

  const showHelp = () =>
    setDialog({ title: 'Playground controls', content: <HelpContent cpu={!!viewerRef.current?.cpu} title={model.title} morphs={info?.names.length ?? 0} notify={notify} /> })

  const snapshot = () =>
    viewerRef.current?.snapshot().toBlob((blob) => {
      if (blob) download(blob, 'RoseQuartz-' + model.key + '-' + Date.now() + '.png')
    })

  // ----- Audio lip sync: engine objects live outside React state updates; the viewer pulls
  // the mouth weight in its own loop. Created per mount (Strict Mode safe), disposed on unmount.
  const [audio, setAudio] = useState<{ player: AudioPlayer; lipSync: LipSyncController } | null>(null)
  useEffect(() => {
    const player = new AudioPlayer()
    const lipSync = new LipSyncController(player, loadLipSync(), EXPRESSION_MOUTH)
    setAudio({ player, lipSync })
    return () => {
      player.dispose()
      setAudio(null)
    }
  }, [])
  useEffect(() => {
    if (!viewer || !audio) return
    viewer.setMouthLayer(audio.lipSync)
    return () => viewer.setMouthLayer(null)
  }, [viewer, audio])

  // ----- Behavior Lab: preload the small built-in clips, then orchestrate
  // them synchronously from an intent. No second playback loop.
  const [behavior, setBehavior] = useState<BehaviorController | null>(null)
  useEffect(() => {
    if (!viewer || !audio) return
    let alive = true
    let controller: BehaviorController | null = null
    const ids = [...new Set(Object.values(BEHAVIOR_PRESETS).flatMap(p => 'clip' in p ? [p.clip] : []))]
    void Promise.all(ids.map(async id => {
      const entry = BUILT_IN_ANIMATIONS.find(e => e.meta.id === id && e.playable)
      if (!entry) throw Error('Missing behavior animation: ' + id)
      return [id, await entry.load(), entry.meta.fade] as const
    })).then(entries => {
      if (!alive) return
      const clips = new Map<string, { clip: ClipData; fade?: number }>(entries.map(([id, clip, fade]) => [id, { clip, fade }]))
      controller = new BehaviorController({
        expression: (emotion, intensity, gaze, track) => {
          const rose = modelRef.current.info?.rose ?? false
          const key = keyFor(emotion, rose)
          dispatch({ type: 'choose', id: emotion, weights: emotion === 'neutral' || !valid(key) ? {} : { [key]: 1 },
            intensity, gaze, track, opening: emotion === 'happy' ? 0 : 1 })
        },
        playClip: (id, loop) => {
          const item = clips.get(id)
          if (item) viewer.playAnimation(id, item.clip, { loop, fade: item.fade ?? .3 })
        },
        stopClip: () => viewer.stopAnimation(),
        animation: () => viewer.animationState(),
        voiceLoaded: () => audio.player.loaded,
        playVoice: () => {
          audio.player.setLoop(false)
          return audio.player.replay()
        },
        stopVoice: () => audio.player.stop(),
        voicePlaying: () => audio.player.playing,
        error: notify,
      })
      behaviorRef.current = controller
      setBehavior(controller)
      viewer.setBehaviorUpdate(dt => controller?.update(dt))
    }).catch((e: unknown) => { if (alive) notify(String(e)) })
    return () => {
      alive = false
      controller?.release()
      behaviorRef.current = null
      viewer.setBehaviorUpdate(null)
      setBehavior(null)
    }
  }, [viewer, audio, dispatch, valid, notify])

  const runBehavior = (request: BehaviorRequest) => {
    if (!behavior || !modelRef.current.info || busyRef.current) return
    setIdle(s => ({ ...s, enabled: true, paused: false }))
    setAutoBoth(isValidKey(keyFor('blink', modelRef.current.info.rose), modelRef.current.info))
    behavior.run(request)
  }

  const outfitLabel =
    model.key === 'local' ? model.title : (outfitById(model.key)?.label ?? (runtime?.source?.key === model.key ? runtime.source.label : outfitById(DEFAULT_OUTFIT)!.label))

  return (
    <>
      <div className="pg-head">
        <div className="pageTitle">
          <h1>Playground</h1>
          <span>Technical workspace · expressions, motion, animation, lip sync and behavior</span>
        </div>
        <div className="tools">
          <button className="iconBtn" title="Controls & shortcuts" id="help" onClick={showHelp}>
            <Icon name="help" />
          </button>
          <button className="btn white" id="open" title="Load local VRM" disabled={busy} onClick={() => modelInput.current?.click()}>
            <Icon name="upload" />
            <span>Open VRM</span>
          </button>
          <button className="btn primary" id="shot" title="Save PNG snapshot" disabled={busy} onClick={snapshot}>
            <Icon name="camera" />
            <span>Snapshot</span>
          </button>
        </div>
        <input
          hidden
          id="modelInput"
          type="file"
          accept=".vrm,.VRM"
          ref={modelInput}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void load(fileSource(f), f)
          }}
        />
      </div>
      <div className="pg-main">
        <Stage
          room={inRoom}
          canRoom={rose && !!viewer && !viewer.cpu}
          toggleRoom={()=>{
            if(inRoom) changeSeat(false)
            else {setWantRoom(true);chooseFrame('bust')}
          }}
          portrait={portrait}
          togglePortrait={()=>{if(!portrait)chooseFrame('bust');setPortrait(!portrait)}}
          startError={startError}
          busy={busy}
          outfitLabel={outfitLabel}
          modelKey={model.key}
          localFile={localFile}
          popover={popover}
          setPopover={setPopover}
          expanded={expanded}
          setExpanded={setExpanded}
          frame={frame}
          chooseFrame={chooseFrame}
          light={light}
          setLight={setLight}
          viewer={viewer}
          overlay={overlay}
          chooseOutfit={(id: OutfitId) => {
            setPopover(null)
            if (id !== model.key) void load(outfitSource(id))
          }}
          chooseLocal={() => {
            setPopover(null)
            if (model.key !== 'local' && localFile) void load(fileSource(localFile), localFile)
          }}
        />
        <div className="pg-side" inert={busy}>
          <div className="title">
            <h1>
              <i>
                <Icon name="spark" />
              </i>
              Expression Lab
            </h1>
            <button className="textBtn" id="reset" title="Reset expression and gaze" onClick={reset}>
              <Icon name="undo" />
              Reset
            </button>
          </div>
          <div className="pg-tabs" id="tabs" role="toolbar" aria-label="Workspace">
            {(['presets', 'morphs', 'gaze', 'motion', 'animation', 'lipsync', 'behavior', 'saved'] as const).map((p) => (
              <button key={p} data-panel={p} className={panel === p ? 'on' : ''} aria-pressed={panel === p} onClick={(e) => { showTab(p); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }}>
                {p === 'saved' ? <Icon name="bookmark" /> : null}
                {p === 'lipsync' ? 'Lip Sync' : p[0]!.toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
          <div id="scroll" ref={scrollRef}>
            <PresetsPanel
              hidden={panel !== 'presets'}
              viewer={viewer}
              info={info}
              modelRev={modelRev}
              lab={lab}
              cardSet={cardSet}
              setCardSet={setCardSet}
              valid={valid}
              kf={kf}
              choose={choose}
              edit={edit}
              dispatch={dispatch}
            />
            <MorphsPanel
              hidden={panel !== 'morphs'}
              info={info}
              lab={lab}
              group={group}
              setGroup={setGroup}
              search={search}
              setSearch={setSearch}
              edit={edit}
              onIntensity={() => {
                showTab('presets')
                requestAnimationFrame(() => {
                  const mix = document.getElementById('mix')
                  mix?.querySelector('input')?.focus()
                  mix?.scrollIntoView({ block: 'center' })
                })
              }}
              onSplit={() => {
                dispatch({ type: 'split' })
                setGroup('Active')
                setSearch('')
                notify('Separated brows, eyes and mouth')
              }}
              onClear={() => dispatch({ type: 'clear' })}
            />
            <GazePanel
              hidden={panel !== 'gaze'}
              info={info}
              lab={lab}
              auto={auto}
              valid={valid}
              kf={kf}
              edit={edit}
              setGaze={setGaze}
              setTrack={(on) => dispatch({ type: 'track', on })}
              setAuto={setAutoBoth}
            />
            <MotionPanel
              hidden={panel !== 'motion'}
              idle={idle}
              auto={auto}
              canBlink={!!info && isValidKey(keyFor('blink', rose), info)}
              setEnabled={(on) => {
                beforeSeat.current = null
                setIdle((s) => ({ ...s, enabled: on, paused: on ? s.paused : false }))
              }}
              setPaused={(on) => {
                beforeSeat.current = null
                setIdle((s) => ({ ...s, paused: on }))
              }}
              reset={() => viewerRef.current?.resetIdle()}
              setProfile={(id: IdleProfileId) => setIdle((s) => ({ ...s, profile: id, config: cloneIdle(IDLE_PROFILES[id].config) }))}
              edit={editIdle}
              setAuto={setAutoBoth}
              onImport={importIdle}
              onExport={exportIdle}
            />
            <AnimationPanel
              hidden={panel !== 'animation'}
              seated={seated}
              onSeated={rose ? changeSeat : undefined}
              entries={animEntries}
              selected={animSel}
              select={(id) => setAnimPrefs((p) => ({ ...p, selected: id }))}
              state={animState}
              loop={animOpts.loop}
              speed={animOpts.speed}
              busy={animBusy}
              onPlayPause={animPlayPause}
              onStop={() => viewerRef.current?.stopAnimation()}
              onReplay={() => animSel && void playEntry(animSel)}
              onSeek={animSeek}
              onSpeed={(v) => {
                setAnimItem({ speed: v })
                if (animMine) viewerRef.current?.setAnimationSpeed(v)
              }}
              onLoop={(on) => {
                setAnimItem({ loop: on })
                if (animMine) viewerRef.current?.setAnimationLoop(on)
              }}
              onResetPose={() => viewerRef.current?.resetPose()}
              onImport={importAnimation}
              onDelete={deleteAnimation}
            />
            <LipSyncPanel hidden={panel !== 'lipsync'} player={audio?.player ?? null} lipSync={audio?.lipSync ?? null} notify={notify} />
            <BehaviorPanel hidden={panel !== 'behavior'} controller={behavior} player={audio?.player ?? null}
              seated={seated} canSit={rose} onSeat={changeSeat} run={runBehavior} onAudio={() => showTab('lipsync')} />
            <SavedPanel
              hidden={panel !== 'saved'}
              viewer={viewer}
              modelRev={modelRev}
              saved={saved}
              currentSaved={lab.currentSaved}
              storeWarning={storeWarning}
              scrollRoot={scrollRef}
              onApply={applySaved}
              onRename={renameSaved}
              onDelete={deleteSaved}
              onImport={() => jsonInput.current?.click()}
              onExport={exportPresets}
              jsonInput={<input type="file" accept=".json" hidden id="jsonInput" ref={jsonInput} onChange={importPresets} />}
            />
          </div>
          <div className="pg-foot">
            <button
              className={'btn white' + (comparing ? ' held' : '')}
              id="compare"
              title="Hold to preview neutral · Space"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                compare(true)
              }}
              onLostPointerCapture={() => compare(false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Icon name="compare" />
              {comparing ? 'Neutral' : 'Compare'}
            </button>
            <button className="btn primary" id="save" onClick={savePreset}>
              <Icon name="bookmarkAdd" />
              Save preset
            </button>
          </div>
        </div>
      </div>
      <Modal spec={dialog} onClose={() => setDialog(null)} />
      <div id="toast" role="status" hidden={!toast}>
        {toast}
      </div>
    </>
  )
}

function NameFields({ src, initial, inputRef }: { src: string; initial: string; inputRef: { current: HTMLInputElement | null } }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current = ref.current
    ref.current?.focus()
    ref.current?.select()
  }, [inputRef])
  return (
    <>
      <img className="savePreview" alt="Expression preview" src={src} />
      <input
        ref={ref}
        placeholder="Preset name"
        aria-label="Preset name"
        required
        maxLength={60}
        defaultValue={initial}
        onInput={(e) => e.currentTarget.setCustomValidity('')}
      />
    </>
  )
}
