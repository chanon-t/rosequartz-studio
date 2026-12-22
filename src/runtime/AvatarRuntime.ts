// One avatar runtime for the whole studio: a single Viewer (one WebGL context, one render
// loop, one VRM) whose canvases move between pages. Framework independent: React only
// attaches the host element to whichever page is showing and calls these methods.
import { DEFAULT_OUTFIT, outfitById, outfitPath } from '../data/characters.ts'
import { BUILT_IN_ANIMATIONS } from '../data/animations/index.ts'
import { loadIdle } from '../data/motions/idle.ts'
import type { AvatarPlacement } from '../engine/camera.ts'
import { bundledSource } from '../engine/assets.ts'
import { BEHAVIOR_CLIP_IDS } from '../engine/behavior/BehaviorController.ts'
import type { ClipData } from '../engine/animation/types.ts'
import type { IdleConfig } from '../engine/motion/types.ts'
import { keyFor } from '../engine/expressions.ts'
import { DEFAULT_LIGHT, type Frame, type LightSettings, type LoadedModel, type ModelSource } from '../engine/types.ts'
import { StaleLoadError, Viewer } from '../engine/Viewer.ts'
import type { RoomSource } from '../room/Lavender.ts'

export interface RuntimeStatus {
  loading: boolean
  label: string
  error: string
}

/** What a page wants on screen. Pages describe the look; the runtime applies it in order. */
export interface StageLook {
  /** The avatar model (registry asset version or bundled outfit). */
  model: ModelSource
  /** Lavender Hour room data, or null for the plain stage (CPU renderer: always plain). */
  room: RoomSource | null
  /** Sitting pose (needs a motion profile with seated staging). Always on inside the room. */
  seated: boolean
  frame: Frame
  light: LightSettings
  /** Orbit/zoom by mouse. Off for program output. */
  orbit: boolean
  /** Living Idle configuration from the character's motion profile (default: Airina's tuning). */
  idle?: IdleConfig
}

export interface StageOptions {
  /** Reject instead of falling back to the plain stage when the room cannot open. */
  requireRoom?: boolean
}

export type BehaviorClips = Map<string, { clip: ClipData; fade?: number }>

/** A bundled outfit (Playground and offline export). Unknown IDs use the default outfit. */
export function outfitSource(id: string): ModelSource {
  const o = outfitById(id) ?? outfitById(DEFAULT_OUTFIT)!
  return bundledSource(o.id, o.label, outfitPath(o))
}

export class AvatarRuntime {
  readonly host: HTMLDivElement
  readonly viewer: Viewer
  private loaded: LoadedModel | null = null
  private loadedSource: ModelSource | null = null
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
  /** The source of the loaded model, so another page can keep it instead of reloading. */
  get source(): ModelSource | null { return this.loadedSource }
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
  attach(slot: HTMLElement, placement: AvatarPlacement | null = null): () => void {
    slot.append(this.host)
    this.viewer.setAvatarPlacement(placement)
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
        this.loadedSource = source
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

  get canBlink(): boolean {
    const m = this.loaded
    if (!m) return false
    const k = keyFor('blink', m.rose)
    return k.startsWith('@') ? m.expressions.includes(k.slice(1)) : m.names.includes(k)
  }

  /** Behavior Controller clips, loaded once and shared by every page. */
  behaviorClips(): Promise<BehaviorClips> {
    this.clips ??= (async () => {
      const entries = await Promise.all(
        BEHAVIOR_CLIP_IDS.map(async (id) => {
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
  async stage(look: StageLook, opts: StageOptions = {}): Promise<boolean> {
    const token = ++this.stageToken
    const v = this.viewer
    v.controls.enabled = look.orbit
    v.setLight({ ...DEFAULT_LIGHT, ...look.light })
    try {
      await this.load(look.model)
    } catch (e) {
      if (e instanceof StaleLoadError) return false
      throw e
    }
    if (token !== this.stageToken || this.disposed) return false
    const room = !!look.room && !v.cpu && v.rose
    if (look.room && !room && opts.requireRoom) throw Error(v.cpu ? 'The room needs WebGL 2' : 'This model cannot be seated in the room')
    try {
      if (room) this.setStatus({ loading: true, label: look.room!.label })
      await v.setRoom(room, look.room ?? undefined)
      if (room) this.setStatus({ loading: !!this.pending })
    } catch (e) {
      console.error(e)
      this.setStatus({ loading: !!this.pending })
      if (opts.requireRoom) throw Error('The room could not open: ' + (e instanceof Error ? e.message : String(e)))
      this.setStatus({ error: 'The room could not open. Using the plain stage.' })
      await v.setRoom(false).catch(() => {})
    }
    if (token !== this.stageToken || this.disposed) return false
    v.setSeated(room || look.seated)
    v.configureIdle(look.idle ?? loadIdle().config)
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
