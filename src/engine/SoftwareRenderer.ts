// CPU rasterizer for browsers without WebGL 2. Uses the same Three.js scene,
// VRM skeleton, textures and live morph weights as the GPU renderer.
// Ported from the v1.1B Smile reference (rq/software.js) without behavioural changes.
import * as T from 'three'
import type { RendererLike } from './types.ts'

interface Tex {
  data: Uint8ClampedArray
  w: number
  h: number
}
interface MeshData {
  /** Pose version the world-space positions were computed for. */
  version: number
  P: Float32Array
  N: Float32Array
  A: Float32Array
}
type AnyMaterial = T.Material & {
  map?: T.Texture | null
  color?: T.Color
  shadeColorFactor?: T.Color
  alphaTest: number
  transparent: boolean
  isOutline?: boolean
}
type DrawableMesh = T.Mesh<T.BufferGeometry, AnyMaterial | AnyMaterial[]> & Partial<Pick<T.SkinnedMesh, 'isSkinnedMesh'>>

const point = new T.Vector3()
const unit = (x: number) => Math.max(0, Math.min(1, x))
const textures = new WeakMap<T.Texture, Tex>()

function texture(mat: AnyMaterial): Tex {
  const map = mat.map
  const im = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined
  if (!map || !im) return { data: new Uint8ClampedArray(16).fill(255), w: 2, h: 2 }
  const cached = textures.get(map)
  if (cached) return cached
  const c = document.createElement('canvas')
  const sz = Math.min(1, 2048 / Math.max(im.width, im.height))
  c.width = Math.max(2, Math.round(im.width * sz))
  c.height = Math.max(2, Math.round(im.height * sz))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(im, 0, 0, c.width, c.height)
  const t = { data: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }
  textures.set(map, t)
  c.width = c.height = 1
  return t
}

function positions(mesh: DrawableMesh): MeshData {
  const a = mesh.geometry.attributes
  const src = a.position!.array as Float32Array
  const P = new Float32Array(src)
  const N = new Float32Array((a.normal?.array as Float32Array | undefined) || src)
  const morphs = mesh.geometry.morphAttributes.position
  const influences = mesh.morphTargetInfluences
  if (morphs && influences)
    for (let i = 0; i < morphs.length; i++) {
      const f = influences[i]
      if (!f) continue
      const d = morphs[i]!.array as Float32Array
      for (let j = 0; j < P.length; j++) P[j]! += f * (mesh.geometry.morphTargetsRelative ? d[j]! : d[j]! - src[j]!)
    }
  const rot = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
  for (let j = 0; j < P.length; j += 3) {
    point.fromArray(P, j)
    if (mesh.isSkinnedMesh) (mesh as unknown as T.SkinnedMesh).applyBoneTransform(j / 3, point)
    point.applyMatrix4(mesh.matrixWorld).toArray(P, j)
    point.fromArray(N, j).applyMatrix3(rot).normalize().toArray(N, j)
  }
  return { version: 0, P, N, A: new Float32Array((P.length / 3) * 4) }
}

function project(d: MeshData, view: T.Matrix4, light: T.Vector3, w: number, h: number, projection: T.Matrix4) {
  const { P, N, A } = d
  const e = view.elements
  const p = projection.elements
  const s = h * 0.5 * p[5]!
  // Match the GPU's off-axis camera projection. The centered projection
  // retains the original square-pixel focal length.
  const cx = w * 0.5 * (1 - p[8]!), cy = h * 0.5 * (1 + p[9]!)
  for (let i = 0, j = 0; i < P.length; i += 3, j += 4) {
    const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!
    const iz = -1 / (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!)
    A[j] = cx + s * (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) * iz
    A[j + 1] = cy - s * (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) * iz
    A[j + 2] = iz
    A[j + 3] = N[i]! * light.x + N[i + 1]! * light.y + N[i + 2]! * light.z
  }
}

function drawMesh(
  mat: AnyMaterial,
  A: Float32Array,
  idx: ArrayLike<number>,
  uv: ArrayLike<number>,
  w: number,
  h: number,
  out: Uint8ClampedArray,
  depth: Float32Array,
  brightness: number,
) {
  const tex = texture(mat), pix = tex.data, tw = tex.w, th = tex.h
  const shade = mat.shadeColorFactor || { r: 0.71, g: 0.68, b: 0.8 }
  const base = mat.color || { r: 1, g: 1, b: 1 }
  const kR = 1 - Math.pow(shade.r, 0.53), kG = 1 - Math.pow(shade.g, 0.53), kB = 1 - Math.pow(shade.b, 0.53)
  const r = Math.sqrt(base.r) * brightness, g = Math.sqrt(base.g) * brightness, b = Math.sqrt(base.b) * brightness
  const blend = mat.transparent
  const alpha = Math.max(0.035, mat.alphaTest || 0) * 255
  const face = /Face_|Body_|EYE/i.test(mat.name)
  for (let i = 0; i < idx.length; i += 3) {
    const u = idx[i]! * 4, v = idx[i + 1]! * 4, t = idx[i + 2]! * 4
    const ax = A[u]!, ay = A[u + 1]!, bx = A[v]!, by = A[v + 1]!, cx = A[t]!, cy = A[t + 1]!
    const minX = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), maxX = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)))
    const minY = Math.max(0, Math.ceil(Math.min(ay, by, cy))), maxY = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)))
    if (minX > maxX || minY > maxY) continue
    const abx = bx - ax, aby = by - ay, acx = cx - ax, acy = cy - ay
    const area = abx * acy - aby * acx
    if (Math.abs(area) < 0.000001 || (mat.side === 0 && area > 0)) continue
    const za = A[u + 2]!, zb = A[v + 2]!, zc = A[t + 2]!
    if (za < 0 || zb < 0 || zc < 0) continue
    const sdx = acy / area, sdy = -acx / area, tdx = -aby / area, tdy = abx / area
    const ia = u / 2, ib = v / 2, ic = t / 2
    for (let y = minY; y <= maxY; y++) {
      let a = sdx * (minX - ax) + sdy * (y - ay), c = tdx * (minX - ax) + tdy * (y - ay)
      for (let x = minX, k = y * w + minX; x <= maxX; x++, k++, a += sdx, c += tdx) {
        const l = 1 - a - c
        if (l < -0.00001 || a < -0.00001 || c < -0.00001) continue
        const z = l * za + a * zb + c * zc
        if (z < depth[k]! - 1e-7) continue
        const f = (l * za) / z, j = (a * zb) / z, p = 1 - f - j
        let U = uv[ia]! * f + uv[ib]! * j + uv[ic]! * p, V = uv[ia + 1]! * f + uv[ib + 1]! * j + uv[ic + 1]! * p
        U = (U - Math.floor(U)) * tw - 0.5
        V = (V - Math.floor(V)) * th - 0.5
        const ix = Math.min(tw - 2, Math.max(0, U | 0)), iy = Math.min(th - 2, Math.max(0, V | 0))
        const dx = unit(U - ix), dy = unit(V - iy), s = (iy * tw + ix) * 4, q = s + tw * 4
        const i0 = (1 - dx) * (1 - dy), i1 = dx * (1 - dy), i2 = (1 - dx) * dy, i3 = dx * dy
        const opa = pix[s + 3]! * i0 + pix[s + 7]! * i1 + pix[q + 3]! * i2 + pix[q + 7]! * i3
        if (opa < alpha) continue
        const lam = (A[u + 3]! * l + A[v + 3]! * a + A[t + 3]! * c) * (area < 0 ? 1 : -1)
        const a0 = blend ? opa / 255 : 1, li = unit(0.52 - lam * 1.65), lit = li * li * (3 - 2 * li)
        const value = a0 * (face ? 1.004 : 0.975 + 0.045 * unit(lam) - lit * 0.067)
        const prev = 1 - a0, idx4 = k * 4
        out[idx4] = (pix[s]! * i0 + pix[s + 4]! * i1 + pix[q]! * i2 + pix[q + 4]! * i3) * r * value * (1 - kR * lit) + out[idx4]! * prev
        out[idx4 + 1] = (pix[s + 1]! * i0 + pix[s + 5]! * i1 + pix[q + 1]! * i2 + pix[q + 5]! * i3) * g * value * (1 - kG * lit) + out[idx4 + 1]! * prev
        out[idx4 + 2] = (pix[s + 2]! * i0 + pix[s + 6]! * i1 + pix[q + 2]! * i2 + pix[q + 6]! * i3) * b * value * (1 - kB * lit) + out[idx4 + 2]! * prev
        out[idx4 + 3] = 255
        depth[k] = z
      }
    }
  }
}

export class SoftwareRenderer implements RendererLike {
  readonly canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private cache = new WeakMap<T.BufferAttribute | T.InterleavedBufferAttribute, MeshData>()
  private ratio = 1
  private thumb = false
  private buf?: ImageData
  private depth?: Float32Array
  private mini?: HTMLCanvasElement
  /** Set while the camera is being dragged: render at half resolution. */
  moving = false
  /** Set while an expression transition runs: render at half resolution. */
  tween = false
  /**
   * Incremented by the viewer whenever bones move (procedural motion, physics).
   * Cached world-space positions from an older pose are recomputed, so skinned or
   * bone-attached meshes never render stale geometry. Static scenes keep the cache.
   */
  poseVersion = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
  }
  setClearColor() {}
  setPixelRatio(r: number) { this.ratio = r }
  getPixelRatio() { return this.ratio }
  setSize(w: number, h: number) {
    this.canvas.width = w * this.ratio
    this.canvas.height = h * this.ratio
  }
  setScissor() {}
  setViewport() {}
  setScissorTest(b: boolean) { this.thumb = b }
  dispose() {
    this.buf = undefined
    this.depth = undefined
    this.mini = undefined
  }

  render(scene: T.Scene, camera: T.PerspectiveCamera) {
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    const quick = !this.thumb && (this.moving || this.tween)
    const w = this.thumb ? 224 : Math.floor(this.canvas.width / (quick ? 2 : 1))
    const h = this.thumb ? 224 : Math.floor(this.canvas.height / (quick ? 2 : 1))
    if (!this.buf || this.buf.width !== w || this.buf.height !== h) {
      this.buf = this.ctx.createImageData(w, h)
      this.depth = new Float32Array(w * h)
    }
    const dir = scene.children.find((o): o is T.DirectionalLight => (o as T.DirectionalLight).isDirectionalLight === true)
    if (!dir) return
    const light = dir.position.clone().normalize()
    const brightness = Math.pow(dir.intensity / 2.14, 0.46)
    const pixels = this.buf.data, depth = this.depth!
    pixels.fill(0)
    depth.fill(0)
    const list: [DrawableMesh, AnyMaterial][] = []
    const current = new Map<T.BufferAttribute | T.InterleavedBufferAttribute, MeshData>()
    scene.traverseVisible((o) => {
      const mesh = o as DrawableMesh
      if (!mesh.isMesh || !mesh.geometry.index) return
      const mat = Array.isArray(mesh.material) ? mesh.material.find((m) => !m.isOutline) : mesh.material
      if (!mat || mat.isOutline || mat.visible === false) return
      list.push([mesh, mat])
    })
    list.sort((a, b) => Number(a[1].transparent) - Number(b[1].transparent) || a[0].renderOrder - b[0].renderOrder)
    for (const [mesh, mat] of list) {
      const key = mesh.geometry.attributes.position!
      let data = current.get(key)
      if (!data) {
        data = this.cache.get(key)
        if (!data || mesh.morphTargetInfluences || data.version !== this.poseVersion) {
          data = positions(mesh)
          data.version = this.poseVersion
          if (!mesh.morphTargetInfluences) this.cache.set(key, data)
        }
        current.set(key, data)
        project(data, camera.matrixWorldInverse, light, w, h, camera.projectionMatrix)
      }
      const uv = (mesh.geometry.attributes.uv?.array as Float32Array | undefined) || new Float32Array(key.count * 2)
      drawMesh(mat, data.A, mesh.geometry.index!.array, uv, w, h, pixels, depth, brightness)
    }
    for (let i = w + 1; i < depth.length - w - 1; i++) {
      const v = depth[i]!
      if (!v) continue
      const near = Math.min(depth[i - 1]!, depth[i + 1]!, depth[i - w]!, depth[i + w]!)
      const amount = unit(((v - near) / (v * v) - 0.004) * 75) * (this.thumb ? 0.31 : 0.61)
      if (amount > 0) {
        const j = i * 4
        pixels[j] = pixels[j]! * (1 - amount) + 64 * amount
        pixels[j + 1] = pixels[j + 1]! * (1 - amount) + 34 * amount
        pixels[j + 2] = pixels[j + 2]! * (1 - amount) + 75 * amount
      }
    }
    if (quick) {
      this.mini ??= document.createElement('canvas')
      this.mini.width = w
      this.mini.height = h
      this.mini.getContext('2d')!.putImageData(this.buf, 0, 0)
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      this.ctx.drawImage(this.mini, 0, 0, this.canvas.width, this.canvas.height)
    } else this.ctx.putImageData(this.buf, 0, this.canvas.height - h)
  }
}
