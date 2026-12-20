// Types mirrored from the RoseQuartz backend (rosequartz-api: src/contracts.ts,
// src/asset-contracts.ts, src/database.ts). The backend is the source of truth; keep these in
// step with docs/api.md and docs/assets.md.

export type TtsProviderId = 'paxa' | 'cartesia' | 'gemini'

export interface VoiceProfile {
  id: string
  name: string
  provider: TtsProviderId
  model: string
  voiceId: string
  instruction?: string
}

export interface AssetRef {
  assetId: string
  version: string
}

export interface Outfit {
  id: string
  name: string
  model: AssetRef
  thumbnail?: AssetRef
}

export interface VisualProfile {
  outfits: Outfit[]
  defaultOutfitId: string
  expressionProfileId: string
  motionProfileId: string
  animations: AssetRef[]
}

export interface Character {
  _id: string
  slug: string
  name: string
  instruction: string
  behaviorInstruction: string
  avatarId: string
  llm: { model: string }
  voices: VoiceProfile[]
  defaultVoiceId: string
  visualProfile?: VisualProfile
  status: 'active' | 'inactive'
  createdAt?: string
  updatedAt?: string
}

/** Body accepted by PUT /v1/characters/:id (strict on the backend). */
export type CharacterInput = Pick<
  Character,
  'slug' | 'name' | 'instruction' | 'behaviorInstruction' | 'avatarId' | 'llm' | 'voices' | 'defaultVoiceId' | 'visualProfile' | 'status'
>

export type ScenePose = 'sitting' | 'standing'
export type SceneRuntimeId = 'simple' | 'lavender-v1' | 'glb'

export interface Scene {
  id: string
  name: string
  description?: string
  runtime: SceneRuntimeId
  asset?: AssetRef
  thumbnail?: AssetRef
  poses: ScenePose[]
  cameras: string[]
}

export interface AssetDownload {
  assetId: string
  version: string
  mimeType: string
  bytes: number
  sha256: string
  /** Absolute signed GCS URL, or an API-relative path for local storage. Never persist. */
  url: string
  expiresAt: string | null
}

export interface Health {
  status: string
  mode: string
  aiEngineEnabled: boolean
  realAiEnabled: boolean
  availableSessionModes: string[]
  liveEnabled: boolean
  defaultSessionMode: string
  defaultEngine: SessionEngine
  media: 'gcs' | 'local'
  assets: 'gcs' | 'local'
}

export interface TtsProvider {
  id: TtsProviderId
  name: string
  defaultModel: string
  configured: boolean
  catalog: 'remote' | 'static'
  catalogAvailable: boolean
  previewEnabled: boolean
  supportsInstruction: boolean
  supportsCustomVoiceId: boolean
}

export interface CatalogVoice {
  id: string
  name: string
  provider: TtsProviderId
  model: string
  description?: string
  language?: string
  gender?: string
}

export interface VoicePage {
  voices: CatalogVoice[]
  nextCursor: string | null
}

export interface PreviewInput {
  provider: TtsProviderId
  model: string
  voiceId: string
  text: string
  instruction?: string
}

// ----- live sessions -----

export type SessionMode = 'test' | 'live'
export type SessionEngine = 'ai' | 'mock'
export type AspectRatio = '9:16' | '16:9' | '1:1'

export interface SessionConfiguration {
  assetMode: 'bundled' | 'registry'
  outfitId: string
  sceneId: string
  cameraPreset: string
  aspectRatio: AspectRatio
  pose: ScenePose
}

export interface SessionInput {
  characterId: string
  voiceId?: string
  mode: SessionMode
  engine: SessionEngine
  configuration: Partial<SessionConfiguration> & { assetMode: 'registry' }
}

export interface VisualSnapshot {
  outfitId: string
  model: AssetRef
  thumbnail?: AssetRef
  expressionProfileId: string
  motionProfileId: string
  animations: AssetRef[]
  scene: Scene
}

export interface CharacterSnapshot {
  name: string
  avatarId: string
  model: string
  voice: VoiceProfile
  routerModel: string
  visual?: VisualSnapshot
}

export type SessionStatus = 'active' | 'ended' | 'failed'

export interface Session {
  _id: string
  characterId: string
  mode: SessionMode
  engine: SessionEngine
  eventSource: 'mock' | 'tiktok'
  configuration: SessionConfiguration
  characterSnapshot: CharacterSnapshot
  status: SessionStatus
  startedAt: string
  endedAt?: string
}

export type Intent = 'idle' | 'greeting' | 'talking' | 'listening' | 'thinking' | 'laugh' | 'thankYou' | 'surprised'
export type Emotion = 'neutral' | 'happy' | 'relaxed' | 'angry' | 'sad' | 'surprised'

export interface Decision {
  mode: 'speak' | 'react' | 'ignore' | 'defer'
  intent: Intent
  emotion: Emotion
  priority: number
  reason: string
  safe: boolean
}

export type EventType = 'join' | 'comment' | 'like' | 'gift' | 'follow'
export type EventStatus = 'pending' | 'processing' | 'deferred' | 'handled' | 'ignored' | 'blocked' | 'expired' | 'failed' | 'cancelled'

interface EventBase<T extends EventType, P> {
  externalEventId: string
  source: 'mock'
  type: T
  viewer: { id: string; name: string }
  payload: P
}
export type EventInput =
  | EventBase<'comment', { text: string }>
  | EventBase<'like', { count: number }>
  | EventBase<'gift', { name: string; quantity: number }>
  | EventBase<'join', Record<string, never>>
  | EventBase<'follow', Record<string, never>>

export type LiveEvent = EventInput & {
  _id: string
  sessionId: string
  receivedAt: string
  priority: number
  status: EventStatus
  decision?: Decision
  responseId?: string
}

export type ResponseStatus = 'generating' | 'ready' | 'playing' | 'completed' | 'failed' | 'cancelled'

export interface LiveResponse {
  _id: string
  sessionId: string
  triggerEventIds: string[]
  text?: string
  intent: Intent
  emotion: Emotion
  mode: 'speak' | 'react'
  status: ResponseStatus
  error?: string
  behavior: { intent: Intent; emotion: Emotion; speak: boolean }
  /** `url` is API-relative (/v1/sessions/…/audio). */
  audio: { mimeType: string; bytes: number; durationMs?: number; url: string } | null
  metrics?: Record<string, unknown>
  createdAt: string
  readyAt?: string
  playedAt?: string
  completedAt?: string
}

export interface SessionState {
  session: Session
  statistics: { events: Partial<Record<EventStatus, number>>; responses: Partial<Record<ResponseStatus, number>> }
  currentResponse: LiveResponse | null
}

export type AckStatus = 'playing' | 'completed' | 'failed'
