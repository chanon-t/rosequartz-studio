// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModelSource } from '../src/engine/types.ts'
import { StaleLoadError, Viewer } from '../src/engine/Viewer.ts'
import { AvatarRuntime } from '../src/runtime/AvatarRuntime.ts'
import { ViewerHost } from '../src/playground/Stage.tsx'

// --- minimal browser stubs (jsdom has no canvas, rAF queue or ResizeObserver) ---
const frames = new Map<number, FrameRequestCallback>()
let nextId = 1
let observers = 0
function ctx2d(canvas: HTMLCanvasElement) {
  const noop = () => {}
  return new Proxy(
    { canvas },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<string | symbol, unknown>)[prop]
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop: noop })
        if (prop === 'createImageData') return (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
        if (prop === 'getImageData') return (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
        return noop
      },
      set: () => true,
    },
  )
}
beforeEach(() => {
  frames.clear()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    const id = nextId++
    frames.set(id, cb)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() { observers++ }
      disconnect() { observers-- }
      unobserve() {}
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    return kind === '2d' ? (ctx2d(this) as unknown as CanvasRenderingContext2D) : null
  } as typeof HTMLCanvasElement.prototype.getContext)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
const flush = () => {
  const due = [...frames.entries()]
  frames.clear()
  for (const [, cb] of due) cb(performance.now())
}

describe('viewer lifecycle', () => {
  it('Strict Mode mount leaves one canvas pair, one viewer and one render loop', () => {
    const seen: (Viewer | null)[] = []
    const { container, unmount } = render(
      <StrictMode>
        <ViewerHost forceCpu onViewer={(v) => seen.push(v)} onStartError={(e) => { throw new Error(e) }} />
      </StrictMode>,
    )
    expect(container.querySelectorAll('canvas').length).toBe(2)
    expect(container.querySelectorAll('canvas#view').length).toBe(1)
    expect(Viewer.live).toBe(1)
    expect(Viewer.loops).toBe(1)
    expect(frames.size).toBe(1)
    flush()
    flush()
    expect(frames.size).toBe(1)
    const active = seen.filter(Boolean) as Viewer[]
    expect(active.filter((v) => !v.isDisposed)).toHaveLength(1)
    expect(seen.at(-1)).toBe(active.at(-1))
    unmount()
    expect(Viewer.live).toBe(0)
    expect(Viewer.loops).toBe(0)
    expect(frames.size).toBe(0)
    expect(observers).toBe(0)
    expect(container.querySelectorAll('canvas').length).toBe(0)
  })

  it('repeated remounts do not leak loops, canvases or observers', () => {
    for (let i = 0; i < 6; i++) {
      const { container, unmount } = render(
        <StrictMode>
          <ViewerHost forceCpu onViewer={() => {}} onStartError={() => {}} />
        </StrictMode>,
      )
      flush()
      expect(document.querySelectorAll('canvas#view').length).toBe(1)
      expect(container.querySelectorAll('canvas').length).toBe(2)
      expect(Viewer.loops).toBe(1)
      expect(frames.size).toBe(1)
      unmount()
    }
    expect(Viewer.live).toBe(0)
    expect(frames.size).toBe(0)
    expect(observers).toBe(0)
  })

  it('reuses the full canvas across composed shows and clears the camera gate in classic mode', () => {
    const rt = new AvatarRuntime({ forceCpu: true })
    Object.defineProperties(rt.viewer.canvas, {
      clientWidth: { value: 360, configurable: true },
      clientHeight: { value: 640, configurable: true },
    })
    const a = document.createElement('div'), b = document.createElement('div')
    const canvas = rt.viewer.canvas
    const gate = { left: .05, top: .50, width: .8, height: .5 }
    const detach = rt.attach(a, gate)
    expect(a.querySelector('#view')).toBe(canvas)
    expect(rt.viewer.camera.view).toMatchObject({ enabled: true, width: 360, height: 640, offsetX: -18, offsetY: -320 })
    expect(canvas.width / canvas.height).toBeCloseTo(360/640, 2)
    expect(Viewer.loops).toBe(1)
    const detachClassic = rt.attach(b)
    detach()
    expect(b.querySelector('#view')).toBe(canvas)
    expect(rt.viewer.camera.view?.enabled).toBe(false)
    expect(rt.viewer.camera.aspect).toBeCloseTo(360/640)
    expect(Viewer.loops).toBe(1)
    detachClassic()
    rt.dispose()
    expect(Viewer.live).toBe(0)
    expect(Viewer.loops).toBe(0)
  })

  it('a load finishing after disposal is discarded', async () => {
    const host = document.createElement('div')
    const v = new Viewer({ container: host, forceCpu: true })
    let resolve!: (b: ArrayBuffer) => void
    const src: ModelSource = { rose: true, key: 'sweet', label: 'Sweet Poison', read: () => new Promise((r) => (resolve = r)) }
    const p = v.load(src)
    v.dispose()
    resolve(new ArrayBuffer(8))
    await expect(p).rejects.toBeInstanceOf(StaleLoadError)
    expect(host.children.length).toBe(0)
  })

  it('an outdated load is discarded when a newer one starts', async () => {
    const v = new Viewer({ container: document.createElement('div'), forceCpu: true })
    let first!: (b: ArrayBuffer) => void
    const p1 = v.load({ rose: true, key: 'maid', label: 'Maid', read: () => new Promise((r) => (first = r)) })
    void v.load({ rose: true, key: 'base', label: 'Original', read: () => new Promise(() => {}) }).catch(() => {})
    const check = expect(p1).rejects.toBeInstanceOf(StaleLoadError)
    await act(async () => first(new ArrayBuffer(8)))
    await check
    v.dispose()
  })
})
