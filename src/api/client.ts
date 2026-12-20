// Typed client for the RoseQuartz backend (rosequartz-api). The only place the Studio talks
// to the backend. No credentials live here: provider keys and GCP access stay server-side.
import type {
  AckStatus,
  AssetDownload,
  AssetRef,
  Character,
  ConnectorStatus,
  CharacterInput,
  EventInput,
  Health,
  LiveEvent,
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

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(apiUrl(path), init)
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

  // Sessions
  createSession: (input: SessionInput) => json<Session>('/v1/sessions', body('POST', input)),
  sessions: (p: { limit?: number; mode?: SessionMode; engine?: SessionEngine } = {}) => json<Session[]>('/v1/sessions' + query(p)),
  session: (id: string) => json<Session>(sessionPath(id)),
  endSession: (id: string) => json<Session>(sessionPath(id) + '/end', { method: 'POST' }),
  sendEvent: (id: string, e: EventInput) => json<LiveEvent>(sessionPath(id) + '/events', body('POST', e)),
  events: (id: string, limit = 50) => json<LiveEvent[]>(sessionPath(id) + '/events' + query({ limit })),
  responses: (id: string, limit = 20) => json<LiveResponse[]>(sessionPath(id) + '/responses' + query({ limit })),
  state: (id: string, signal?: AbortSignal) => json<SessionState>(sessionPath(id) + '/state', { signal }),
  streamUrl: (id: string) => apiUrl(sessionPath(id) + '/stream'),
  ack: (id: string, responseId: string, status: AckStatus, reason?: string) =>
    json<LiveResponse>(`${sessionPath(id)}/responses/${enc(responseId)}/ack`, body('POST', reason ? { status, reason: reason.slice(0, 200) } : { status })),
  // TikTok connector of a live session (session creation does not mean connected)
  connector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector'),
  disconnectConnector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector/disconnect', { method: 'POST' }),
  reconnectConnector: (id: string) => json<ConnectorStatus>(sessionPath(id) + '/connector/reconnect', { method: 'POST' }),
  /** Generated speech for a response (API-relative URL from the response). */
  audio: async (url: string, signal?: AbortSignal): Promise<Blob> => (await send(url, { signal, cache: 'no-store' })).blob(),
}

export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e))
