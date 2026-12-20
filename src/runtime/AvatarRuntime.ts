// One avatar runtime for the whole studio: a single Viewer (one WebGL context, one render
// loop, one VRM) whose canvases move between pages. Framework independent: React only
// attaches the host element to whichever page is showing and calls these methods.
import { DEFAULT_OUTFIT, outfitById, outfitPath, type OutfitId } from '../data/characters.ts'
import { BUILT_IN_ANIMATIONS } from '../data/animations/index.ts'
import { loadIdle } from '../data/motions/idle.ts'
import { bundledSource } from '../engine/assets.ts'
import { BEHAVIOR_PRESETS } from '../engine/behavior/BehaviorController.ts'
import type { ClipData } from '../engine/animation/types.ts'
import { keyFor } from '../engine/expressions.ts'
import { DEFAULT_LIGHT, type Frame, type LightSettings, type LoadedModel, type ModelSource } from '../engine/types.ts'
import { StaleLoadError, Viewer } from '../engine/Viewer.ts'

export interface RuntimeStatus {
  loading: boolean
  label: string
  error: string
}

/** What a page wants on screen. Pages describe the look; the runtime applies it in order. */
export interface StageLook {
  outfit: OutfitId
  /** Lavender Hour 3D room (falls back to the plain stage on the CPU renderer). */
  room: boolean
  /** Sitting pose. Always on inside the room (desk pose). */
  seated: boolean
  frame: Frame
  light: LightSettings
  /** Orbit/zoom by mouse. Off for program output. */
  orbit: boolean
}

export type BehaviorClips = Map<string, { clip: ClipData; fade?: number }>

export function outfitSource(id: string): ModelSource {
  const o = outfitById(id) ?? outfitById(DEFAULT_OUTFIT)!
  return bundledSource(o.id, o.label, outfitPath(o))
}

export class AvatarRuntime {
  readonly host: HTMLDivElement
  readonly viewer: Viewer
  private loaded: LoadedModel | null = null
  private pending: { key: string; promise: Promise<LoadedModel> } | null = null
  private clips: Promise<BehaviorClips> | null = null
  private stageToken = 0
  private state: RuntimeStatus = { loading: false, label: '', error: '' }
  private statusListeners = new Set<(s: RuntimeStatus) => void>()
  private modelListeners = new Set<(m: LoadedModel | null) => void>()
  private disposed = false

  constructor({ forceCpu = false, doc = document }: { forceCpu?: boolean; doc?: Document } = {}) {
    this.host = doc.createElement('div')
    this.host.className = 'viewHost'
    this.viewer = new Viewer({ container: this.host, forceCpu })
  }

  get model(): LoadedModel | null { return this.loaded }
  get status(): RuntimeStatus { return this.state }

  onStatus(fn: (s: RuntimeStatus) => void): () => void {
    this.statusListeners.add(fn)
    fn(this.state)
    return () => this.statusListeners.delete(fn)
  }
  onModel(fn: (m: LoadedModel | null) => void): () => void {
    this.modelListeners.add(fn)
    fn(this.loaded)
    return () => this.modelListeners.delete(fn)
  }
  private setStatus(patch: Partial<RuntimeStatus>): void {
    this.state = { ...this.state, ...patch }
    for (const fn of this.statusListeners) fn(this.state)
  }

  /** Show the shared canvases inside `slot`. Returns a detach function. */
  attach(slot: HTMLElement): () => void {
    slot.append(this.host)
    this.viewer.resize()
    this.viewer.invalidate()
    return () => {
      if (this.host.parentElement === slot) this.host.remove()
    }
  }

  /**
   * Load a model. A bundled outfit that is already loaded (or loading) is reused, so
   * switching pages never re-parses a VRM. Local files always load.
   */
  load(source: ModelSource): Promise<LoadedModel> {
    if (source.key !== 'local') {
      if (this.loaded?.key === source.key && !this.pending) return Promise.resolve(this.loaded)
      if (this.pending?.key === source.key) return this.pending.promise
    }
    this.setStatus({ loading: true, label: source.label, error: '' })
    const promise = this.viewer.load(source).then(
      (m) => {
        if (this.pending?.promise === promise) this.pending = null
        this.loaded = m
        for (const fn of this.modelListeners) fn(m)
        this.setStatus({ loading: !!this.pending, error: '' })
        return m
      },
      (e: unknown) => {
        if (this.pending?.promise === promise) {
          this.pending = null
          if (!(e instanceof StaleLoadError)) this.setStatus({ loading: false, error: e instanceof Error ? e.message : String(e) })
        }
        throw e
      },
    )
    this.pending = { key: source.key, promise }
    return promise
  }

  loadOutfit(id: OutfitId): Promise<LoadedModel> {
    return this.load(outfitSource(id))
  }

  get canBlink(): boolean {
    const m = this.loaded
    if (!m) return false
    const k = keyFor('blink', m.rose)
    return k.startsWith('@') ? m.expressions.includes(k.slice(1)) : m.names.includes(k)
  }

  /** Behavior Controller clips, loaded once and shared by every page. */
  behaviorClips(): Promise<BehaviorClips> {
    this.clips ??= (async () => {
      const ids = [...new Set(Object.values(BEHAVIOR_PRESETS).flatMap((p) => ('clip' in p ? [p.clip] : [])))]
      const entries = await Promise.all(
        ids.map(async (id) => {
          const entry = BUILT_IN_ANIMATIONS.find((e) => e.meta.id === id && e.playable)
          if (!entry) throw Error('Missing behavior animation: ' + id)
          return [id, { clip: await entry.load(), fade: entry.meta.fade }] as const
        }),
      )
      return new Map(entries)
    })().catch((e: unknown) => {
      this.clips = null
      throw e
    })
    return this.clips
  }

  /**
   * Neutral baseline before a page takes over: no page-owned behavior, mouth layer or
   * animation; neutral expression; standing on the plain stage keeps the room if asked later.
   */
  reset(): void {
    const v = this.viewer
    this.stageToken++
    v.setBehaviorUpdate(null)
    v.setMouthLayer(null)
    v.stopAnimation(false)
    v.comparing = false
    v.track = false
    v.opening = 1
    v.target({}, [0, 0], 0)
    v.controls.enabled = true
  }

  /**
   * Apply a look: outfit → room → pose → light → Living Idle → camera. Later calls
   * supersede earlier ones that are still loading. Resolves to false when superseded.
   */
  async stage(look: StageLook): Promise<boolean> {
    const token = ++this.stageToken
    const v = this.viewer
    v.controls.enabled = look.orbit
    v.setLight({ ...DEFAULT_LIGHT, ...look.light })
    try {
      await this.loadOutfit(look.outfit)
    } catch (e) {
      if (e instanceof StaleLoadError) return false
      throw e
    }
    if (token !== this.stageToken || this.disposed) return false
    const room = look.room && !v.cpu && v.rose
    try {
      await v.setRoom(room)
    } catch (e) {
      console.error(e)
      this.setStatus({ error: 'The room could not open. Using the plain stage.' })
      await v.setRoom(false).catch(() => {})
    }
    if (token !== this.stageToken || this.disposed) return false
    v.setSeated(room || look.seated)
    v.configureIdle(loadIdle().config)
    v.setIdleEnabled(true)
    v.setIdlePaused(false)
    v.auto = this.canBlink
    v.setFrame(look.frame)
    v.invalidate()
    return true
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stageToken++
    this.statusListeners.clear()
    this.modelListeners.clear()
    this.viewer.dispose()
    this.host.remove()
  }
}
