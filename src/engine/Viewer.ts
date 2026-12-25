// RoseQuartz viewer: Three.js scene, camera presets, VRM loading, lighting,
// gaze, auto-blink, expression interpolation, thumbnails and snapshots.
// Framework independent: React (or anything else) drives it through methods.
// Ported from the v1.1B Smile reference (rq/engine.js).
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMExpressionMorphTargetBind } from '@pixiv/three-vrm'
import { drawBackground } from './background.ts'
import { happyLids, sculptHappy } from './happy.ts'
import { FOV, ROSE_HEIGHT, applyAvatarPlacement, framedHeight, viewFor, type AvatarPlacement } from './camera.ts'
import {
  BLINK_MS,
  blinkCurve,
  evaluateFrame,
  interpolate,
  nextBlinkDelay,
  roseInfluence,
  smoothstep,
  type Gaze,
  type Weights,
} from './expressions.ts'
import { seatPreview } from './motion/seatPreview.ts'
import { supportHands } from '../room/desk.ts'
import { BUNDLED_ROOM, Lavender, type RoomSource } from '../room/Lavender.ts'
import { SITTING, AT_DESK } from '../data/motions/seated.ts'
import { DelightedLayer } from './animation/emotes/DelightedLayer.ts'
import { MotionController } from './motion/MotionController.ts'
import type { PlayOptions } from './animation/AnimationPlayer.ts'
import type { AnimationState, ClipData } from './animation/types.ts'
import type { IdleConfig } from './motion/types.ts'
import type { MouthLayer } from './audio/types.ts'
import { SoftwareRenderer } from './SoftwareRenderer.ts'
import { DEFAULT_LIGHT, type Frame, type LightSettings, type LoadedModel, type ModelSource, type RendererLike } from './types.ts'

const V = T.Vector3
const clamp = T.MathUtils.clamp
/** Largest simulation step (s): avoids jumps after tab suspension or long frames. */
const MAX_DT = 1 / 30
const YAW_RANGE = (56 * Math.PI) / 180
const PITCH_RANGE = (46 * Math.PI) / 180

const metaTitle = (vrm: VRM): string => {
  const meta = vrm.meta as { name?: string; title?: string } | undefined
  return meta?.name || meta?.title || ''
}

/** Thrown when a newer load (or disposal) superseded this one. */
export class StaleLoadError extends Error {
  constructor() {
    super('Model load superseded')
    this.name = 'StaleLoadError'
  }
}

interface MorphMesh {
  o: T.Mesh
  pairs: [string, number][]
}
interface Anim {
  from: Weights
  to: Weights
  sg: Gaze
  eg: Gaze
  start: number
  ms: number
}

export interface ViewerOptions {
  /** Element that receives the two canvases (background + 3D view). Should be empty. */
  container: HTMLElement
  /** Force the CPU fallback (testing). */
  forceCpu?: boolean
}

export class Viewer {
  /** Number of viewers that have not been disposed (diagnostics/tests). */
  static live = 0
  /** Number of running animation-frame loops (diagnostics/tests). */
  static loops = 0

  readonly canvas: HTMLCanvasElement
  readonly back: HTMLCanvasElement
  readonly cpu: boolean
  readonly renderer: RendererLike
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(FOV, 1, 0.01, 70)
  readonly controls: OrbitControls
  readonly settings: LightSettings = { ...DEFAULT_LIGHT }

  /** Smile opening for Happy on RoseQuartz (0 closed … 1 approved open smile). */
  opening = 1
  frame: Frame = 'face'
  /** Look-at-camera tracking. */
  track = false
  /** Automatic blinking. */
  auto = false
  /** Hold-to-compare: show neutral without changing the stored target. */
  comparing = false

  /** Procedural motion (Living Idle). Off by default: the static pipeline is used. */
  readonly motion = new MotionController()
  private readonly delighted = new DelightedLayer()

  vrm: VRM | null = null
  rose = false
  names: string[] = []

  private releaseSeat: (() => void) | null = null
  private ambient = new T.AmbientLight(0xfffaff, 1.14)
  private light = new T.DirectionalLight(0xfffbff, 2.14)
  private h = ROSE_HEIGHT
  private dirty = true
  private settle = 0
  private anim: Anim | null = null
  private m: Weights = {}
  private g: Gaze = [0, 0]
  private bound = new Set<string>()
  private cache: Record<string, string> = {}
  private meshes: MorphMesh[] = []
  private nextBlink = 0
  private blinkStart = 0
  private raf = 0
  private disposed = false
  private loadToken = 0
  private observer: ResizeObserver
  private lastNow = 0
  private springsOn = true
  private wasLive = false
  private animListeners = new Set<(s: AnimationState) => void>()
  private animVersion = -1
  private animEmitAt = 0
  private readonly headPos = new V()
  private behaviorUpdate: ((dt: number) => void) | null = null
  private mouthLayer: MouthLayer | null = null
  private wasSpeaking = false
  private placement: AvatarPlacement | null = null
  private placementChanged = false

  constructor({ container, forceCpu = false }: ViewerOptions) {
    const doc = container.ownerDocument
    this.back = doc.createElement('canvas')
    this.back.id = 'back'
    this.canvas = doc.createElement('canvas')
    this.canvas.id = 'view'
    this.canvas.tabIndex = 0
    this.canvas.setAttribute('aria-label', 'Rotate by dragging, zoom by scrolling or pinching. Right drag to pan.')
    container.append(this.back, this.canvas)

    const gl = forceCpu
      ? null
      : this.canvas.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.cpu = !gl
    this.renderer = gl
      ? new T.WebGLRenderer({ canvas: this.canvas, context: gl, antialias: true, alpha: true, preserveDrawingBuffer: true })
      : new SoftwareRenderer(this.canvas)
    this.renderer.setClearColor(0, 0)

    this.controls = new OrbitControls(this.camera, this.canvas)
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.15,
      rotateSpeed: 0.58,
      zoomSpeed: 0.72,
      minPolarAngle: 0.22,
      maxPolarAngle: Math.PI - 0.25,
    })
    this.controls.addEventListener('change', this.onChange)
    if (this.cpu) {
      this.controls.dampingFactor = 0.42
      this.controls.addEventListener('start', this.onStart)
      this.controls.addEventListener('end', this.onEnd)
    }
    this.scene.add(this.light, this.ambient)
    this.setLight()
    this.resize()
    this.reframe()
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(this.canvas)
    Viewer.live++
    Viewer.loops++
    this.raf = requestAnimationFrame(this.tick)
  }

  private onChange = () => { this.dirty = true }
  private onStart = () => { (this.renderer as SoftwareRenderer).moving = true }
  private onEnd = () => {
    ;(this.renderer as SoftwareRenderer).moving = false
    this.dirty = true
  }

  /** Request a redraw on the next frame. */
  invalidate(): void { this.dirty = true }

  setLight(s: Partial<LightSettings> = {}): void {
    Object.assign(this.settings, s)
    const { angle, brightness } = this.settings
    const r = T.MathUtils.degToRad(angle)
    this.light.position.set(Math.sin(r), 0.75, Math.cos(r))
    this.light.intensity = (2.14 * brightness) / 100
    this.ambient.intensity = 1.12 * Math.pow(brightness / 100, 0.7)
    this.dirty = true
    drawBackground(this.back, this.settings.theme)
  }

  /** Change the virtual camera gate without cropping or replacing either canvas. */
  setAvatarPlacement(placement: AvatarPlacement | null): void {
    if (this.placement !== placement) {
      this.placement = placement
      this.placementChanged = true
    }
    this.resize()
  }

  resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h || this.disposed) return
    const last = this.camera.aspect
    applyAvatarPlacement(this.camera, w, h, this.placement)
    this.renderer.setPixelRatio(
      Math.min(Math.max(window.devicePixelRatio || 1, this.cpu ? 1.45 : 1), 2, (this.cpu ? 1520 : 2200) / Math.max(w, h)),
    )
    this.renderer.setSize(w, h, false)
    this.back.width = this.canvas.width
    this.back.height = this.canvas.height
    drawBackground(this.back, this.settings.theme)
    if (this.placementChanged) {
      this.placementChanged = false
      this.reframe()
    } else if (this.h && last !== this.camera.aspect) this.reframe(true, last)
    this.dirty = true
  }

  private view() {
    const view = viewFor(this.frame, window.innerWidth, this.canvas.clientHeight * (this.placement?.height ?? 1))
    if (!this.motion.posture) return view
    if (this.frame === 'body') return [0.375, view[1] * .81, .51] as const
    if (this.frame === 'bust' && !this.placement?.matchBustFraming) return [.785, .56, .56] as const
    return view
  }
  private height(aspect: number) {
    return framedHeight(this.view(), aspect, this.h)
  }

  setFrame(frame: Frame): void {
    this.frame = frame
    this.reframe()
  }

  room: Lavender | null = null
  private roomLoad: { key: string; promise: Promise<Lavender> } | null = null
  private roomRequested = false
  /**
   * Show or hide the Lavender Hour room. `source` selects the room data (bundled copy or a
   * registry asset version); without one an already loaded room is reused, else the bundled
   * copy loads. A different source replaces the loaded room.
   */
  async setRoom(on:boolean, source?: RoomSource) {
    if (this.cpu || this.disposed) return
    this.roomRequested=on
    const want = on ? (source ?? (this.room ? null : BUNDLED_ROOM)) : null
    if (want && this.room?.key !== want.key) {
      if (this.roomLoad?.key !== want.key) {
        const load = { key: want.key, promise: Lavender.create(want) }
        load.promise.catch(() => { if (this.roomLoad === load) this.roomLoad = null })
        this.roomLoad = load
      }
      const load = this.roomLoad!
      const room = await load.promise
      if (this.roomLoad === load) this.roomLoad = null
      if (this.disposed) { room.dispose(); return }
      if (this.room?.key !== room.key) {
        if (this.room) { this.scene.remove(this.room.root); this.room.dispose() }
        this.room=room
        room.root.visible=false
        this.scene.add(room.root)
      } else if (this.room !== room) room.dispose()
    }
    if (!this.room || this.roomRequested!==on || this.room.root.visible===on) return
    this.room.root.visible=on
    this.controls.maxPolarAngle=on ? 1.65 : Math.PI-.25
    this.ambient.color.setHex(on ? 0xf8e5ff : 0xfffaff)
    this.light.color.setHex(on ? 0xffeadf : 0xfffbff)
    this.seatVisibility()
    if (this.motion.posture) this.motion.posture=on ? AT_DESK : SITTING
    this.reframe()
  }
  private seatVisibility(){
    const stool=this.scene.getObjectByName('Seat reference')
    if(stool)stool.visible=!this.room?.root.visible
  }
  reframe(resize = false, last = 1): void {
    const c = this.camera, k = this.controls, a = this.view()
    if (this.room?.root.visible) {
      this.room.frame(c,k,this.frame)
      this.dirty=true
      return
    }
    if (c.fov!==FOV){c.fov=FOV;c.updateProjectionMatrix()}
    k.minDistance = this.h * 0.158
    k.maxDistance = this.h * 5.2
    if (resize) c.position.sub(k.target).multiplyScalar(this.height(c.aspect) / this.height(last)).add(k.target)
    else {
      const sitting = this.motion.posture
      const drop = this.frame === 'body' ? 0 : sitting?.drop ?? 0
      k.target.set(0, this.h * a[0] - drop, this.frame === 'body' ? (sitting ? .11 : 0) : 0.022 * this.h)
      c.position.copy(k.target).add(new V(0, 0, (this.height(c.aspect) * 0.5) / Math.tan(T.MathUtils.degToRad(c.fov / 2))))
      if (sitting && this.frame !== 'face') c.position.y += .22
      c.lookAt(k.target)
    }
    k.update()
    this.dirty = true
  }

  zoom(mult: number): void {
    this.camera.position.sub(this.controls.target).multiplyScalar(mult).add(this.controls.target)
    this.controls.update()
  }

  /**
   * Load a model. Bundled → bundled switches keep the current expression,
   * gaze and camera; any other change resets them. Superseded loads reject with StaleLoadError.
   */
  async load(source: ModelSource): Promise<LoadedModel> {
    const token = ++this.loadToken
    const stale = () => token !== this.loadToken || this.disposed
    const b = await source.read()
    if (stale()) throw new StaleLoadError()
    const manager = new T.LoadingManager()
    manager.setURLModifier((url) => {
      if (/^blob:|^data:/i.test(url)) return url
      throw Error('VRM must contain all textures and buffers.')
    })
    const loader = new GLTFLoader(manager)
    loader.register((parser) => new VRMLoaderPlugin(parser))
    const gltf = await loader.parseAsync(b, '')
    const vrm = gltf.userData.vrm as VRM | undefined
    if (stale()) {
      if (vrm) VRMUtils.deepDispose(vrm.scene)
      throw new StaleLoadError()
    }
    if (!vrm?.humanoid) throw Error('This file has no VRM humanoid.')
    VRMUtils.rotateVRM0(vrm)
    const hum = vrm.humanoid
    // Relaxed initial arm pose.
    for (const [side, sign] of [['left', 1], ['right', -1]] as const) {
      hum.getNormalizedBoneNode(`${side}UpperArm`)!.rotation.z = -sign * 1.105
      hum.getNormalizedBoneNode(`${side}LowerArm`)!.rotation.y = -sign * 0.095
    }
    vrm.update(0)
    // Reference pose for procedural motion: the relaxed pose above.
    this.releaseSeat?.()
    this.releaseSeat = null
    if (!source.rose) this.motion.posture = null
    this.motion.attach(vrm, source.key)
    if (this.motion.posture) {
      this.releaseSeat = seatPreview(vrm, this.scene)
      this.seatVisibility()
      this.resetSeatSprings(vrm)
    }
    const meshes: MorphMesh[] = []
    const names = new Set<string>()
    vrm.scene.traverse((o) => {
      o.frustumCulled = false
      const mesh = o as T.Mesh
      if (mesh.isMesh && mesh.morphTargetInfluences?.length) {
        const pairs = Object.entries(mesh.morphTargetDictionary || {})
        for (const [name] of pairs) names.add(name)
        meshes.push({ o: mesh, pairs })
      }
    })
    const head = hum.getRawBoneNode('head')!.getWorldPosition(new V()).y
    const rose = source.rose
    // All eight face primitives share the same morph buffers. Sculpt them once.
    const face = rose && meshes.find(({ o }) => o.morphTargetDictionary?.Fcl_EYE_Joy !== undefined)
    if (face) sculptHappy(face.o)
    const prev = this.vrm
    const change = !prev || !this.rose || !rose
    this.rose = rose
    this.vrm = vrm
    this.cache = {}
    this.meshes = meshes
    this.names = Array.from(names)
    this.scene.add(vrm.scene)
    if (prev) {
      this.scene.remove(prev.scene)
      VRMUtils.deepDispose(prev.scene)
    }
    if (change) {
      this.h = rose ? ROSE_HEIGHT : head * 1.16
      this.reframe()
      this.m = {}
      this.g = [0, 0]
      this.anim = null
    }
    if (vrm.lookAt) vrm.lookAt.autoUpdate = false
    // Morphs driven by VRM expressions; third-party models leave them to the expression manager.
    this.bound = new Set()
    for (const e of vrm.expressionManager?.expressions || [])
      for (const bind of e.binds) {
        const mb = bind as Partial<VRMExpressionMorphTargetBind>
        if (!mb.primitives || mb.index == null) continue
        for (const o of mb.primitives) {
          const dict = o.morphTargetDictionary || {}
          const k = Object.keys(dict).find((n) => dict[n] === mb.index)
          if (k) this.bound.add(k)
        }
      }
    this.nextBlink = performance.now() + 3500
    this.blinkStart = 0
    this.dirty = true
    this.settle = 1
    this.apply(this.m, this.g, 0)
    this.renderer.render(this.scene, this.camera)
    return {
      key: source.key,
      rose,
      title: metaTitle(vrm) || source.label,
      names: this.names,
      expressions: (vrm.expressionManager?.expressions || []).map((e) => e.expressionName),
      hasLookAt: !!vrm.lookAt,
    }
  }

  hasExpression(name: string): boolean {
    return !!this.vrm?.expressionManager?.getExpression(name)
  }

  /**
   * Write weights, gaze and blink into the VRM for one frame.
   * Static pipeline: `vrm.update(0)` exactly as in the Expression Lab baseline.
   * While motion runs, this path never steps spring physics (thumbnails, load).
   */
  apply(input: Weights, g: Gaze, autoBlink: number, opening = this.opening): void {
    if (this.motion.running) this.writeFrame(input, g, autoBlink, opening, 0, false)
    else this.writeFrame(input, g, autoBlink, opening, 0, 'legacy')
  }

  /**
   * One frame of the VRM pipeline: expressions and gaze → humanoid, lookAt, expression
   * manager, node constraints, spring bones (at most once) → raw RoseQuartz morphs last,
   * so VRM expression updates can never overwrite the approved raw morph values.
   */
  private writeFrame(input: Weights, g: Gaze, autoBlink: number, opening: number, dt: number, physics: boolean | 'legacy'): void {
    const vrm = this.vrm
    if (!vrm) return
    if (this.rose) input = happyLids(input, opening)
    const { weights: m, blink } = evaluateFrame(input, autoBlink, this.rose, opening)
    const em = vrm.expressionManager
    if (em) {
      em.resetValues()
      for (const [k, w] of Object.entries(m)) if (k.startsWith('@')) em.setValue(k.slice(1), w)
    }
    if (vrm.lookAt) {
      vrm.lookAt.yaw = g[0] * 56
      vrm.lookAt.pitch = g[1] * 46
    }
    if (!this.rose && em && blink > 0) em.setValue('blink', blink)
    if (physics === 'legacy') vrm.update(0)
    else {
      // Same order as VRM.update() in three-vrm 3.6.1, with spring bones optional.
      vrm.humanoid.update()
      vrm.lookAt?.update(dt)
      em?.update()
      vrm.nodeConstraintManager?.update()
      if (physics) vrm.springBoneManager?.update(dt)
      vrm.materials?.forEach((mat) => (mat as { update?: (d: number) => void }).update?.(dt))
    }
    for (const { o, pairs } of this.meshes) {
      const a = o.morphTargetInfluences!
      for (const [k, i] of pairs) {
        if (this.rose) a[i] = roseInfluence(m, k, blink)
        else if (!this.bound.has(k) || k in m) a[i] = clamp(m[k] || 0, 0, 1)
      }
    }
  }

  /** Set the expression target; `ms > 0` interpolates with smoothstep. */
  target(m: Weights, g: Gaze, ms = 0): void {
    this.anim = ms ? { from: this.m, to: m, sg: this.g, eg: g, start: performance.now(), ms } : null
    if (!ms) {
      this.m = m
      this.g = g
    }
    this.dirty = true
  }

  private tick = (now: number): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.tick)
    this.controls.update()
    // Hidden tab, or the shared canvas is parked between pages: skip work, resume without a jump.
    if (!this.vrm || document.hidden || !this.canvas.isConnected) {
      this.lastNow = 0 // resume without a time jump
      return
    }
    const dt = this.lastNow ? Math.min(MAX_DT, Math.max(0, (now - this.lastNow) / 1000)) : 0
    this.lastNow = now
    this.behaviorUpdate?.(dt)
    const live = this.motion.running || this.delighted.active
    if (this.wasLive && !live) this.endLive()
    this.wasLive = live
    // Runtime mouth layer (audio lip sync): its own timeline, independent of body motion.
    this.mouthLayer?.update(dt)
    const speaking = !!this.mouthLayer?.active
    if (this.wasSpeaking && !speaking) this.dirty = true // hand the mouth back to the expression
    this.wasSpeaking = speaking

    // 1–2. Procedural body/head motion and skeletal animation (relative to the reference pose).
    const manual = this.g[0] !== 0 || this.g[1] !== 0
    if (this.motion.running) this.motion.update(dt, this.comparing || this.track || manual ? 'locked' : 'free')
    else if (this.delighted.active) this.motion.restorePose()
    if(this.motion.posture===AT_DESK && this.room?.root.visible) supportHands(this.vrm)
    const wasDelighted = this.delighted.active
    if (this.rose && !this.comparing) {
      this.delighted.update(dt, this.motion.player.state(), this.motion.performanceContext,
        this.motion.posture === AT_DESK, speaking)
    } else this.delighted.reset()
    if (wasDelighted && !this.delighted.active) {
      if (this.motion.running) this.motion.applyPose()
      else this.motion.restorePose()
      if (this.motion.posture===AT_DESK && this.room?.root.visible) supportHands(this.vrm)
    }
    this.emitAnimation(now)

    // 5. Blink timing (seeded while Living Idle runs, original timing otherwise).
    let blink = 0
    if (this.auto && now > this.nextBlink && !this.comparing) {
      this.blinkStart = now
      const idleDelay = live ? this.motion.nextBlinkDelay() : null
      this.nextBlink = now + (idleDelay != null ? idleDelay * 1000 : nextBlinkDelay(Math.random()))
    }
    if (live && this.motion.frame.blink && this.auto && !this.blinkStart && !this.comparing) this.blinkStart = now
    if (this.blinkStart) {
      const u = (now - this.blinkStart) / BLINK_MS
      if (u >= 1 || !this.auto) {
        this.blinkStart = 0
        this.dirty = true
      } else blink = blinkCurve(u)
    }
    // 4. Expression interpolation (unchanged).
    if (this.anim) {
      const { from, to, sg, eg, start, ms } = this.anim
      const t = smoothstep(clamp((now - start) / ms, 0, 1))
      this.m = interpolate(from, to, t)
      this.g = eg.map((v, i) => T.MathUtils.lerp(sg[i]!, v, t)) as Gaze
      if (t === 1) {
        this.anim = null
        this.m = to
      }
      this.dirty = true
    }
    if (live || speaking || this.dirty || this.settle > 0 || blink > 0) {
      this.settle = Math.max(0, this.settle - 1)
      this.dirty = false
      // 3. Gaze priority: Compare (neutral) > camera tracking > manual gaze > automatic gaze.
      let g = this.comparing ? ([0, 0] as Gaze) : this.g
      if (this.track && !this.comparing) {
        const d = this.camera.position
          .clone()
          .sub(this.vrm.humanoid.getRawBoneNode('head')!.getWorldPosition(this.headPos).add(new V(0, 0.055, 0)))
        g = [clamp(Math.atan2(d.x, d.z) / 0.94, -1, 1), clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)) / 0.84, -1, 1)]
      }
      const still = g
      if (live && !this.comparing) {
        const f = this.motion.frame
        const free = !this.track && !manual
        const [hy, hp] = this.motion.headOffset()
        // Micro-saccades always; glances only when free; eyes counter the head so the
        // target stays put (camera, manual direction or glance) while the head moves.
        g = [
          clamp(g[0] + f.saccade[0] + (free ? f.glance[0] : 0) - hy / YAW_RANGE, -1, 1),
          clamp(g[1] + f.saccade[1] + (free ? f.glance[1] : 0) - hp / PITCH_RANGE, -1, 1),
        ]
      }
      let m = this.comparing ? {} : this.m
      let opening = this.opening
      if (this.delighted.active && !this.comparing) {
        m = this.delighted.expression(m)
        g = this.delighted.gaze(g, still)
        blink = Math.max(blink, this.delighted.lid)
      }
      // 4b. Lip sync mouth on top of the expression (never stored; Compare stays neutral).
      if (speaking && !this.comparing) ({ weights: m, opening } = this.mouthLayer!.apply(m, this.rose))
      const b = this.comparing ? 0 : blink
      // 6. VRM humanoid, lookAt, expressions, constraints, spring bones; raw morphs last.
      if (live) this.writeFrame(m, g, b, opening, dt, this.springsOn && dt > 0)
      else this.apply(m, g, b, opening)
      if (this.cpu) {
        const sw = this.renderer as SoftwareRenderer
        sw.tween = !!this.anim || live || speaking
        if (live) sw.poseVersion++
      }
      // 7. Render.
      if(this.room?.root.visible) this.room.update(this.camera, this.controls.enabled, dt)
      this.renderer.render(this.scene, this.camera)
    }
  }

  /** Live pipeline ended (idle off, animation finished): rest springs, static pipeline resumes. */
  private endLive(): void {
    this.vrm?.springBoneManager?.reset()
    if (this.cpu) (this.renderer as SoftwareRenderer).poseVersion++
    this.dirty = true
  }

  private resetSeatSprings(vrm: VRM): void {
    vrm.humanoid.update()
    vrm.scene.updateMatrixWorld(true)
    vrm.springBoneManager?.reset()
    if (this.cpu) (this.renderer as SoftwareRenderer).poseVersion++
  }

  setSeated(on: boolean): void {
    const vrm = this.vrm
    if (!vrm || !this.rose || on === !!this.motion.posture) return
    this.releaseSeat?.()
    if (on && this.motion.player.needsStanding) this.motion.player.stop(false)
    this.releaseSeat = on ? seatPreview(vrm, this.scene) : null
    this.seatVisibility()
    this.motion.posture = on ? (this.room?.root.visible ? AT_DESK : SITTING) : null
    this.motion.update(0, 'locked')
    if (!this.motion.running) this.motion.restorePose()
    this.resetSeatSprings(vrm)
    this.lastNow = 0
    this.reframe()
  }

  // ----- Runtime mouth layer (audio lip sync; see src/engine/audio) -----

  /** Attach a mouth layer (or null). It survives model loads, so outfit switches keep speaking. */
  setMouthLayer(layer: MouthLayer | null): void {
    this.mouthLayer = layer
    this.dirty = true
  }

  setBehaviorUpdate(update: ((dt: number) => void) | null): void { this.behaviorUpdate = update }

  // ----- Skeletal animation (clips come from src/data/animations or VRMA imports) -----

  playAnimation(id: string, clip: ClipData, options?: PlayOptions): void {
    if (id === 'story.delighted') this.delighted.restart()
    this.motion.player.play(id, clip, options)
    if (!this.wasLive) this.lastNow = 0
    this.dirty = true
  }
  stopAnimation(fade = true): void {
    this.motion.player.stop(fade)
    if (!fade && this.delighted.active) {
      this.delighted.reset()
      if (this.motion.running) this.motion.applyPose()
      else this.motion.restorePose()
    }
    this.dirty = true
  }
  setAnimationPaused(on: boolean): void {
    this.motion.player.setPaused(on)
    this.dirty = true
  }
  seekAnimation(t: number): void {
    this.delighted.restart()
    this.motion.player.seek(t)
    this.dirty = true
  }
  setAnimationSpeed(v: number): void { this.motion.player.setSpeed(v) }
  setAnimationLoop(on: boolean): void { this.motion.player.setLoop(on) }
  animationState(): AnimationState { return this.motion.player.state() }

  /** Stop any animation immediately and return to the reference pose (idle restarts if on). */
  resetPose(): void {
    this.delighted.reset()
    this.motion.player.stop(false)
    this.motion.reset()
    this.vrm?.springBoneManager?.reset()
    this.lastNow = 0
    if (this.cpu) (this.renderer as SoftwareRenderer).poseVersion++
    this.dirty = true
  }

  /** Subscribe to playback state: immediately on changes, ~10×/s while playing. */
  onAnimationState(fn: (s: AnimationState) => void): () => void {
    this.animListeners.add(fn)
    fn(this.motion.player.state())
    return () => this.animListeners.delete(fn)
  }

  private emitAnimation(now: number): void {
    const player = this.motion.player
    const changed = player.version !== this.animVersion
    if (!changed && !(player.active && now - this.animEmitAt > 100)) return
    this.animVersion = player.version
    this.animEmitAt = now
    const st = player.state()
    for (const fn of this.animListeners) fn(st)
  }

  // ----- Living Idle commands (values come from the app; see src/data/motions) -----

  configureIdle(config: IdleConfig): void {
    this.motion.configureIdle(config)
    const springs = config.physics.springs
    if (springs !== this.springsOn) {
      this.springsOn = springs
      if (!springs && this.motion.running) this.vrm?.springBoneManager?.reset()
    }
    this.dirty = true
  }

  setIdleEnabled(on: boolean): void {
    this.motion.setEnabled(on)
    if (!this.wasLive) this.lastNow = 0
    // When nothing else keeps the live pipeline running, the next frame calls endLive():
    // exact reference pose, rested springs, static Expression Lab pipeline.
    this.dirty = true
  }

  setIdlePaused(on: boolean): void {
    this.motion.setPaused(on)
    this.dirty = true
  }

  resetIdle(): void {
    this.motion.reset()
    this.vrm?.springBoneManager?.reset()
    this.lastNow = 0
    if (this.cpu) (this.renderer as SoftwareRenderer).poseVersion++
    this.dirty = true
  }

  /** Background + character composited into a new canvas (PNG snapshot). */
  snapshot(): HTMLCanvasElement {
    this.renderer.render(this.scene, this.camera)
    const c = document.createElement('canvas')
    c.width = this.canvas.width
    c.height = this.canvas.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(this.back, 0, 0)
    ctx.drawImage(this.canvas, 0, 0)
    return c
  }

  /** 224×224 face thumbnail (WebP data URL), cached per key until the next model load. */
  thumbnail(key: string, m: Weights, g: Gaze = [0, 0], opening = 1): string {
    const hit = this.cache[key]
    if (hit) return hit
    if (!this.vrm) return ''
    const rc = new T.PerspectiveCamera(14.2, 1, 0.02, 50)
    rc.position.set(0, this.h * 0.875, this.h * 0.655)
    rc.lookAt(0, this.h * 0.875, 0)
    // Thumbnails use the reference pose and never step physics or motion time.
    const live = this.motion.running
    if (live) {
      this.motion.restorePose()
      if (this.cpu) (this.renderer as SoftwareRenderer).poseVersion++
    }
    this.apply(m, g, 0, opening)
    const r = this.renderer, ratio = r.getPixelRatio(), a = 224 / ratio
    r.setScissor(0, 0, a, a)
    r.setScissorTest(true)
    r.setViewport(0, 0, a, a)
    const room = this.room?.root.visible ? this.room.root : null
    if(room)room.visible=false
    r.render(this.scene, rc)
    if(room)room.visible=true
    const c = document.createElement('canvas')
    c.width = c.height = 224
    c.getContext('2d')!.drawImage(this.canvas, 0, this.canvas.height - 224, 224, 224, 0, 0, 224, 224)
    r.setScissorTest(false)
    r.setViewport(0, 0, this.canvas.width / ratio, this.canvas.height / ratio)
    if (live) this.motion.applyPose()
    if (this.motion.posture===AT_DESK && this.room?.root.visible) supportHands(this.vrm)
    this.dirty = true
    return (this.cache[key] = c.toDataURL('image/webp', 0.94))
  }

  forgetThumbnail(key: string): void {
    delete this.cache[key]
  }

  /** Release GPU resources, listeners, observers and the render loop; removes both canvases. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.loadToken++
    cancelAnimationFrame(this.raf)
    Viewer.live--
    Viewer.loops--
    this.observer.disconnect()
    this.controls.removeEventListener('change', this.onChange)
    this.controls.removeEventListener('start', this.onStart)
    this.controls.removeEventListener('end', this.onEnd)
    this.controls.dispose()
    this.room?.dispose()
    this.room = null
    this.roomLoad=null
    this.releaseSeat?.()
    this.releaseSeat = null
    if (this.vrm) {
      this.scene.remove(this.vrm.scene)
      VRMUtils.deepDispose(this.vrm.scene)
      this.vrm = null
    }
    this.motion.player.stop(false)
    this.motion.detach()
    this.animListeners.clear()
    this.meshes = []
    this.cache = {}
    this.renderer.dispose?.()
    if (this.renderer instanceof T.WebGLRenderer) this.renderer.forceContextLoss()
    this.canvas.remove()
    this.back.remove()
  }

  get isDisposed(): boolean { return this.disposed }

  /** Diagnostics used by tests and the debug hook. */
  debugState() {
    const face = this.meshes[0]
    const influences: Record<string, number> = {}
    if (face) for (const [k, i] of face.pairs) influences[k] = face.o.morphTargetInfluences![i]!
    return {
      rose: this.rose,
      frame: this.frame,
      opening: this.opening,
      target: { ...this.m },
      gaze: [...this.g] as Gaze,
      animating: !!this.anim,
      influences,
      cpu: this.cpu,
      camera: this.camera.position.toArray(),
      cameraTarget: this.controls.target.toArray(),
    }
  }
}
