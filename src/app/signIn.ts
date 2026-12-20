// Start-up sign-in check, shared by the gate and the login page.
import { api, ApiError, API_BASE } from '../api/client.ts'
import { auth } from '../api/auth.ts'

/** Ask the backend whether the stored token is valid, or whether sign-in is disabled. */
export async function checkSignIn(): Promise<void> {
  try {
    const me = await api.me()
    if (!me.authEnabled) auth.disabled(me.username)
    else auth.confirmed()
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return // apiFetch already signed out
    // Backend unreachable: keep a stored token (pages show their own disconnected states and
    // recover when it returns); without one, the login page explains the problem.
    if (auth.token()) auth.confirmed()
    else auth.needsSignIn(e instanceof ApiError && e.disconnected ? `No answer from ${API_BASE}. Start rosequartz-api or check VITE_API_BASE_URL.` : null)
  }
}
