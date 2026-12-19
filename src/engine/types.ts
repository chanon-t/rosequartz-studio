import type * as T from 'three'

/** Subset of WebGLRenderer used by the viewer; implemented by the CPU fallback too. */
export interface RendererLike {
  setClearColor(color: number, alpha: number): void
  setPixelRatio(ratio: number): void
  getPixelRatio(): number
  setSize(width: number, height: number, updateStyle?: boolean): void
  setScissor(x: number, y: number, width: number, height: number): void
  setScissorTest(enabled: boolean): void
  setViewport(x: number, y: number, width: number, height: number): void
  render(scene: T.Scene, camera: T.Camera): void
  dispose?(): void
}

export type Frame = 'face' | 'bust' | 'body'

export interface LightSettings {
  /** Index into BACKGROUNDS. */
  theme: number
  /** 30–160 (%). */
  brightness: number
  /** −140…140 degrees. */
  angle: number
}

export const DEFAULT_LIGHT: Readonly<LightSettings> = { theme: 0, brightness: 100, angle: -30 }

/**
 * A model to load. `rose` marks a bundled RoseQuartz outfit: raw Fcl_* morphs,
 * fixed 1.57 m framing and RoseQuartz lid/mouth rules. Third-party VRMs use VRM expressions.
 */
export interface ModelSource {
  rose: boolean
  /** Stable id: outfit id for bundled models, `local` for files. */
  key: string
  label: string
  read(): Promise<ArrayBuffer>
}

export interface LoadedModel {
  key: string
  rose: boolean
  /** VRM meta name/title, if any. */
  title: string
  /** All morph target names in mesh order. */
  names: string[]
  /** VRM expression names (presets + custom). */
  expressions: string[]
  hasLookAt: boolean
}
