// RoseQuartz viewer: Three.js scene, camera presets, VRM loading, lighting,
// gaze, auto-blink, expression interpolation, thumbnails and snapshots.
// Framework independent: React (or anything else) drives it through methods.
// Ported from the v1.1B Smile reference (rq/engine.js).
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMExpressionMorphTargetBind } from '@pixiv/three-vrm'
import { drawBackground } from './background.ts'
import { FOV, ROSE_HEIGHT, framedHeight, viewFor } from './camera.ts'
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
import { SoftwareRenderer } from './SoftwareRenderer.ts'
import { DEFAULT_LIGHT, type Frame, type LightSettings, type LoadedModel, type ModelSource, type RendererLike } from './types.ts'

const V = T.Vector3
const clamp = T.MathUtils.clamp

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

  vrm: VRM | null = null
  rose = false
  names: string[] = []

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
  private readonly headPos = new V()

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

  resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h || this.disposed) return
    const last = this.camera.aspect
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(
      Math.min(Math.max(window.devicePixelRatio || 1, this.cpu ? 1.45 : 1), 2, (this.cpu ? 1520 : 2200) / Math.max(w, h)),
    )
    this.renderer.setSize(w, h, false)
    this.back.width = this.canvas.width
    this.back.height = this.canvas.height
    drawBackground(this.back, this.settings.theme)
    if (this.h && last !== this.camera.aspect) this.reframe(true, last)
    this.dirty = true
  }

  private view() {
    return viewFor(this.frame, window.innerWidth, this.canvas.clientHeight)
  }
  private height(aspect: number) {
    return framedHeight(this.view(), aspect, this.h)
  }

  setFrame(frame: Frame): void {
    this.frame = frame
    this.reframe()
  }

  reframe(resize = false, last = 1): void {
    const c = this.camera, k = this.controls, a = this.view()
    k.minDistance = this.h * 0.158
    k.maxDistance = this.h * 5.2
    if (resize) c.position.sub(k.target).multiplyScalar(this.height(c.aspect) / this.height(last)).add(k.target)
    else {
      k.target.set(0, this.h * a[0], this.frame === 'body' ? 0 : 0.022 * this.h)
      c.position.copy(k.target).add(new V(0, 0, (this.height(c.aspect) * 0.5) / Math.tan(T.MathUtils.degToRad(c.fov / 2))))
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

  /** Write weights, gaze and blink into the VRM for one frame. */
  apply(input: Weights, g: Gaze, autoBlink: number, opening = this.opening): void {
    const vrm = this.vrm
    if (!vrm) return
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
    vrm.update(0)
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
    if (!this.vrm || document.hidden) return
    let blink = 0
    if (this.auto && now > this.nextBlink && !this.comparing) {
      this.blinkStart = now
      this.nextBlink = now + nextBlinkDelay(Math.random())
    }
    if (this.blinkStart) {
      const u = (now - this.blinkStart) / BLINK_MS
      if (u >= 1 || !this.auto) {
        this.blinkStart = 0
        this.dirty = true
      } else blink = blinkCurve(u)
    }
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
    if (this.dirty || this.settle > 0 || blink > 0) {
      this.settle = Math.max(0, this.settle - 1)
      this.dirty = false
      let g = this.comparing ? ([0, 0] as Gaze) : this.g
      if (this.track && !this.comparing) {
        const d = this.camera.position
          .clone()
          .sub(this.vrm.humanoid.getRawBoneNode('head')!.getWorldPosition(this.headPos).add(new V(0, 0.055, 0)))
        g = [clamp(Math.atan2(d.x, d.z) / 0.94, -1, 1), clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)) / 0.84, -1, 1)]
      }
      this.apply(this.comparing ? {} : this.m, g, this.comparing ? 0 : blink)
      if (this.cpu) (this.renderer as SoftwareRenderer).tween = !!this.anim
      this.renderer.render(this.scene, this.camera)
    }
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
    this.apply(m, g, 0, opening)
    const r = this.renderer, ratio = r.getPixelRatio(), a = 224 / ratio
    r.setScissor(0, 0, a, a)
    r.setScissorTest(true)
    r.setViewport(0, 0, a, a)
    r.render(this.scene, rc)
    const c = document.createElement('canvas')
    c.width = c.height = 224
    c.getContext('2d')!.drawImage(this.canvas, 0, this.canvas.height - 224, 224, 224, 0, 0, 224, 224)
    r.setScissorTest(false)
    r.setViewport(0, 0, this.canvas.width / ratio, this.canvas.height / ratio)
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
    if (this.vrm) {
      this.scene.remove(this.vrm.scene)
      VRMUtils.deepDispose(this.vrm.scene)
      this.vrm = null
    }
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
