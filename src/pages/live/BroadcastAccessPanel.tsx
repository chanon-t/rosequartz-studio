// Live Studio's broadcast output controls: the session-scoped Broadcast URL (generate, copy,
// open, regenerate, revoke) and whether an output currently owns playback.
//
// The URL is shown in full only to the operator. It is kept in this tab's sessionStorage, so it
// can be copied again after a reload without rotating it; the backend stores only its hash.
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '../../api/client.ts'
import { broadcastUrl } from '../../api/broadcast.ts'
import type { BroadcastAccessStatus, PreviewSpeechState, SessionEngine } from '../../api/types.ts'
import { Icon } from '../../playground/Icon.tsx'

const URL_KEY = 'rosequartz.broadcast-url'
const STATUS_POLL_MS = 3000

interface StoredUrl {
  sessionId: string
  url: string
}

function readStored(sessionId: string): string | null {
  try {
    const s = JSON.parse(globalThis.sessionStorage?.getItem(URL_KEY) ?? 'null') as StoredUrl | null
    return s && s.sessionId === sessionId && typeof s.url === 'string' ? s.url : null
  } catch {
    return null
  }
}

function store(value: StoredUrl | null): void {
  try {
    if (value) globalThis.sessionStorage?.setItem(URL_KEY, JSON.stringify(value))
    else globalThis.sessionStorage?.removeItem(URL_KEY)
  } catch {
    /* the URL is still shown until reload */
  }
}

/** The URL with its token shortened, for display. */
const masked = (url: string) => url.replace(/(token=rqb_[\w-]{4})[\w-]+/, '$1…')

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')

/** Session IDs this tab already generated a URL for (no automatic re-issue after a revoke). */
const autoIssued = new Set<string>()

export function BroadcastSetupNote() {
  return (
    <p className="note">
      Choose <b>Prepare LIVE</b> to get the session’s <b>Broadcast URL</b> before going live. Add it to TikTok LIVE Studio (“Add source → Link”) or OBS
      (“Browser Source”, 1080 × 1920, “Control audio via OBS”), then test the picture and speech. Start the actual LIVE in TikTok when ready and connect TikTok here.
      The same URL stays active; the output plays the speech and this page stays muted.
    </p>
  )
}

export function BroadcastAccessPanel({
  sessionId,
  display,
  stalled,
  preview,
  notify,
}: {
  sessionId: string
  /** Output display parameters (light, captions, aspect) added to the URL. */
  display: string
  stalled: boolean
  preview?: { engine: SessionEngine; speech?: PreviewSpeechState; streamReady: boolean }
  notify(message: string): void
}) {
  const [url, setUrl] = useState<string | null>(() => readStored(sessionId))
  const [status, setStatus] = useState<BroadcastAccessStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const alive = useRef(true)

  const refresh = useCallback(async () => {
    try {
      const s = await api.broadcastAccess(sessionId)
      if (!alive.current) return s
      setStatus(s)
      // Revoked or expired elsewhere: the stored URL no longer works.
      if (!s.access.active) {
        setUrl((cur) => (cur ? null : cur))
        if (readStored(sessionId)) store(null)
      }
      return s
    } catch {
      return null
    }
  }, [sessionId])

  const issue = useCallback(
    async (kind: 'issue' | 'rotate') => {
      setBusy(true)
      try {
        const r = kind === 'issue' ? await api.issueBroadcastAccess(sessionId) : await api.rotateBroadcastAccess(sessionId)
        const next = broadcastUrl(globalThis.location.href, r.sessionId, r.token, display)
        store({ sessionId, url: next })
        if (alive.current) setUrl(next)
        await refresh()
        return next
      } catch (e) {
        notify('Could not create the Broadcast URL. ' + errorMessage(e))
        return null
      } finally {
        if (alive.current) setBusy(false)
      }
    },
    [sessionId, display, notify, refresh],
  )

  // Status polling, and the first URL right after the session starts.
  useEffect(() => {
    alive.current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const loop = async () => {
      const s = await refresh()
      if (!alive.current) return
      if (s && !s.access.active && !readStored(sessionId) && !autoIssued.has(sessionId)) {
        autoIssued.add(sessionId)
        await issue('issue')
      }
      if (alive.current) timer = setTimeout(() => void loop(), STATUS_POLL_MS)
    }
    void loop()
    return () => {
      alive.current = false
      clearTimeout(timer)
    }
  }, [sessionId, refresh, issue])

  const connected = !!status?.playback.connected
  const warnIfAttached = (action: string) =>
    !connected ||
    globalThis.confirm(
      `An output is attached and playing for this session (TikTok LIVE Studio or OBS). ${action} stops it immediately; you then paste the new Broadcast URL into its source. Continue?`,
    )

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => alive.current && setCopied(false), 1600)
    } catch {
      globalThis.prompt('Copy the Broadcast URL', value)
    }
  }
  const open = (value: string) => {
    // noopener: the output gets nothing from this tab (no operator sign-in), only its URL.
    globalThis.open(value, 'rosequartz-output', 'popup,width=450,height=800,noopener')
  }
  const regenerate = async () => {
    if (!warnIfAttached('Regenerating the Broadcast URL')) return
    await issue('rotate')
  }
  const revoke = async () => {
    if (!warnIfAttached('Revoking broadcast access')) return
    if (!connected && !globalThis.confirm('Revoke broadcast access? The current Broadcast URL stops working.')) return
    setBusy(true)
    try {
      await api.revokeBroadcastAccess(sessionId)
      store(null)
      setUrl(null)
      await refresh()
    } catch (e) {
      notify('Could not revoke broadcast access. ' + errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const active = !!status?.access.active
  const output = connected ? (
    <span className="connectorTag t-ok">
      <i /> Output connected
    </span>
  ) : (
    <span className="connectorTag t-warn">
      <i /> No output attached
    </span>
  )

  return (
    <section className="outputPanel">
      <div className="feedHead">
        <h3>Broadcast output</h3>
        {status ? output : null}
      </div>
      <div className="outputPanelBody">
        {url && active ? (
          <>
            <div className="outputUrl">
              <code title="Broadcast URL (contains its access token)">{masked(url)}</code>
              <button className="ghostBtn small" onClick={() => void copy(url)}>
                {copied ? <Icon name="check" /> : null}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="outputActions">
              <button className="ghostBtn small" onClick={() => open(url)}>
                <Icon name="monitor" />
                Open output
              </button>
              <button className="ghostBtn small" disabled={busy} onClick={() => void regenerate()}>
                <Icon name="reset" />
                Regenerate
              </button>
              <button className="ghostBtn small" disabled={busy} onClick={() => void revoke()}>
                <Icon name="lock" />
                Revoke
              </button>
            </div>
          </>
        ) : active ? (
          <>
            <p className="note">A Broadcast URL exists for this session but is not stored in this tab. Regenerate it to copy a new one (an output using the current URL stops).</p>
            <div className="outputActions">
              <button className="ghostBtn small" disabled={busy} onClick={() => void regenerate()}>
                <Icon name="reset" />
                Regenerate Broadcast URL
              </button>
              <button className="ghostBtn small" disabled={busy} onClick={() => void revoke()}>
                <Icon name="lock" />
                Revoke
              </button>
            </div>
          </>
        ) : (
          <div className="outputActions">
            <button className="primaryBtn small" disabled={busy || !status} onClick={() => void issue('issue')}>
              <Icon name="broadcast" />
              {busy ? 'Creating…' : 'Generate Broadcast URL'}
            </button>
          </div>
        )}
        {stalled ? (
          <p className="note warn">
            <Icon name="alert" /> A response is waiting for the broadcast output. Paste the Broadcast URL into TikTok LIVE Studio or OBS (or click Open output); the backend
            {preview ? 'fails the test speech if it waits two minutes; you can try again.' : 'ends the session if a response waits two minutes.'}
          </p>
        ) : active && !connected ? (
          <p className="note">
            Paste the URL into TikTok LIVE Studio (“Add source → Link”, 1080 × 1920) or OBS (“Browser Source”, “Control audio via OBS”). Attach it now:
            responses wait for the output.
          </p>
        ) : active ? (
          <p className="note">
            The attached output plays the speech and acknowledges each response{status?.playback.since ? ` (since ${time(status.playback.since)})` : ''}. Extra
            outputs stay silent mirrors. Access expires at {time(status?.access.expiresAt ?? null)}.
          </p>
        ) : status ? (
          <p className="note">No Broadcast URL is active. Outputs show a standby screen until you generate a new one.</p>
        ) : null}
        {preview ? <PreviewControls key={sessionId} sessionId={sessionId} connected={active && connected} engine={preview.engine} speech={preview.speech} streamReady={preview.streamReady} notify={notify} /> : null}
      </div>
    </section>
  )
}

const unfinished = (speech?: PreviewSpeechState) =>
  speech?.status === 'queued' || speech?.status === 'generating' || speech?.status === 'ready' || speech?.status === 'playing'

function PreviewControls({ sessionId, connected, engine, speech, streamReady, notify }: {
  sessionId: string
  connected: boolean
  engine: SessionEngine
  speech?: PreviewSpeechState
  streamReady: boolean
  notify(message: string): void
}) {
  const [busy, setBusy] = useState<'speech' | 'connect' | null>(null)
  const [requestedId, setRequestedId] = useState<string | null>(null)
  const actionRef = useRef(false)
  const waitingForSnapshot = requestedId !== null && requestedId !== speech?.responseId
  useEffect(() => {
    if (speech?.responseId === requestedId) setRequestedId(null)
  }, [speech?.responseId, requestedId])
  const testing = unfinished(speech) || waitingForSnapshot
  const blocked = !!busy || testing || !connected || !streamReady

  const test = async () => {
    if (actionRef.current || blocked || engine !== 'ai') return
    actionRef.current = true
    setBusy('speech')
    try {
      const result = await api.requestPreviewSpeech(sessionId)
      setRequestedId(result.responseId)
    } catch (e) {
      notify('Could not test speech. ' + errorMessage(e))
    } finally {
      actionRef.current = false
      setBusy(null)
    }
  }

  const connect = async () => {
    if (actionRef.current || blocked || !globalThis.confirm('Is the actual LIVE already running in TikTok LIVE Studio? The same Broadcast URL will stay active and TikTok events will start arriving.')) return
    actionRef.current = true
    setBusy('connect')
    try {
      await api.connectConnector(sessionId)
      // Keep the controls locked until the phase changes in the next server snapshot.
    } catch (e) {
      notify('Could not connect TikTok. ' + errorMessage(e))
      actionRef.current = false
      setBusy(null)
    }
  }

  return (
    <div className="previewControls">
      <h3>Pre-LIVE checks</h3>
      <p className="note">1. Attach the Broadcast URL in TikTok LIVE Studio and check framing. Close any separate output window so TikTok is the playback owner.</p>
      <button className="ghostBtn" disabled={blocked || engine !== 'ai'} onClick={() => void test()}>
        {busy === 'speech' || testing ? 'Testing speech…' : 'Test speech'}
      </button>
      {engine === 'mock' ? <p className="note">Mock AI has no TTS. Prepare with Real AI to test audio and lip sync.</p> : <p className="note">2. Check the audio, captions and lip sync in the attached output. This uses the selected voice (one paid TTS call, no LLM).</p>}
      {speech?.status === 'completed' ? <p className="note" role="status">Test speech completed. Confirm that you heard it in TikTok LIVE Studio.</p> : null}
      {speech?.status === 'failed' || speech?.status === 'cancelled' ? <p className="note warn" role="alert">Test speech {speech.status}{speech.error ? ': ' + speech.error.replaceAll('_', ' ') : ''}. Check the attached output and try again.</p> : null}
      {testing ? <p className="note" role="status">Test speech: {waitingForSnapshot ? 'queued' : speech?.status}. Wait for playback to finish.</p> : null}
      <p className="note">3. When satisfied, press Go LIVE in TikTok LIVE Studio first. Then connect here to receive real audience events; no change to the Broadcast URL is needed.</p>
      <button className="primaryBtn" disabled={blocked} onClick={() => void connect()}>
        {busy === 'connect' ? 'Connecting…' : 'Connect TikTok'}
      </button>
      {!connected ? <p className="note">Attach the broadcast output before continuing.</p> : null}
    </div>
  )
}
