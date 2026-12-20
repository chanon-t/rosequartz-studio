// Session configuration shared by Live Simulation and the future Live Studio. It describes
// what goes on air (who, wearing what, where, framed how). It knows nothing about where
// viewer events come from: event sources are chosen separately when a session starts.
import { CHARACTER, DEFAULT_OUTFIT, OUTFITS, type Outfit, type OutfitId } from '../data/characters.ts'
import type { Frame, LightSettings } from '../engine/types.ts'
import type { StageLook } from '../runtime/AvatarRuntime.ts'

export type CharacterId = 'airina'
export type SceneId = 'lavender' | 'simple'
export type Pose = 'sitting' | 'standing'
export type CameraPreset = 'close' | 'medium' | 'wide'
export type OutputAspect = '9:16' | '16:9'

export interface SessionConfig {
  characterId: CharacterId
  outfitId: OutfitId
  sceneId: SceneId
  pose: Pose
  camera: CameraPreset
  aspect: OutputAspect
}

export const DEFAULT_SESSION: Readonly<SessionConfig> = {
  characterId: 'airina',
  outfitId: DEFAULT_OUTFIT,
  sceneId: 'lavender',
  pose: 'sitting',
  camera: 'medium',
  aspect: '9:16',
}

export interface CharacterInfo {
  id: CharacterId
  name: string
  tagline: string
  model: string
  heightM: number
  outfits: readonly Outfit[]
}

/** Characters available in the studio. Airina is the only one today. */
export const CHARACTERS: readonly CharacterInfo[] = [
  {
    id: 'airina',
    name: 'Airina',
    tagline: 'Cozy evening streamer',
    model: `${CHARACTER.name} ${CHARACTER.version} · VRM 1.0`,
    heightM: 1.57,
    outfits: OUTFITS,
  },
]

export interface SceneInfo {
  id: SceneId
  name: string
  detail: string
  /** Needs WebGL (the CPU fallback renders the plain stage). */
  gpu: boolean
  /** The scene fixes the pose (desk). */
  seatedOnly: boolean
  /** The background swatches apply. */
  backgrounds: boolean
  cameras: Record<CameraPreset, string>
}

export const SCENES: readonly SceneInfo[] = [
  {
    id: 'lavender',
    name: 'Lavender Hour',
    detail: 'Bedroom studio at dusk · seated at the desk · baked lighting',
    gpu: true,
    seatedOnly: true,
    backgrounds: false,
    cameras: { close: 'Close-up', medium: 'Desk', wide: 'Room' },
  },
  {
    id: 'simple',
    name: 'Simple background',
    detail: 'Soft gradient backdrop · sitting or standing · adjustable colour',
    gpu: false,
    seatedOnly: false,
    backgrounds: true,
    cameras: { close: 'Close-up', medium: 'Bust', wide: 'Full body' },
  },
]

export const CAMERA_FRAME: Record<CameraPreset, Frame> = { close: 'face', medium: 'bust', wide: 'body' }
export const ASPECTS: { id: OutputAspect; label: string }[] = [
  { id: '9:16', label: 'Portrait 9:16' },
  { id: '16:9', label: 'Landscape 16:9' },
]

export const characterById = (id: string): CharacterInfo => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0]!
export const sceneById = (id: string): SceneInfo => SCENES.find((s) => s.id === id) ?? SCENES[0]!

/** Effective pose: the room always seats Airina at the desk. */
export const effectivePose = (c: SessionConfig): Pose => (sceneById(c.sceneId).seatedOnly ? 'sitting' : c.pose)

export function sanitizeSession(input: unknown): SessionConfig {
  const o = (input && typeof input === 'object' ? input : {}) as Partial<SessionConfig>
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
  return {
    characterId: pick(o.characterId, CHARACTERS.map((c) => c.id), DEFAULT_SESSION.characterId),
    outfitId: pick(o.outfitId, OUTFITS.map((x) => x.id), DEFAULT_SESSION.outfitId),
    sceneId: pick(o.sceneId, SCENES.map((s) => s.id), DEFAULT_SESSION.sceneId),
    pose: pick(o.pose, ['sitting', 'standing'] as const, DEFAULT_SESSION.pose),
    camera: pick(o.camera, ['close', 'medium', 'wide'] as const, DEFAULT_SESSION.camera),
    aspect: pick(o.aspect, ['9:16', '16:9'] as const, DEFAULT_SESSION.aspect),
  }
}

/** The runtime look for a session. */
export function lookFor(c: SessionConfig, light: LightSettings, orbit: boolean): StageLook {
  return {
    outfit: c.outfitId,
    room: c.sceneId === 'lavender',
    seated: effectivePose(c) === 'sitting',
    frame: CAMERA_FRAME[c.camera],
    light,
    orbit,
  }
}

export function describeSession(c: SessionConfig): string {
  const outfit = OUTFITS.find((o) => o.id === c.outfitId)?.label ?? c.outfitId
  const scene = sceneById(c.sceneId)
  return `${characterById(c.characterId).name} · ${outfit} · ${scene.name} · ${scene.cameras[c.camera]} · ${c.aspect}`
}
