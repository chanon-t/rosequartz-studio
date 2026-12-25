import { describe, expect, it } from 'vitest'
import type { AckStatus, Character, LiveResponse, Scene } from '../src/api/types.ts'
import type { BehaviorRequest, BehaviorState } from '../src/engine/behavior/BehaviorController.ts'
import { toEventInput } from '../src/live/events.ts'
import { checkTikTokUsername, outputUrl, parseOutputParams } from '../src/live/output.ts'
import { PLAYBACK_LIMITS, ResponsePlayback, textDurationMs, type PlaybackOptions } from '../src/live/responsePlayback.ts'
import { DEFAULT_SESSION, resolveSelection } from '../src/studio/session.ts'

function response(id: string, patch: Partial<LiveResponse> = {}): LiveResponse {
  return {
    _id: id,
    sessionId: 's1',
    triggerEventIds: [],
    intent: 'talking',
    emotion: 'happy',
    mode: 'speak',
    status: 'ready',
    behavior: { intent: 'talking', emotion: 'happy', speak: false },
    audio: null,
    createdAt: new Date(0).toISOString(),
    ...patch,
  }
}

function harness(options: Omit<PlaybackOptions, 'tickMs'> = {}) {
  let now = 0
  const acks: [string, AckStatus][] = []
  const errors: string[] = []
  const runs: BehaviorRequest[] = []
  const player = { playing: false, ended: false, time: 0, duration: 0, loaded: 0, stops: 0, async load() { player.loaded++ }, stop() { player.stops++; player.playing = false }, setLoop() {} }
  const playback = new ResponsePlayback(
    {
      behavior: { run: (r) => { runs.push(r) }, subscribe: (fn: (s: BehaviorState) => void) => { fn({ intent: 'idle', phase: 'idle', speaking: false }); return () => {} } },
      player,
      fetchAudio: async () => new Blob(['RIFF']),
      ack: async (id, status) => { acks.push([id, status]) },
      clock: () => now,
      error: (m) => { errors.push(m) },
      changed: () => {},
    },
    { tickMs: 0, ...options },
  )
  const flush = () => new Promise((r) => setTimeout(r, 0))
  return { playback, acks, errors, runs, player, flush, advance: (ms: number) => { now += ms; playback.tick(now) } }
}

describe('ResponsePlayback', () => {
  it('performs a response once, however many snapshots repeat it', async () => {
    const h = harness()
    const r = response('r1', { text: 'สวัสดีค่ะ' })
    h.playback.offer(r)
    h.playback.offer(r)
    h.playback.offer({ ...r, status: 'playing' })
    expect(h.runs.filter((x) => x.intent === 'talking')).toHaveLength(1)
    h.advance(textDurationMs('สวัสดีค่ะ') + 1)
    await h.flush()
    h.playback.offer(r) // stale duplicate after completion
    expect(h.runs.filter((x) => x.intent === 'talking')).toHaveLength(1)
    expect(h.acks).toEqual([['r1', 'playing'], ['r1', 'completed']])
  })

  it('acknowledges audio as playing only once the browser plays it, then completed', async () => {
    const h = harness()
    h.playback.offer(response('r2', { behavior: { intent: 'talking', emotion: 'happy', speak: true }, audio: { mimeType: 'audio/wav', bytes: 4, url: '/v1/a' }, text: 'x' }))
    await h.flush()
    await h.flush()
    expect(h.runs.at(-1)).toMatchObject({ intent: 'talking', speak: true })
    h.advance(100)
    await h.flush()
    expect(h.acks).toEqual([])
    h.player.playing = true
    h.advance(100)
    await h.flush()
    expect(h.acks).toEqual([['r2', 'playing']])
    h.player.playing = false
    h.advance(100)
    await h.flush()
    expect(h.acks).toEqual([['r2', 'playing'], ['r2', 'completed']])
  })


  it('ignores narration gestures on audience replies', async () => {
    const h = harness()
    h.playback.offer(response('ordinary', {
      behavior: { intent: 'talking', emotion: 'relaxed', gesture: 'reflective', speak: false },
    }))
    await h.flush()
    expect(h.runs.at(-1)).toEqual({ intent: 'talking', emotion: 'relaxed', speak: false })
    h.playback.dispose()
  })

  it('advances prepared narration only after natural audio end', async () => {
    const h = harness()
    const clip = response('n1', { purpose: 'narration', behavior: { intent: 'surprised', emotion: 'surprised', gesture: 'gentleLean', speak: true }, audio: { mimeType: 'audio/wav', bytes: 4, url: '/v1/a' } })
    h.playback.offer(clip)
    await h.flush()
    expect(h.runs.at(-1)).toMatchObject({ intent: 'surprised', emotion: 'surprised', gesture: 'gentleLean', speak: true, narration: true })
    h.player.playing = true
    h.advance(100)
    expect(h.playback.status()).toMatchObject({ purpose: 'narration', stage: 'playing', mode: 'audio' })
    h.player.playing = false
    h.advance(100)
    await h.flush()
    expect(h.acks).toEqual([['n1', 'playing'], ['n1', 'failed']])
    h.playback.offer({ ...clip, _id: 'n2' })
    await h.flush()
    h.player.playing = true
    h.advance(100)
    h.player.playing = false
    h.player.ended = true
    h.advance(100)
    await h.flush()
    expect(h.playback.status().purpose).toBeUndefined()
    expect(h.acks.slice(2)).toEqual([['n2', 'playing'], ['n2', 'completed']])
  })

  it('fails (without "playing") when the audio never starts', async () => {
    const h = harness()
    h.playback.offer(response('r3', { audio: { mimeType: 'audio/wav', bytes: 4, url: '/v1/a' } }))
    await h.flush()
    await h.flush()
    h.advance(PLAYBACK_LIMITS.startMs + 1)
    await h.flush()
    expect(h.acks).toEqual([['r3', 'failed']])
  })

  it('never replays a response that is already playing elsewhere, and stop() sends no ack', async () => {
    const h = harness()
    h.playback.offer(response('r4', { status: 'playing' }))
    expect(h.runs).toHaveLength(0)
    h.playback.offer(response('r5'))
    h.playback.stop()
    await h.flush()
    expect(h.acks).toEqual([['r5', 'playing']])
    expect(h.runs.at(-1)).toEqual({ intent: 'idle' })
  })
})

describe('playback roles', () => {
  const wall = Date.parse('2026-12-20T10:00:10Z')

  it('a follower mirrors what the owner plays, without acknowledgements', async () => {
    const h = harness({ role: 'follower', wallClock: () => wall })
    const r = response('f1', { text: 'สวัสดีค่ะ' })
    h.playback.offer(r) // ready: the owner has not started it yet
    expect(h.runs).toHaveLength(0)
    h.playback.offer({ ...r, status: 'playing', playedAt: new Date(wall - 300).toISOString() })
    h.playback.offer({ ...r, status: 'playing', playedAt: new Date(wall - 300).toISOString() })
    expect(h.runs.filter((x) => x.intent === 'talking')).toHaveLength(1)
    expect(h.playback.status().subtitle).toBe('สวัสดีค่ะ')
    h.advance(textDurationMs('สวัสดีค่ะ') + 1)
    await h.flush()
    expect(h.acks).toEqual([])
    expect(h.playback.status().performed).toBe(1)
  })

  it('a follower skips a response that finished before it joined, and replaces an older one', async () => {
    const h = harness({ role: 'follower', wallClock: () => wall })
    h.playback.offer(response('old', { status: 'playing', text: 'a', playedAt: new Date(wall - 60_000).toISOString() }))
    expect(h.runs).toHaveLength(0)
    h.playback.offer(response('f2', { status: 'playing', text: 'first', playedAt: new Date(wall).toISOString() }))
    h.playback.offer(response('f3', { status: 'playing', text: 'second', playedAt: new Date(wall).toISOString(), behavior: { intent: 'laugh', emotion: 'happy', speak: false } }))
    expect(h.playback.status().responseId).toBe('f3')
    expect(h.runs.at(-1)).toMatchObject({ intent: 'laugh' })
    await h.flush()
    expect(h.acks).toEqual([])
  })

  it('a follower fails quietly when its muted copy cannot start', async () => {
    const h = harness({ role: 'follower', wallClock: () => wall })
    h.playback.offer(response('f4', { status: 'playing', playedAt: new Date(wall).toISOString(), behavior: { intent: 'talking', emotion: 'happy', speak: true }, audio: { mimeType: 'audio/wav', bytes: 4, url: '/v1/a' } }))
    await h.flush()
    await h.flush()
    h.advance(PLAYBACK_LIMITS.startMs + 1)
    await h.flush()
    expect(h.acks).toEqual([])
    expect(h.errors).toEqual([])
    expect(h.playback.status().responseId).toBeNull()
  })

  it('an owner recovering orphans reports a response left playing by its reload as failed, once', async () => {
    const h = harness({ recoverOrphans: true })
    const r = response('o1', { status: 'playing', text: 'x' })
    h.playback.offer(r)
    h.playback.offer(r)
    await h.flush()
    expect(h.runs).toHaveLength(0)
    expect(h.acks).toEqual([['o1', 'failed']])
    // The next ready response plays normally.
    h.playback.offer(response('o2', { text: 'y' }))
    await h.flush()
    expect(h.acks.at(-1)).toEqual(['o2', 'playing'])
  })

  it('without orphan recovery an unknown playing response is left alone (Live Simulation)', async () => {
    const h = harness()
    h.playback.offer(response('o3', { status: 'playing', text: 'x' }))
    await h.flush()
    expect(h.acks).toEqual([])
    expect(h.runs).toHaveLength(0)
  })
})

describe('broadcast output settings', () => {
  it('round-trips light, captions and aspect through the output URL', () => {
    const url = outputUrl({ light: { theme: 2, brightness: 120, angle: -40 }, captions: false, aspect: '16:9' }, 'http://localhost:5173/?renderer=gpu#/studio')
    expect(url).toBe('http://localhost:5173/?renderer=gpu#/output?light=2%2C120%2C-40&captions=0&aspect=16%3A9')
    expect(parseOutputParams(url.slice(url.indexOf('#')))).toEqual({ light: { theme: 2, brightness: 120, angle: -40 }, captions: false, aspect: '16:9' })
    expect(parseOutputParams('#/output')).toMatchObject({ captions: true, aspect: '9:16' })
  })

  it('normalizes TikTok usernames like the backend and rejects links', () => {
    expect(checkTikTokUsername(' @Rose.Quartz_ ')).toEqual({ username: 'rose.quartz_', problem: '' })
    expect(checkTikTokUsername('https://www.tiktok.com/@rose').problem).not.toBe('')
    expect(checkTikTokUsername('rose.').problem).not.toBe('')
    expect(checkTikTokUsername('').problem).not.toBe('')
  })
})

describe('backend mapping', () => {
  it('converts generated events to backend bodies with fresh idempotency keys', () => {
    const a = toEventInput({ type: 'gift', viewer: { id: 'mochi', name: 'Mochi' }, gift: 'Rose', quantity: 3, value: 1 })
    const b = toEventInput({ type: 'like', viewer: { id: 'mochi', name: 'Mochi' }, count: 99999 })
    expect(a).toMatchObject({ source: 'mock', type: 'gift', payload: { name: 'Rose', quantity: 3 } })
    expect(b.payload).toEqual({ count: 10000 })
    expect(a.externalEventId).not.toBe(b.externalEventId)
  })

  const ref = (assetId: string) => ({ assetId, version: 'v1' })
  const char = (id: string, motion: string): Character => ({
    _id: id, slug: id, name: id, instruction: 'i', behaviorInstruction: 'b', avatarId: id, llm: { model: 'm' }, status: 'active',
    voices: [{ id: 'v', name: 'V', provider: 'paxa', model: 'p', voiceId: 'v' }], defaultVoiceId: 'v',
    visualProfile: { defaultOutfitId: 'b', expressionProfileId: 'vrm-standard', motionProfileId: motion, animations: [], outfits: [{ id: 'a', name: 'A', model: ref('a') }, { id: 'b', name: 'B', model: ref('b') }] },
  })
  const scenes: Scene[] = [
    { id: 'room', name: 'Room', runtime: 'lavender-v1', asset: ref('room'), poses: ['sitting'], cameras: ['live', 'close', 'medium', 'wide'] },
    { id: 'plain', name: 'Plain', runtime: 'simple', poses: ['sitting', 'standing'], cameras: ['close', 'medium', 'wide'] },
  ]

  it('resolves defaults from the catalog without assuming a character', () => {
    const sel = resolveSelection(DEFAULT_SESSION, [char('nova', 'airina-idle')], scenes, { cpu: false })!
    expect(sel.character._id).toBe('nova')
    expect(sel.outfit?.id).toBe('b')
    expect(sel.scene?.id).toBe('room')
    expect(sel.cameras.map((c) => c.id)).toEqual(['close', 'medium', 'wide'])
    expect(sel.problems).toEqual([])
  })

  it('keeps characters without seated staging out of seated-only scenes', () => {
    const sel = resolveSelection({ ...DEFAULT_SESSION, sceneId: 'room' }, [char('nova', 'vrm-humanoid')], scenes, { cpu: false })!
    expect(sel.scene?.id).toBe('plain')
    expect(sel.poses).toEqual(['standing'])
    expect(sel.pose).toBe('standing')
  })
})
