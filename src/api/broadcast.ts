// Broadcast output credentials and API (backend src/modules/broadcast).
//
// The output link is `#/output?session=ID&token=rqb_…`. The token sits in the URL fragment, so
// it is never part of an HTTP request for the page; the output reads it once, keeps it in
// sessionStorage for reloads, and removes it from the visible URL. Every request sends it in
// the Authorization header, never in a query string. It is not the operator login: it opens
// only this session's rendering data, assets, audio, stream and playback acknowledgements.
import { API_BASE, ApiError } from './client.ts'
import { AuthEventStream } from './sse.ts'
import type {
  AckStatus,
  AssetDownload,
  AssetRef,
  BroadcastDenialReason,
  BroadcastSession,
  BroadcastState,
  PlayableResponse,
  PlaybackClaim,
} from './types.ts'

export interface BroadcastCredential {
  sessionId: string
  token: string
}

const STORAGE_KEY = 'rosequartz.broadcast'
const TOKEN_PATTERN = /^rqb_[A-Za-z0-9_-]{43}$/
const SESSION_PATTERN = /^[A-Za-z0-9-]{1,100}$/

/** The output link for a session (the Studio origin is wherever this Studio runs). */
export function broadcastUrl(base: string, sessionId: string, token: string, extra = ''): string {
  const root = base.replace(/#.*$/, '')
  const q = new URLSearchParams({ session: sessionId, token })
  return `${root}#/output?${q.toString()}${extra ? '&' + extra : ''}`
}

/** The hash with the token removed (session and display parameters stay). */
export function withoutToken(hash: string): string {
  const i = hash.indexOf('?')
  if (i < 0) return hash
  const q = new URLSearchParams(hash.slice(i + 1))
  q.delete('token')
  const rest = q.toString()
  return hash.slice(0, i) + (rest ? '?' + rest : '')
}

/** Credential from the link (first load) or sessionStorage (reloads); strips it from the URL. */
export function takeBroadcastCredential(loc: Location = globalThis.location): BroadcastCredential | null {
  const hash = loc.hash
  const i = hash.indexOf('?')
  const q = new URLSearchParams(i < 0 ? '' : hash.slice(i + 1))
  const session = q.get('session') ?? ''
  const token = q.get('token') ?? ''
  if (token) {
    // Out of the address bar, history and any later screenshot of the window.
    try {
      globalThis.history?.replaceState(null, '', loc.pathname + loc.search + withoutToken(hash))
    } catch {
      /* not fatal: the token still works */
    }
    if (!TOKEN_PATTERN.test(token) || !SESSION_PATTERN.test(session)) return null
    const cred = { sessionId: session, token }
    try {
      globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(cred))
    } catch {
      /* storage unavailable: works until reload */
    }
    return cred
  }
  try {
    const stored = JSON.parse(globalThis.sessionStorage?.getItem(STORAGE_KEY) ?? 'null') as Partial<BroadcastCredential> | null
    if (!stored || typeof stored.token !== 'string' || typeof stored.sessionId !== 'string') return null
    if (session && session !== stored.sessionId) return null
    return { sessionId: stored.sessionId, token: stored.token }
  } catch {
    return null
  }
}

export function forgetBroadcastCredential(): void {
  try {
    globalThis.sessionStorage?.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

/** The backend refused the broadcast credential (401/403); `reason` picks the standby text. */
export class BroadcastDenied extends ApiError {
  readonly reason: BroadcastDenialReason
  constructor(status: number, reason: BroadcastDenialReason, message: string) {
    super('http', status, message)
    this.name = 'BroadcastDenied'
    this.reason = reason
  }
}

const REASONS: readonly BroadcastDenialReason[] = ['invalid', 'expired', 'revoked', 'session_ended', 'wrong_session']

export type BroadcastClient = ReturnType<typeof broadcastClient>

/**
 * API of one broadcast output. `denied` is called once when the backend refuses the credential
 * (revoked, rotated, expired, session ended); the output then shows a standby screen.
 */
export function broadcastClient(cred: BroadcastCredential, denied: (reason: BroadcastDenialReason) => void) {
  const base = `/v1/broadcast/sessions/${encodeURIComponent(cred.sessionId)}`
  const isBackend = (url: string) => !/^https?:\/\//.test(url) || url.startsWith(API_BASE + '/')
  const absolute = (url: string) => (/^https?:\/\//.test(url) ? url : API_BASE + url)

  /** Broadcast routes only: the token never goes to storage or to operator routes. */
  const fetcher = async (url: string, init: RequestInit = {}): Promise<Response> => {
    if (!isBackend(url) || !new URL(absolute(url)).pathname.startsWith(base)) throw Error('Not a broadcast route')
    const headers = new Headers(init.headers)
    headers.set('Authorization', 'Bearer ' + cred.token)
    const res = await fetch(absolute(url), { ...init, headers })
    if (res.status === 401 || res.status === 403) {
      const body = (await res
        .clone()
        .json()
        .catch(() => null)) as { reason?: string; message?: string } | null
      const reason = REASONS.find((r) => r === body?.reason) ?? 'invalid'
      denied(reason)
    }
    return res
  }

  const send = async (path: string, init: RequestInit = {}): Promise<Response> => {
    let res: Response
    try {
      res = await fetcher(base + path, init)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      throw new ApiError('network', 0, 'Backend unreachable at ' + API_BASE)
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { reason?: string; message?: string } | null
      const message = typeof body?.message === 'string' ? body.message : 'HTTP ' + res.status
      if (res.status === 401 || res.status === 403) throw new BroadcastDenied(res.status, REASONS.find((r) => r === body?.reason) ?? 'invalid', message)
      throw new ApiError('http', res.status, message)
    }
    return res
  }
  const json = async <T>(path: string, init?: RequestInit): Promise<T> => (await send(path, init)).json() as Promise<T>
  const post = (value: unknown, extra: RequestInit = {}): RequestInit => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
    ...extra,
  })

  return {
    sessionId: cred.sessionId,
    session: (signal?: AbortSignal) => json<BroadcastSession>('', { signal, cache: 'no-store' }),
    state: (_id: string, signal?: AbortSignal) => json<BroadcastState>('/state', { signal, cache: 'no-store' }),
    stream: (_id: string) => new AuthEventStream(base + '/stream', fetcher),
    /** Response audio: the URL comes from the broadcast state (a broadcast route). */
    audio: async (url: string, signal?: AbortSignal): Promise<Blob> => {
      const path = new URL(absolute(url)).pathname
      if (!path.startsWith(base + '/responses/')) throw new ApiError('http', 400, 'Unexpected audio URL')
      return (await send(path.slice(base.length), { signal, cache: 'no-store' })).blob()
    },
    claim: (leaseId: string | null) => json<PlaybackClaim>('/playback/claim', post(leaseId ? { leaseId } : {})),
    /** Best effort, also while the page is closing (keepalive). */
    release: (leaseId: string) => send('/playback/release', post({ leaseId }, { keepalive: true })).then(() => undefined),
    ack: (leaseId: string, responseId: string, status: AckStatus, reason?: string) =>
      json<PlayableResponse>(`/responses/${encodeURIComponent(responseId)}/ack`, post(reason ? { status, reason: reason.slice(0, 200), leaseId } : { status, leaseId })),
    assetDownload: (ref: AssetRef, signal?: AbortSignal) =>
      json<AssetDownload>(`/assets/${encodeURIComponent(ref.assetId)}/versions/${encodeURIComponent(ref.version)}/download`, { signal, cache: 'no-store' }),
    /** Signed storage URLs are fetched as they are; broadcast content paths carry the token. */
    assetFetch: (url: string, init: RequestInit = {}) => (isBackend(url) ? fetcher(url, init) : fetch(url, init)),
  }
}
