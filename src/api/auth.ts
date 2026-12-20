// Operator sign-in state. The access token lives in sessionStorage: it survives a reload of
// the same tab (and is copied into windows this tab opens, such as the broadcast output), but
// not a browser restart or a new tab, and it is never put in a URL. No credentials or backend
// secrets are part of the frontend build.
import { useSyncExternalStore } from 'react'

export interface AuthSession {
  token: string
  username: string
  /** ISO time the token expires (from the backend). */
  expiresAt: string
}

export type AuthStatus =
  /** Checking a stored token with the backend. */
  | 'checking'
  | 'signedOut'
  | 'signedIn'
  /** The backend runs with AUTH_ENABLED=false (local development). */
  | 'disabled'

export interface AuthState {
  status: AuthStatus
  username: string | null
  /** Why the operator was signed out (expired token, logout elsewhere), shown on the login page. */
  notice: string | null
}

const STORAGE_KEY = 'rosequartz.auth'
const CHANNEL = 'rosequartz.auth'
const EXPIRED = 'Your sign-in has expired. Sign in again.'

function readStored(): AuthSession | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Partial<AuthSession>
    if (typeof s.token !== 'string' || typeof s.username !== 'string' || typeof s.expiresAt !== 'string') return null
    if (!(Date.parse(s.expiresAt) > Date.now())) return null
    return { token: s.token, username: s.username, expiresAt: s.expiresAt }
  } catch {
    return null
  }
}

function writeStored(s: AuthSession | null): void {
  try {
    if (s) globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(s))
    else globalThis.sessionStorage?.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable (private mode quota): the session lasts for this page only */
  }
}

let session: AuthSession | null = readStored()
// Every page load starts by asking the backend (GET /v1/auth/me) whether the stored token is
// still valid, or whether authentication is disabled.
let state: AuthState = { status: 'checking', username: session?.username ?? null, notice: null }
let expiryTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

// Signing out in one Studio window signs out the windows it opened (and vice versa).
const channel: BroadcastChannel | null = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null
channel?.addEventListener('message', (e: MessageEvent<unknown>) => {
  if (e.data === 'signed-out' && session) clear('You were signed out in another window.', false)
})

function set(next: AuthState): void {
  state = next
  for (const fn of listeners) fn()
}

function scheduleExpiry(): void {
  if (expiryTimer) clearTimeout(expiryTimer)
  expiryTimer = null
  if (!session) return
  // setTimeout overflows beyond ~24.8 days; tokens last hours.
  const ms = Math.min(Date.parse(session.expiresAt) - Date.now(), 2 ** 31 - 1)
  expiryTimer = setTimeout(() => clear(EXPIRED, false), Math.max(0, ms))
}

function clear(notice: string | null, broadcast: boolean): void {
  session = null
  writeStored(null)
  scheduleExpiry()
  if (broadcast) channel?.postMessage('signed-out')
  set({ status: 'signedOut', username: null, notice })
}

scheduleExpiry()

export const auth = {
  /** Bearer token for backend requests, if signed in. */
  token(): string | null {
    return session?.token ?? null
  },
  state(): AuthState {
    return state
  },
  subscribe(fn: () => void): () => void {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  /** Store a token returned by POST /v1/auth/login. */
  signedIn(s: AuthSession): void {
    session = s
    writeStored(s)
    scheduleExpiry()
    set({ status: 'signedIn', username: s.username, notice: null })
  },
  /** The stored token was confirmed by GET /v1/auth/me (or the backend was unreachable). */
  confirmed(): void {
    if (session) set({ status: 'signedIn', username: session.username, notice: null })
    else set({ status: 'signedOut', username: null, notice: state.notice })
  },
  /** Show the login page with a message (e.g. the backend could not be reached). */
  needsSignIn(notice: string | null): void {
    set({ status: 'signedOut', username: null, notice })
  },
  /** The backend does not require authentication (AUTH_ENABLED=false). */
  disabled(username: string): void {
    session = null
    writeStored(null)
    scheduleExpiry()
    set({ status: 'disabled', username, notice: null })
  },
  /** The backend rejected the token (HTTP 401): sign in again. */
  rejected(): void {
    if (state.status === 'disabled') return
    clear(session ? EXPIRED : state.notice, false)
  },
  signOut(): void {
    clear(null, true)
  },
}

export function useAuth(): AuthState {
  return useSyncExternalStore(auth.subscribe, auth.state, auth.state)
}
