import { describe, expect, it } from 'vitest'
import type { AckStatus, Character, LiveResponse, Scene } from '../src/api/types.ts'
import type { BehaviorRequest, BehaviorState } from '../src/engine/behavior/BehaviorController.ts'
import { toEventInput } from '../src/live/events.ts'
import { PLAYBACK_LIMITS, ResponsePlayback, textDurationMs } from '../src/live/responsePlayback.ts'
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

function harness() {
  let now = 0
  const acks: [string, AckStatus][] = []
  const runs: BehaviorRequest[] = []
  const player = { playing: false, time: 0, duration: 0, loaded: 0, stops: 0, async load() { player.loaded++ }, stop() { player.stops++; player.playing = false }, setLoop() {} }
  const playback = new ResponsePlayback(
    {
      behavior: { run: (r) => { runs.push(r) }, subscribe: (fn: (s: BehaviorState) => void) => { fn({ intent: 'idle', phase: 'idle', speaking: false }); return () => {} } },
      player,
      fetchAudio: async () => new Blob(['RIFF']),
      ack: async (id, status) => { acks.push([id, status]) },
      clock: () => now,
      error: () => {},
      changed: () => {},
    },
    { tickMs: 0 },
  )
  const flush = () => new Promise((r) => setTimeout(r, 0))
  return { playback, acks, runs, player, flush, advance: (ms: number) => { now += ms; playback.tick(now) } }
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
