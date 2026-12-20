// Scene runtimes: how the Studio renders a backend scene definition. Dispatch is by the
// scene's `runtime` type, never by scene ID, so new scenes of a known runtime need no code and
// a new runtime format is one more entry here.
import type { Scene, SceneRuntimeId } from '../api/types.ts'
import { assetJson, assetKey } from '../assets/registry.ts'
import type { Frame } from '../engine/types.ts'
import { isLavenderData, type RoomSource } from '../room/Lavender.ts'
import type { MotionProfile } from './profiles.ts'

export interface SceneRuntime {
  id: SceneRuntimeId
  /** Implemented by this Studio version. */
  supported: boolean
  /** Needs WebGL (the CPU fallback renders the plain stage only). */
  gpu: boolean
  /** Plain-stage background swatches apply. */
  backgrounds: boolean
  /** The runtime seats the avatar (requires a motion profile with seated staging). */
  seatedOnly: boolean
  detail: string
  /** Camera presets this runtime can frame, with labels. Others are not offered. */
  cameras: Record<string, { label: string; frame: Frame }>
  /** Room data to load, or null for the plain stage. */
  room(scene: Scene): RoomSource | null
}

const RUNTIMES: Record<SceneRuntimeId, SceneRuntime> = {
  simple: {
    id: 'simple',
    supported: true,
    gpu: false,
    backgrounds: true,
    seatedOnly: false,
    detail: 'Soft gradient backdrop · adjustable colour',
    cameras: { close: { label: 'Close-up', frame: 'face' }, medium: { label: 'Bust', frame: 'bust' }, wide: { label: 'Full body', frame: 'body' } },
    room: () => null,
  },
  'lavender-v1': {
    id: 'lavender-v1',
    supported: true,
    gpu: true,
    backgrounds: false,
    seatedOnly: true,
    detail: 'Baked room · seated at the desk',
    cameras: { close: { label: 'Close-up', frame: 'face' }, medium: { label: 'Desk', frame: 'bust' }, wide: { label: 'Room', frame: 'body' } },
    room: (scene) => (scene.asset ? registryRoom(scene.asset, scene.name) : null),
  },
  glb: {
    id: 'glb',
    supported: false,
    gpu: true,
    backgrounds: false,
    seatedOnly: false,
    detail: 'GLB scenes are not supported by this Studio version',
    cameras: {},
    room: () => null,
  },
}

export const sceneRuntime = (s: Pick<Scene, 'runtime'>): SceneRuntime => RUNTIMES[s.runtime] ?? RUNTIMES.glb

/** Room data from a registry asset version (verified bytes, then a format check). */
export function registryRoom(ref: { assetId: string; version: string }, label: string): RoomSource {
  return {
    key: 'asset:' + assetKey(ref),
    label,
    async load() {
      const data = await assetJson<unknown>(ref)
      if (!isLavenderData(data)) throw Error(assetKey(ref) + ' is not a Lavender Hour (lavender-v1) scene file')
      return data
    },
  }
}

export interface CameraOption {
  id: string
  label: string
  frame: Frame
}

/** Camera presets of the scene that its runtime can frame, in the scene's order. */
export function sceneCameras(scene: Scene): CameraOption[] {
  const rt = sceneRuntime(scene)
  return scene.cameras.flatMap((id) => (rt.cameras[id] ? [{ id, ...rt.cameras[id] }] : []))
}

/** Why a scene cannot be used right now, or null when it can. */
export function sceneUnavailable(scene: Scene, ctx: { cpu: boolean; motion: MotionProfile | null }): string | null {
  const rt = sceneRuntime(scene)
  if (!rt.supported) return rt.detail
  if (rt.gpu && ctx.cpu) return 'Needs WebGL 2 (CPU renderer active)'
  if (rt.seatedOnly && ctx.motion && !ctx.motion.seated) return "This character's motion profile has no seated staging"
  if (!sceneCameras(scene).length) return 'No camera preset this Studio can frame'
  return null
}
