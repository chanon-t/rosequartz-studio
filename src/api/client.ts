// Typed client for the RoseQuartz backend (rosequartz-api). The only place the Studio talks
// to the backend. No credentials live here: provider keys and GCP access stay server-side, and
// the operator's access token (src/api/auth.ts) is attached only to requests for API_BASE, never
// to signed storage URLs or other origins.
import type {
  AckStatus,
  Story, StoryInput, PreparedEpisode, ShowState, RegisteredAsset,
  AuthProfile,
  BroadcastAccessStatus,
  IssuedBroadcastAccess,
  LoginResult,
  AssetDownload,
  AssetRef,
  Character,
  ConnectorStatus,
  CharacterInput,
  EventInput,
  Health,
  LiveEvent,
  LiveInstructionRevision,
  LiveResponse,
  PreviewInput,
  Scene,
  Session,
  SessionEngine,
  SessionInput,
  SessionMode,
  SessionState,
  TtsProvider,
  TtsProviderId,
  VoicePage,
} from './types.ts'
import { auth } from './auth.ts'

const DEFAULT_BASE = 'http://localhost:8080'

/** Backend origin, from VITE_API_BASE_URL (no trailing slash). */
export const API_BASE: string = String(import.meta.env?.VITE_API_BASE_URL || DEFAULT_BASE).replace(/\/+$/, '')

export type ApiErrorKind = 'network' | 'http'

/** A failed backend call. `message` is safe to show to the operator. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number
  constructor(kind: ApiErrorKind, status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
  get disconnected(): boolean { return this.kind === 'network' }
  get conflict(): boolean { return this.status === 409 }
  /** Provider or feature unavailable on the backend (missing configuration, AI disabled). */
  get unavailable(): boolean { return this.status === 503 }
}

export const apiUrl = (path: string): string => (/^https?:\/\//.test(path) ? path : API_BASE + path)

/** True for backend URLs (API-relative paths or API_BASE), the only ones that get the token. */
export const isApiUrl = (url: string): boolean => {
  if (!/^https?:\/\//.test(url)) return true
  try {
    return new URL(url).origin === new URL(API_BASE).origin
  } catch {
    return false
  }
}

/** Request headers with the operator token added for backend URLs. */
export function withAuth(url: string, headers?: HeadersInit): Headers {
  const h = new Headers(headers)
  const token = auth.token()
  if (token && isApiUrl(url)) h.set('Authorization', 'Bearer ' + token)
  return h
}

/** The backend rejected the token: forget it so the Studio shows the login page. */
export function onUnauthorized(url: string, status: number): void {
  if (status === 401 && isApiUrl(url)) auth.rejected()
}

/**
 * fetch() for a URL that may be a backend path (local assets, response audio) or a signed
 * storage URL. Only backend URLs carry the token.
 */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(apiUrl(url), { ...init, headers: withAuth(url, init.headers) })
  onUnauthorized(url, res.status)
  return res
}

/** Human-readable text from a Nest error body: {statusCode, message: string | {field,message}[]}. */
function errorText(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const m = (body as { message: unknown }).message
    if (typeof m === 'string') return m
    if (Array.isArray(m))
      return m
        .map((x) => (x && typeof x === 'object' ? [(x as { field?: string }).field, (x as { message?: string }).message].filter(Boolean).join(': ') : String(x)))
        .join('; ')
  }
  return 'HTTP ' + status
}

async function send(path: string, init: RequestInit = {}, signIn = false): Promise<Response> {
  let res: Response
  try {
    // The login request itself is sent without a token.
    res = signIn ? await fetch(apiUrl(path), init) : await apiFetch(path, init)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('network', 0, 'Backend unreachable at ' + API_BASE)
  }
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null)
    throw new ApiError('http', res.status, errorText(body, res.status))
  }
  return res
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  return (await send(path, init)).json() as Promise<T>
}

const body = (method: string, value: unknown, signal?: AbortSignal): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
  signal,
})

const query = (params: Record<string, string | number | undefined>): string => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? '?' + s : ''
}

const enc = encodeURIComponent
const assetPath = (r: AssetRef) => `/v1/assets/${enc(r.assetId)}/versions/${enc(r.version)}`
const sessionPath = (id: string) => '/v1/sessions/' + enc(id)

export const api = {
  health: (signal?: AbortSignal) => json<Health>('/v1/health', { signal }),

  // Operator authentication (the token is stored by src/api/auth.ts)
  login: async (username: string, password: string): Promise<LoginResult> =>
    (await send('/v1/auth/login', body('POST', { username, password }), true)).json() as Promise<LoginResult>,
  me: (signal?: AbortSignal) => json<AuthProfile>('/v1/auth/me', { signal, cache: 'no-store' }),

  // Characters
  characters: (signal?: AbortSignal) => json<Character[]>('/v1/characters', { signal }),
  character: (id: string) => json<Character>('/v1/characters/' + enc(id)),
  replaceCharacter: (id: string, input: CharacterInput) => json<Character>('/v1/characters/' + enc(id), body('PUT', input)),

  // Scenes and assets
  scenes: (signal?: AbortSignal) => json<{ scenes: Scene[] }>('/v1/scenes', { signal }).then((r) => r.scenes),
  /** Resolve a fresh download URL (signed GCS URL or local API path). Resolve on demand only. */
  assetDownload: (r: AssetRef, signal?: AbortSignal) => json<AssetDownload>(assetPath(r) + '/download', { signal }),

  // TTS
  ttsProviders: () => json<{ providers: TtsProvider[] }>('/v1/tts/providers').then((r) => r.providers),
  ttsVoices: (p: { provider: TtsProviderId; q?: string; language?: string; cursor?: string; limit?: number }, signal?: AbortSignal) =>
    json<VoicePage>('/v1/tts/voices' + query(p), { signal }),
  /** Paid request (real TTS). Returns raw audio. */
  ttsPreview: async (input: PreviewInput, signal?: AbortSignal): Promise<Blob> => (await send('/v1/tts/preview', body('POST', input, signal))).blob(),

  // Show library (operator only)
  stories: (signal?: AbortSignal) => json<Story[]>('/v1/shows/stories', { signal, cache: 'no-store' }),
  validateStory: (input: unknown) => json<StoryInput>('/v1/shows/stories/validate', body('POST', input)),
  importStory: (input: StoryInput) => json<Story>('/v1/shows/stories', body('POST', input)),
  renameStory: (id: string, title: string) => json<Story>('/v1/shows/stories/' + enc(id) + '/title', body('PUT', { title })),
  deleteStory: async (id: string): Promise<void> => { await send('/v1/shows/stories/' + enc(id), { method: 'DELETE' }) },
  deleteEpisode: async (id: string): Promise<void> => { await send('/v1/shows/episodes/' + enc(id), { method: 'DELETE' }) },
  episodes: (signal?: AbortSignal) => json<PreparedEpisode[]>('/v1/shows/episodes', { signal, cache: 'no-store' }),
  prepareEpisode: (storyId: string, characterId: string, voiceId: string) =>
    json<PreparedEpisode>('/v1/shows/stories/' + enc(storyId) + '/prepare', body('POST', { characterId, voiceId })),
  generateSegment: (id: string, segmentId: string, regenerate = false) =>
    json<PreparedEpisode>('/v1/shows/episodes/' + enc(id) + '/segments/' + enc(segmentId) + '/generate', body('POST', { regenerate })),
  episodeAudio: async (path: string, signal?: AbortSignal) => (await send(path, { signal })).blob(),
  showControl: (id: string, action: 'pause' | 'resume') =>
    json<ShowState>(sessionPath(id) + '/show/control', body('POST', { action })),
  registerImage: (input: AssetRef & { name: string; kind: 'texture'; format: 'png' | 'jpg' | 'webp'; sha256: string; bytes: number }) =>
    json<RegisteredAsset>('/v1/assets', body('POST', input)),
  assetRecord: (ref: AssetRef) => json<RegisteredAsset>(assetPath(ref)),
  uploadImage: (ref: AssetRef, file: File) =>
    json<RegisteredAsset>(assetPath(ref) + '/content', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: file }),

  // Sessions
  createSession: (input: SessionInput) => json<Session>('/v1/sessions', body('POST', input)),
  sessions: (p: { limit?: number; mode?: SessionMode; engine?: SessionEngine } = {}, signal?: AbortSignal) => json<Session[]>('/v1/sessions' + query(p), { signal, cache: 'no-store' }),
  session: (id: string, signal?: AbortSignal) => json<Session>(sessionPath(id), { signal, cache: 'no-store' }),
  updateLiveInstruction: (id: string, text: string, expectedRevision: number) =>
    json<LiveInstructionRevision>(sessionPath(id) + '/live-instruction', body('PUT', { text, expectedRevision })),
  sendDirectorCommand: (id: string, text: string, requestId: string) =>
    json<LiveEvent>(sessionPath(id) + '/events/director-command', body('POST', { text, requestId })),
  endSession: (id: string) => json<Session>(sessionPath(id) + '/end', { method: 'POST' }),
  sendEvent: (id: string, e: EventInput) => json<LiveEvent>(sessionPath(id) + '/events', body('POST', e)),
  events: (id: string, limit = 50, before?: string, signal?: AbortSignal) => json<LiveEvent[]>(sessionPath(id) + '/events' + query({ limit, before }), { signal, cache: 'no-store' }),
  responses: (id: string, limit = 20, before?: string, signal?: AbortSignal) => json<LiveResponse[]>(sessionPath(id) + '/responses' + query({ limit, before }), { signal, cache: 'no-store' }),
  state: (id: string, signal?: AbortSignal) => json<SessionState>(sessionPath(id) + '/state', { signal }),
  streamUrl: (id: string) => apiUrl(sessionPath(id) + '/stream'),
  ack: (id: string, responseId: string, status: AckStatus, reason?: string) =>
    json<LiveResponse>(`${sessionPath(id)}/responses/${enc(responseId)}/ack`, body('POST', reason ? { status, reason: reason.slice(0, 200) } : { status })),
  requestPreviewSpeech: (id: string) => json<{ responseId: string }>(sessionPath(id) + '/preview-speech', { method: 'POST' }),
  connectConnector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector/connect', { method: 'POST' }),

  // TikTok connector of a live session (session creation does not mean connected)
  connector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector'),
  disconnectConnector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector/disconnect', { method: 'POST' }),
  reconnectConnector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector/reconnect', { method: 'POST' }),
  // Broadcast access of a live session (operator side; the output uses src/api/broadcast.ts)
  broadcastAccess: (id: string) => json<BroadcastAccessStatus>(sessionPath(id) + '/broadcast-access', { cache: 'no-store' }),
  issueBroadcastAccess: (id: string) => json<IssuedBroadcastAccess>(sessionPath(id) + '/broadcast-access', { method: 'POST' }),
  rotateBroadcastAccess: (id: string) => json<IssuedBroadcastAccess>(sessionPath(id) + '/broadcast-access/rotate', { method: 'POST' }),
  revokeBroadcastAccess: (id: string) => json<BroadcastAccessStatus['access']>(sessionPath(id) + '/broadcast-access/revoke', { method: 'POST' }),
  /** Generated speech for a response (API-relative URL from the response). */
  audio: async (url: string, signal?: AbortSignal): Promise<Blob> => (await send(url, { signal, cache: 'no-store' })).blob(),
}

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e))
