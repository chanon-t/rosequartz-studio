// Operator sign-in. One account, configured on the backend (AUTH_USERNAME / AUTH_PASSWORD_HASH).
import { useState, type FormEvent } from 'react'
import { api, ApiError, errorMessage } from '../api/client.ts'
import { auth, useAuth } from '../api/auth.ts'
import { checkSignIn } from '../app/signIn.ts'
import { Icon } from '../playground/Icon.tsx'

function loginError(e: unknown): string {
  if (!(e instanceof ApiError)) return errorMessage(e)
  if (e.disconnected) return e.message
  if (e.status === 401) return 'Wrong username or password.'
  if (e.status === 429) return 'Too many attempts. Wait a few minutes, then try again.'
  if (e.status === 400) return 'Enter your username and password.'
  return e.message
}

export function LoginPage() {
  const { notice } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await api.login(username.trim(), password)
      auth.signedIn({ token: r.accessToken, username: r.username, expiresAt: r.expiresAt })
    } catch (err) {
      // 404: the backend runs without authentication; re-check and continue.
      if (err instanceof ApiError && err.status === 404) return void (await checkSignIn())
      setError(loginError(err))
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  const message = error ?? notice
  return (
    <main className="authPage">
      <form className="authCard" onSubmit={(e) => void submit(e)}>
        <div className="authBrand">
          <span className="mark">
            <Icon name="spark" />
          </span>
          <span>
            <b>RoseQuartz Studio</b>
            <small>Sign in to continue</small>
          </span>
        </div>
        {message && (
          <p className={'authMessage' + (error ? ' bad' : '')} role={error ? 'alert' : 'status'}>
            {message}
          </p>
        )}
        <label className="field">
          <span>Username</span>
          <input name="username" autoComplete="username" autoFocus required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="primaryBtn big" type="submit" disabled={busy || !username.trim() || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
