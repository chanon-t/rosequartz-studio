import type { StoryGesture } from '../engine/behavior/storyGestures.ts'

// Types mirrored from the RoseQuartz backend (rosequartz-api: the Zod DTOs and interfaces under
// src/modules/*). The backend is the source of truth; keep these in step with docs/api.md,
// docs/assets.md and docs/tiktok.md.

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
  show?: ShowSelection
  characterId: string
  voiceId?: string
  mode: SessionMode
  engine: SessionEngine
  configuration: Partial<SessionConfiguration> & { assetMode: 'registry' }
  /** Live sessions only: the broadcasting account's username (optional leading @). */
  tiktokUsername?: string
  /** Prepare a live session without connecting to TikTok yet. */
  prepare?: boolean
  liveInstruction?: string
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
export type EventSource = 'mock' | 'tiktok'

export interface LiveInstructionRevision {
  revision: number
  text: string
  updatedAt: string
}

export interface Session {
  show?: ShowState
  _id: string
  characterId: string
  mode: SessionMode
  engine: SessionEngine
  eventSource: EventSource
  /** Live sessions: normalized username, and the room ID once connected. */
  tiktokUsername?: string
  tiktokRoomId?: string
  broadcastPhase?: 'preview' | 'live'
  previewSpeechId?: string
  liveStartedAt?: string
  liveInstruction?: LiveInstructionRevision
  liveInstructionHistory?: LiveInstructionRevision[]
  configuration: SessionConfiguration
  characterSnapshot: CharacterSnapshot
  status: SessionStatus
  startedAt: string
  endedAt?: string
}

export type Intent = 'idle' | 'greeting' | 'talking' | 'listening' | 'thinking' | 'laugh' | 'thankYou' | 'surprised'
export type Emotion = 'neutral' | 'happy' | 'relaxed' | 'angry' | 'sad' | 'surprised'

export type ShowMemoryScope = 'none' | 'overview' | 'recent' | 'recall'

export interface Decision {
  mode: 'speak' | 'react' | 'ignore' | 'defer'
  intent: Intent
  emotion: Emotion
  priority: number
  reason: string
  safe: boolean
  metrics?: unknown
  showMemoryScope?: ShowMemoryScope
}

export type EventType = 'join' | 'comment' | 'like' | 'gift' | 'follow'
export type EventStatus = 'pending' | 'processing' | 'deferred' | 'handled' | 'ignored' | 'blocked' | 'expired' | 'failed' | 'cancelled'

type RecordedEventType = EventType | 'director_command'
interface EventBase<T extends RecordedEventType, P, S extends EventSource | 'director'> {
  externalEventId: string
  source: S
  type: T
  viewer: { id: string; name: string }
  payload: P
}
type AudienceEvent<S extends EventSource> =
  | EventBase<'comment', { text: string }, S>
  | EventBase<'like', { count: number }, S>
  | EventBase<'gift', { name: string; quantity: number }, S>
  | EventBase<'join', Record<string, never>, S>
  | EventBase<'follow', Record<string, never>, S>

/** Body of POST /sessions/:id/events: mock events only (real events never come from the Studio). */
export type EventInput = AudienceEvent<'mock'>

/** Private, comment-only diagnostics derived by the backend, counting prior comments. */
export interface ViewerBehaviorSnapshot {
  recentComments: number
  repeatedComments: number
  confirmedDisruptive: number
  cooldownUntil?: string
}

/** A recorded event: mock events from the Studio, or real events from the backend connector. */
export type LiveEvent = (AudienceEvent<EventSource> | EventBase<'director_command', { text: string }, 'director'>) & {
  _id: string
  sessionId: string
  receivedAt: string
  occurredAt?: string
  updatedAt?: string
  priority: number
  status: EventStatus
  decision?: Decision
  responseId?: string
  instructionRevision?: number
  viewerBehavior?: ViewerBehaviorSnapshot
}

export type ResponseStatus = 'generating' | 'ready' | 'playing' | 'completed' | 'failed' | 'cancelled'

export interface LiveResponse {
  _id: string
  sessionId: string
  triggerEventIds: string[]
  purpose?: 'preview' | 'narration'
  text?: string
  intent: Intent
  emotion: Emotion
  mode: 'speak' | 'react'
  status: ResponseStatus
  error?: string
  behavior: { intent: Intent; emotion: Emotion; speak: boolean; gesture?: StoryGesture }
  /** `url` is API-relative (/v1/sessions/…/audio). */
  audio: { mimeType: string; bytes: number; durationMs?: number; url: string } | null
  metrics?: Record<string, unknown>
  createdAt: string
  readyAt?: string
  playedAt?: string
  completedAt?: string
}

// ----- TikTok LIVE connector (live sessions; backend docs/tiktok.md) -----

export type ConnectorState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'failed' | 'stopped'

/** Safe failure codes reported by the backend connector. */
export type ConnectorError =
  | 'offline'
  | 'rate_limited'
  | 'sign_failed'
  | 'premium_required'
  | 'connection_timeout'
  | 'connection_failed'
  | 'connection_lost'
  | 'room_mismatch'
  | 'ingest_failed'
  | 'stream_ended'

export interface ConnectorStatus {
  source: 'tiktok'
  username: string
  state: ConnectorState
  roomId?: string
  connectedAt?: string
  lastEventAt?: string
  nextRetryAt?: string
  error?: ConnectorError
  retryAttempt: number
  pendingIngress: number
  /** Runtime counters (reset on backend restart); not unique audience statistics. */
  counters: { received: number; persisted: number; duplicates: number; ignored: number; invalid: number; dropped: number; ingestErrors: number }
}

export interface PreviewSpeechState {
  responseId: string
  status: ResponseStatus | 'queued'
  error?: string
}

export interface SessionState {
  session: Session
  statistics: { events: Partial<Record<EventStatus, number>>; responses: Partial<Record<ResponseStatus, number>> }
  currentResponse: LiveResponse | null
  /** Latest diagnostic utterance during pre-LIVE, including terminal status. */
  previewSpeech?: PreviewSpeechState
  /** Present for live (TikTok) sessions only. */
  connector?: ConnectorStatus
}

export type AckStatus = 'playing' | 'completed' | 'failed'

// ----- Operator authentication (src/modules/auth) -----

export interface LoginResult {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  expiresAt: string
  username: string
}

export interface AuthProfile {
  username: string
  authEnabled: boolean
  /** null while the backend runs with authentication disabled. */
  expiresAt: string | null
}

// ----- Broadcast output (src/modules/broadcast; broadcast token, not the operator login) -----

/** What a broadcast output may see of a session: rendering data only. */
export interface BroadcastSession {
  show?: ShowState
  _id: string
  characterId: string
  mode: SessionMode
  engine: SessionEngine
  eventSource: EventSource
  configuration: SessionConfiguration
  characterSnapshot: Pick<CharacterSnapshot, 'name' | 'avatarId' | 'visual'>
  status: SessionStatus
  startedAt: string
  endedAt?: string
}

/** A response as playback needs it (the operator view adds trigger events, metrics, errors). */
export type PlayableResponse = Omit<LiveResponse, 'triggerEventIds' | 'metrics' | 'error'>

/** The state both views share; SessionState (operator) and BroadcastState both satisfy it. */
export interface LiveState {
  session: BroadcastSession
  currentResponse: PlayableResponse | null
}

export interface BroadcastState extends LiveState {
  currentResponse: PlayableResponse | null
}

export type BroadcastDenialReason = 'invalid' | 'expired' | 'revoked' | 'session_ended' | 'wrong_session'

export interface IssuedBroadcastAccess {
  sessionId: string
  /** Returned only when issued or rotated; the backend keeps a hash. */
  token: string
  createdAt: string
  expiresAt: string
}

export interface BroadcastAccessStatus {
  sessionId: string
  access: { active: boolean; createdAt: string | null; expiresAt: string | null; lastUsedAt: string | null }
  /** Whether a broadcast output currently owns playback (holds an unexpired lease). */
  playback: { connected: boolean; since: string | null; renewedAt: string | null; expiresAt: string | null }
}

export interface PlaybackClaim {
  role: 'owner' | 'follower'
  leaseId: string | null
  leaseExpiresAt: string | null
  leaseTtlMs: number
}

// ----- Show templates and prepared podcast episodes -----
export type PodcastLayout = 'framed' | 'fullscreen'
export interface ShowSelection {
  template: 'podcast'
  episodeId: string
  layout: PodcastLayout
}
export type NarrationIntent = 'talking' | 'greeting' | 'thankYou' | 'thinking' | 'laugh' | 'surprised'
export interface StorySegment {
  id: string
  topic: string
  text: string
  summary?: string
  keyFacts?: string[]
  recap?: string
  emotion?: Emotion
  intent?: NarrationIntent
  gesture?: StoryGesture
  imageRef?: AssetRef
  imageDescription?: string
  allowInteractionAfter?: boolean
}
export interface StoryInput {
  title: string
  language?: string
  segments: StorySegment[]
}
export interface Story extends StoryInput { _id: string; createdAt: string; updatedAt: string }
export interface PreparedSegment extends StorySegment {
  audio: { mimeType: string; bytes: number; durationMs?: number; url: string } | null
}
export interface PreparedEpisode {
  _id: string
  storyId: string
  characterId: string
  voice: VoiceProfile
  fingerprint: string
  title: string
  total: number
  ready: boolean
  segments: PreparedSegment[]
}
export interface ShowState {
  template: 'podcast'
  layout: PodcastLayout
  title: string
  topic?: string
  imageRef?: AssetRef
  imageDescription?: string
  nextImageRef?: AssetRef
  index: number
  completed: number
  total: number
  revision: number
  paused: boolean
  finished: boolean
  error?: string
}
export interface RegisteredAsset extends AssetRef {
  kind: 'avatar' | 'scene' | 'animation' | 'prop' | 'texture' | 'thumbnail'
  format: 'vrm' | 'glb' | 'vrma' | 'json' | 'png' | 'jpg' | 'webp'
  status: 'pending' | 'ready'
  sha256?: string
  bytes?: number
}
