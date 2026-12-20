// Every Studio route renders only for a signed-in operator. (The broadcast output uses its own
// session-scoped broadcast token instead; see src/api/broadcast.ts.)
// While signed out, nothing behind the gate is mounted: no avatar runtime, no session client
// and no playback owner, so signing in (or out) can never duplicate speech.
import { useEffect, type ReactNode } from 'react'
import { useAuth } from '../api/auth.ts'
import { checkSignIn } from './signIn.ts'
import { isOfflineBuild } from '../engine/assets.ts'
import { LoginPage } from '../pages/LoginPage.tsx'

export function AuthGate({ children }: { children: ReactNode }) {
  const offline = isOfflineBuild()
  const { status } = useAuth()
  useEffect(() => {
    if (!offline) void checkSignIn()
  }, [offline])

  // The portable offline export is the local Playground only and never talks to the backend.
  if (offline) return children
  if (status === 'signedIn' || status === 'disabled') return children
  if (status === 'checking') return <div className="authSplash" aria-busy="true">Checking sign-in…</div>
  return <LoginPage />
}
