// Session configuration shared by Characters, Scenes, Live Simulation and the future Live
// Studio. It stores the operator's choices by backend ID; resolveSelection() validates them
// against the backend catalog (characters, visual profiles, scenes) and fills in defaults.
// Nothing here names a particular character, outfit or scene.
import type { AssetRef, Character, Outfit, Scene, ScenePose, SessionEngine, ShowSelection, VisualSnapshot, VoiceProfile } from '../api/types.ts'
import { assetBytes, assetKey } from '../assets/registry.ts'
import type { LightSettings, ModelSource } from '../engine/types.ts'
import type { StageLook } from '../runtime/AvatarRuntime.ts'
import { findCharacter } from './catalog.ts'
import { expressionProfile, motionProfile, type ExpressionProfile, type MotionProfile } from './profiles.ts'
import { sceneCameras, sceneRuntime, sceneUnavailable, type CameraOption, type SceneRuntime } from './scenes.ts'

export type Pose = ScenePose
export type OutputAspect = '9:16' | '16:9'

export interface SessionConfig {
  show?: ShowSelection
  /** Display setting shared with the output URL, never sent to the session API. */
  podcastCaptions: boolean
  /** Backend character ID ('' = first active character). */
  characterId: string
  /** Outfit ID in the character's visual profile ('' = the profile's default). */
  outfitId: string
  /** Backend scene ID ('' = first usable scene). */
  sceneId: string
  pose: Pose
  /** Scene camera preset ID. */
  camera: string
  aspect: OutputAspect
  /** Voice profile ID ('' = the character's default voice). */
  voiceId: string
  /** Live Simulation engine: mock (no cost) or real AI. */
  engine: SessionEngine
}

export const DEFAULT_SESSION: Readonly<SessionConfig> = {
  podcastCaptions: true,
  characterId: '',
  outfitId: '',
  sceneId: '',
  pose: 'sitting',
  camera: 'medium',
  aspect: '9:16',
  voiceId: '',
  engine: 'mock',
}

export const ASPECTS: { id: OutputAspect; label: string }[] = [
  { id: '9:16', label: 'Portrait 9:16' },
  { id: '16:9', label: 'Landscape 16:9' },
]

const str = (v: unknown, max = 100): string => (typeof v === 'string' ? v.slice(0, max) : '')

export function sanitizeSession(input: unknown): SessionConfig {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d)
  const show = o.show && typeof o.show === 'object' ? o.show as Record<string, unknown> : null
  return {
    ...(show?.template === 'podcast' ? { show: { template: 'podcast' as const, episodeId: str(show.episodeId), layout: pick(show.layout, ['framed', 'fullscreen'] as const, 'framed') } } : {}),
    podcastCaptions: o.podcastCaptions !== false,
    characterId: str(o.characterId),
    outfitId: str(o.outfitId),
    sceneId: str(o.sceneId),
    pose: pick(o.pose, ['sitting', 'standing'] as const, DEFAULT_SESSION.pose),
    camera: str(o.camera) || DEFAULT_SESSION.camera,
    aspect: pick(o.aspect, ['9:16', '16:9'] as const, DEFAULT_SESSION.aspect),
    voiceId: str(o.voiceId),
    engine: pick(o.engine, ['mock', 'ai'] as const, DEFAULT_SESSION.engine),
  }
}

/** A validated, fully resolved selection ready to stage or to start a session with. */
export interface Selection {
  character: Character
  outfit: Outfit | null
  expression: ExpressionProfile
  motion: MotionProfile
  voice: VoiceProfile | null
  scene: Scene | null
  runtime: SceneRuntime | null
  pose: Pose
  /** Poses the scene allows for this character. */
  poses: Pose[]
  camera: CameraOption | null
  cameras: CameraOption[]
  /** Why this selection cannot be staged or started (empty when it can). */
  problems: string[]
}

export function resolveSelection(c: SessionConfig, characters: readonly Character[], scenes: readonly Scene[], ctx: { cpu: boolean }): Selection | null {
  const active = characters.filter((x) => x.status === 'active')
  const character = findCharacter(active, c.characterId) ?? active[0]
  if (!character) return null
  const problems: string[] = []
  const vp = character.visualProfile
  if (!vp) problems.push(character.name + ' has no visual profile yet')
  const outfit = vp ? (vp.outfits.find((o) => o.id === c.outfitId) ?? vp.outfits.find((o) => o.id === vp.defaultOutfitId) ?? vp.outfits[0] ?? null) : null
  const expression = expressionProfile(vp?.expressionProfileId)
  const motion = motionProfile(vp?.motionProfileId)
  const voice = character.voices.find((v) => v.id === c.voiceId) ?? character.voices.find((v) => v.id === character.defaultVoiceId) ?? character.voices[0] ?? null
  const usable = scenes.filter((s) => !sceneUnavailable(s, { ...ctx, motion }))
  const scene = scenes.find((s) => s.id === c.sceneId && usable.includes(s)) ?? usable[0] ?? null
  if (!scene) problems.push(scenes.length ? 'No scene can be rendered for this character here' : 'The backend scene catalog is empty')
  const runtime = scene ? sceneRuntime(scene) : null
  let poses: Pose[] = scene ? scene.poses.filter((p) => p !== 'sitting' || motion.seated) : []
  if (runtime?.seatedOnly) poses = poses.filter((p) => p === 'sitting')
  const pose = poses.includes(c.pose) ? c.pose : (poses[0] ?? 'standing')
  if (scene && !poses.length) problems.push(scene.name + ' supports no pose for this character')
  const cameras = scene ? sceneCameras(scene) : []
  const camera = cameras.find((x) => x.id === c.camera) ?? cameras.find((x) => x.id === 'medium') ?? cameras[0] ?? null
  return { character, outfit, expression, motion, voice, scene, runtime, pose, poses, camera, cameras, problems }
}

/** A registry VRM as a model source. Bytes are verified and cached by the asset registry. */
export function registryModel(ref: AssetRef, label: string, expression: ExpressionProfile): ModelSource {
  return {
    rose: expression.rose,
    key: 'asset:' + assetKey(ref),
    label,
    // A copy, so the parser can never alter the cached verified bytes.
    read: async () => (await assetBytes(ref)).slice(0),
  }
}

interface LookParts {
  characterName: string
  outfitName: string
  model: AssetRef
  expression: ExpressionProfile
  motion: MotionProfile
  scene: Scene
  pose: Pose
  camera: CameraOption
}

function look(p: LookParts, light: LightSettings, orbit: boolean): StageLook {
  const rt = sceneRuntime(p.scene)
  return {
    model: registryModel(p.model, `${p.characterName} · ${p.outfitName}`, p.expression),
    room: rt.room(p.scene),
    seated: p.pose === 'sitting' && p.motion.seated,
    frame: p.camera.frame,
    light,
    orbit,
    idle: p.motion.idle(),
  }
}

/** The runtime look for a resolved selection, or null when it cannot be staged. */
export function lookFor(sel: Selection, light: LightSettings, orbit: boolean): StageLook | null {
  if (!sel.outfit || !sel.scene || !sel.camera || sel.problems.length) return null
  return look({ characterName: sel.character.name, outfitName: sel.outfit.name, model: sel.outfit.model, expression: sel.expression, motion: sel.motion, scene: sel.scene, pose: sel.pose, camera: sel.camera }, light, orbit)
}

/** The look of an active session: its immutable visual snapshot, never the mutable profile. */
export function lookForSnapshot(v: VisualSnapshot, characterName: string, pose: Pose, cameraId: string, light: LightSettings): StageLook | null {
  const cameras = sceneCameras(v.scene)
  const camera = cameras.find((c) => c.id === cameraId) ?? cameras[0]
  if (!camera) return null
  return look({ characterName, outfitName: v.outfitId, model: v.model, expression: expressionProfile(v.expressionProfileId), motion: motionProfile(v.motionProfileId), scene: v.scene, pose, camera }, light, false)
}

export function describeSelection(sel: Selection | null, aspect: OutputAspect): string {
  if (!sel) return 'No character available'
  return [sel.character.name, sel.outfit?.name, sel.scene?.name, sel.camera?.label, aspect].filter(Boolean).join(' · ')
}
