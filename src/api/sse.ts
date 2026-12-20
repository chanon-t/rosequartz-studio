// Server-sent events over fetch(). The native EventSource cannot send an Authorization header,
// and the operator token must never be put in a URL, so session streams are read with fetch and
// parsed here. The surface mirrors the parts of EventSource the Studio uses (readyState, onopen,
// onerror, addEventListener, close), including automatic reconnection.
import { apiFetch } from './client.ts'

type Listener = (e: MessageEvent<string>) => void

export interface SseFrame {
  event: string
  data: string
  id: string | null
}

/** Incremental text/event-stream parser (WHATWG HTML §9.2). Feed text chunks, get frames. */
export class SseParser {
  private buffer = ''
  private data: string[] = []
  private event = ''
  private id: string | null = null
  /** A `retry:` field, if the server sent one. */
  retryMs: number | null = null

  push(chunk: string): SseFrame[] {
    this.buffer += chunk
    const frames: SseFrame[] = []
    // A trailing "\r" may be the first half of "\r\n": it stays in the buffer for the next chunk.
    const lines = this.buffer.split(/\r\n|\n|\r(?!$)/)
    // The last element is an incomplete line (or '').
    this.buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line === '') {
        if (this.data.length) frames.push({ event: this.event || 'message', data: this.data.join('\n'), id: this.id })
        this.data = []
        this.event = ''
        continue
      }
      if (line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      let value = colon < 0 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)
      if (field === 'data') this.data.push(value)
      else if (field === 'event') this.event = value
      else if (field === 'id' && !value.includes('\0')) this.id = value
      else if (field === 'retry' && /^\d+$/.test(value)) this.retryMs = Number(value)
    }
    return frames
  }
}

const RECONNECT_MS = 1000
const MAX_RECONNECT_MS = 10_000
/** No bytes for this long means a stalled connection (the backend sends a snapshot every second). */
const STALL_MS = 15_000

export class AuthEventStream {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2

  readyState: number = AuthEventStream.CONNECTING
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  private readonly listeners = new Map<string, Set<Listener>>()
  private controller: AbortController | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private retryMs = RECONNECT_MS
  readonly url: string
  private readonly fetcher: (url: string, init: RequestInit) => Promise<Response>

  /** `fetcher` adds the credential: the operator token (default) or a broadcast token. */
  constructor(url: string, fetcher: (url: string, init: RequestInit) => Promise<Response> = apiFetch) {
    this.url = url
    this.fetcher = fetcher
    void this.connect()
  }

  addEventListener(type: string, fn: Listener): void {
    let set = this.listeners.get(type)
    if (!set) this.listeners.set(type, (set = new Set()))
    set.add(fn)
  }

  removeEventListener(type: string, fn: Listener): void {
    this.listeners.get(type)?.delete(fn)
  }

  close(): void {
    this.readyState = AuthEventStream.CLOSED
    this.controller?.abort()
    this.controller = null
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
  }

  private get closed(): boolean {
    return this.readyState === AuthEventStream.CLOSED
  }

  private async connect(): Promise<void> {
    if (this.closed) return
    const controller = new AbortController()
    this.controller = controller
    let stall: ReturnType<typeof setTimeout> | null = null
    const armStall = () => {
      if (stall) clearTimeout(stall)
      stall = setTimeout(() => controller.abort(), STALL_MS)
    }
    try {
      armStall()
      const res = await this.fetcher(this.url, { headers: { Accept: 'text/event-stream' }, cache: 'no-store', signal: controller.signal })
      if (res.status >= 400 && res.status < 500) {
        // Like EventSource, a client error ends the stream for good (with the operator fetcher a
        // 401 also signs out). The owner reconciles through GET /state.
        void res.body?.cancel().catch(() => undefined)
        this.fail(true)
        return
      }
      if (!res.ok || !res.body) throw Error('stream unavailable')
      this.readyState = AuthEventStream.OPEN
      this.retryMs = RECONNECT_MS
      this.onopen?.()
      const parser = new SseParser()
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      for (;;) {
        const { value, done } = await reader.read()
        if (done || this.closed) break
        armStall()
        for (const frame of parser.push(value)) this.dispatch(frame)
        if (parser.retryMs !== null) this.retryMs = parser.retryMs
      }
      if (!this.closed) this.fail(false)
    } catch {
      if (!this.closed) this.fail(false)
    } finally {
      if (stall) clearTimeout(stall)
      if (this.controller === controller) this.controller = null
    }
  }

  private fail(permanent: boolean): void {
    if (this.closed) return
    if (permanent) {
      this.readyState = AuthEventStream.CLOSED
      this.onerror?.()
      return
    }
    this.readyState = AuthEventStream.CONNECTING
    this.onerror?.()
    if (this.closed) return
    const wait = this.retryMs
    this.retryMs = Math.min(this.retryMs * 2, MAX_RECONNECT_MS)
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      void this.connect()
    }, wait)
  }

  private dispatch(frame: SseFrame): void {
    const listeners = this.listeners.get(frame.event)
    if (!listeners?.size) return
    const e = new MessageEvent<string>(frame.event, { data: frame.data, lastEventId: frame.id ?? '' })
    for (const fn of listeners) fn(e)
  }
}
