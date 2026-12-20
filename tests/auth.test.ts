import { afterEach, describe, expect, it, vi } from 'vitest'
import { auth } from '../src/api/auth.ts'
import { API_BASE, apiFetch, isApiUrl, withAuth } from '../src/api/client.ts'
import { SseParser } from '../src/api/sse.ts'

const later = (ms: number) => new Date(Date.now() + ms).toISOString()

afterEach(() => {
  auth.signOut()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('SSE parser', () => {
  it('parses named events, multi-line data, comments and ids across chunks', () => {
    const p = new SseParser()
    expect(p.push(': keep-alive\nevent: snapshot\nid: 1\nda')).toEqual([])
    expect(p.push('ta: {"a":\ndata: 1}\n\n')).toEqual([{ event: 'snapshot', data: '{"a":\n1}', id: '1' }])
    expect(p.push('data: plain\r\n\r\n')).toEqual([{ event: 'message', data: 'plain', id: '1' }])
  })

  it('keeps a trailing carriage return for the next chunk', () => {
    const p = new SseParser()
    expect(p.push('data: x\r')).toEqual([])
    expect(p.push('\n\r\n')).toEqual([{ event: 'message', data: 'x', id: null }])
  })

  it('reads retry and ignores frames without data', () => {
    const p = new SseParser()
    expect(p.push('retry: 2500\nevent: ping\n\n')).toEqual([])
    expect(p.retryMs).toBe(2500)
  })
})

describe('operator token', () => {
  it('is attached only to backend URLs', () => {
    auth.signedIn({ token: 'tok', username: 'operator', expiresAt: later(60_000) })
    expect(isApiUrl('/v1/sessions')).toBe(true)
    expect(isApiUrl(API_BASE + '/v1/health')).toBe(true)
    expect(isApiUrl('https://storage.googleapis.com/bucket/object?X-Goog-Signature=x')).toBe(false)
    expect(withAuth('/v1/characters').get('Authorization')).toBe('Bearer tok')
    expect(withAuth('https://storage.googleapis.com/b/o').get('Authorization')).toBeNull()
  })

  it('signs out when the backend answers 401, but not for storage URLs', async () => {
    auth.signedIn({ token: 'tok', username: 'operator', expiresAt: later(60_000) })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }))
    await apiFetch('https://storage.googleapis.com/b/o')
    expect(auth.state().status).toBe('signedIn')
    await apiFetch('/v1/sessions')
    expect(auth.state()).toMatchObject({ status: 'signedOut', notice: expect.stringMatching(/expired/) })
    expect(auth.token()).toBeNull()
  })

  it('expires on time without a request', () => {
    vi.useFakeTimers()
    auth.signedIn({ token: 'tok', username: 'operator', expiresAt: later(5_000) })
    vi.advanceTimersByTime(4_000)
    expect(auth.state().status).toBe('signedIn')
    vi.advanceTimersByTime(1_500)
    expect(auth.state().status).toBe('signedOut')
  })

  it('ignores 401 while authentication is disabled on the backend', () => {
    auth.disabled('local')
    auth.rejected()
    expect(auth.state()).toMatchObject({ status: 'disabled', username: 'local' })
  })
})
