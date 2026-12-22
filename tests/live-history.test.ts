import { describe, expect, it } from 'vitest'
import type { LiveEvent, LiveResponse, Session } from '../src/api/types.ts'
import {
  collectHistory, historyExport, indexHistory, isRecordedLiveSession, latencySummary, matchesHistory,
  summarizeHistory, timeline, type HistoryData,
} from '../src/live/history.ts'

const ts = (second: number) => new Date(Date.UTC(2026, 11, 21, 8, 0, second)).toISOString()
const session: Session = {
  _id: 's1', characterId: 'airina', mode: 'live', engine: 'ai', eventSource: 'tiktok',
  broadcastPhase: 'live', tiktokRoomId: '1234', status: 'ended', startedAt: ts(0), liveStartedAt: ts(4), endedAt: ts(30),
  configuration: { assetMode: 'registry', outfitId: 'model', sceneId: 'room', cameraPreset: 'medium', aspectRatio: '9:16', pose: 'sitting' },
  characterSnapshot: {
    name: 'Airina', avatarId: 'airina', model: 'test', routerModel: 'decision',
    voice: { id: 'v1', name: 'Cookie', provider: 'paxa', model: 'tts', voiceId: 'private-voice', instruction: 'private instruction' },
  },
}
const comment = (id: string, status: LiveEvent['status'], elapsed: number): LiveEvent => ({
  _id: id, sessionId: 's1', externalEventId: 'external-' + id, source: 'tiktok', type: 'comment',
  viewer: { id: 'private-viewer', name: 'Private Display Name' }, payload: { text: 'สวัสดีค่ะ' },
  receivedAt: ts(elapsed), status, priority: 1,
})
const reply = (id: string, status: LiveResponse['status'], triggerEventIds: string[]): LiveResponse => ({
  _id: id, sessionId: 's1', triggerEventIds, mode: 'speak', status, intent: 'talking', emotion: 'happy',
  behavior: { intent: 'talking', emotion: 'happy', speak: true }, text: 'สวัสดีค่ะ',
  audio: { mimeType: 'audio/wav', bytes: 200, url: '/private-audio', durationMs: 2000 },
  createdAt: ts(8), readyAt: ts(10), playedAt: ts(12), completedAt: ts(14),
  metrics: { queueMs: 3000, llm: { latencyMs: 700 }, tts: { latencyMs: 1000 } },
})
const a = comment('e1', 'handled', 5)
const b = comment('e2', 'handled', 7)
const c = { ...comment('e3', 'ignored', 9), decision: { mode: 'ignore' as const, reason: 'irrelevant', intent: 'idle' as const, emotion: 'neutral' as const, priority: 1, safe: true } }
const r = reply('r1', 'completed', ['e1', 'e2'])
const preview: LiveResponse = { ...reply('p1', 'completed', []), purpose: 'preview', createdAt: ts(1) }
const data: HistoryData = {
  session, fetchedAt: ts(31), events: { items: [c, b, a], complete: true },
  responses: { items: [r, preview], complete: true },
}

describe('history cursor pagination', () => {
  it('loads beyond the first 200, and probes an exact cap', async () => {
    const records = Array.from({ length: 401 }, (_, i) => ({ _id: String(i) }))
    const fetchPage = async (limit: number, before?: string) => records.slice(before === undefined ? 0 : Number(before) + 1, (before === undefined ? 0 : Number(before) + 1) + limit)
    const signal = new AbortController().signal
    expect(await collectHistory(fetchPage, signal)).toEqual({ items: records, complete: true })
    expect(await collectHistory(fetchPage, signal, 400)).toEqual({ items: records.slice(0, 400), complete: false })
    expect(await collectHistory(fetchPage, signal, 401)).toEqual({ items: records, complete: true })
  })

  it('rejects repeated cursors rather than silently double-counting', async () => {
    await expect(collectHistory(async () => Array.from({ length: 200 }, (_, i) => ({ _id: String(i) })), new AbortController().signal)).rejects.toThrow('duplicate')
  })
})

describe('recorded session review', () => {
  it('counts batched comments, excludes test speech and does not treat missing values as zero', () => {
    const s = summarizeHistory(data)
    expect(s.comments).toBe(3)
    expect(s.delivered).toBe(2)
    expect(s.responses).toBe(1)
    expect(s.viewers).toBe(1)
    expect(s.skippedCommentReasons).toEqual([{ name: 'irrelevant', count: 1 }])
    expect(s.latency.commentToPlay).toEqual({ count: 2, average: 6000, p95: 7000 })
    expect(s.latency.decision.count).toBe(0)
    expect(s.latency.tts.average).toBe(1000)
    expect(indexHistory(data.events.items, data.responses.items).replyTo(b)).toBe(r)
    expect(latencySummary([undefined, 10, 20, 30])).toEqual({ count: 3, average: 20, p95: 30 })
  })

  it('hides simulations, previews and never-connected sessions; keeps connected mock-engine LIVE', () => {
    expect(isRecordedLiveSession(session)).toBe(true)
    expect(isRecordedLiveSession({ ...session, engine: 'mock' })).toBe(true)
    expect(isRecordedLiveSession({ ...session, broadcastPhase: undefined })).toBe(true)
    expect(isRecordedLiveSession({ ...session, broadcastPhase: 'preview' })).toBe(false)
    expect(isRecordedLiveSession({ ...session, tiktokRoomId: undefined })).toBe(false)
    expect(isRecordedLiveSession({ ...session, mode: 'test', eventSource: 'mock' })).toBe(false)
  })

  it('excludes preview tests, preserves chronological order and supports Thai search', () => {
    const rows = timeline(data.events.items, data.responses.items)
    expect(rows.map((row) => row.id)).toEqual(['e:e1', 'e:e2', 'r:r1', 'e:e3'])
    expect(indexHistory(data.events.items, data.responses.items).responsesById.has('p1')).toBe(false)
    expect(rows.filter((row) => matchesHistory(row, 'conversation', 'สวัสดี')).length).toBe(4)
  })

  it('exports analysis without raw viewer IDs, display names, voice instructions or audio URLs', () => {
    const exported = historyExport(data)
    const json = JSON.stringify(exported)
    expect(exported.complete).toBe(true)
    expect(exported.responses.map((r) => r.id)).toEqual(['r1'])
    expect(exported.events.every((e) => e.viewer === 'Viewer 1')).toBe(true)
    for (const hidden of ['private-viewer', 'Private Display Name', 'private instruction', 'private-voice', '/private-audio']) {
      expect(json.includes(hidden)).toBe(false)
    }
    expect(historyExport({ ...data, events: { ...data.events, complete: false } }).complete).toBe(false)
  })
})

it('records private commands without counting the director as an audience viewer', () => {
  const director: LiveEvent = {
    _id: 'd1', sessionId: 's1', externalEventId: 'command-1', source: 'director',
    type: 'director_command', viewer: { id: 'director', name: 'Director' },
    payload: { text: 'Ask about the new year' }, receivedAt: ts(15), status: 'handled',
    priority: 5, instructionRevision: 2,
  }
  const revision = { revision: 2, text: 'Discuss travel', updatedAt: ts(10) }
  const withCommand: HistoryData = {
    ...data, session: { ...session, liveInstruction: revision, liveInstructionHistory: [revision] },
    events: { items: [director, ...data.events.items], complete: true },
  }
  const result = summarizeHistory(withCommand)
  expect(result.events).toBe(3)
  expect(result.viewers).toBe(1)
  expect(result.directorCommands).toBe(1)
  expect(timeline(withCommand.events.items, []).filter((row) => matchesHistory(row, 'director_command')).length).toBe(1)
  const exp = historyExport(withCommand)
  expect(exp.session.liveInstructionHistory).toEqual([revision])
  expect(exp.events.find((e) => e.id === 'd1')).toMatchObject({ viewer: 'Director', instructionRevision: 2 })
})

it('separates guardrail outcomes from normal persona skips and exports private diagnostics', () => {
  const cooldownUntil = ts(32)
  const repeat: LiveEvent = {
    ...comment('repeat', 'ignored', 12),
    decision: { mode: 'ignore', reason: 'viewer_repeat', intent: 'idle', emotion: 'neutral', priority: 0, safe: true },
    viewerBehavior: { recentComments: 1, repeatedComments: 1, confirmedDisruptive: 0 },
  }
  const cooldown: LiveEvent = {
    ...comment('cooldown', 'ignored', 13),
    decision: { mode: 'ignore', reason: 'viewer_repeat_cooldown', intent: 'idle', emotion: 'neutral', priority: 0, safe: true },
    viewerBehavior: { recentComments: 2, repeatedComments: 2, confirmedDisruptive: 0, cooldownUntil },
  }
  const later: LiveEvent = {
    ...comment('later', 'ignored', 14),
    decision: { mode: 'ignore', reason: 'viewer_cooldown', intent: 'idle', emotion: 'neutral', priority: 0, safe: true },
    viewerBehavior: { recentComments: 3, repeatedComments: 2, confirmedDisruptive: 0, cooldownUntil },
  }
  const history = { ...data, events: { ...data.events, items: [later, cooldown, repeat, ...data.events.items] } }
  const summary = summarizeHistory(history)
  expect(summary.guardrailEvents).toBe(3)
  expect(summary.cooldownEvents).toBe(2)
  expect(summary.cooldownViewers).toBe(1)
  expect(timeline(history.events.items, history.responses.items).filter((row) => matchesHistory(row, 'guardrail')).length).toBe(3)
  expect(timeline(history.events.items, []).filter((row) => matchesHistory(row, 'guardrail', 'repeated comment')).length).toBe(2)
  expect(historyExport(history).events.find((e) => e.id === 'cooldown')?.viewerBehavior).toEqual(cooldown.viewerBehavior)
  expect(JSON.stringify(historyExport(history))).not.toContain('private-viewer')
})

it('exports only relevant decision probability scores when providers return them', () => {
  const diagnosed: LiveEvent = {
    ...c,
    decision: { mode: 'ignore', reason: 'safety_uncertain', intent: 'idle', emotion: 'neutral', priority: 0, safe: false, metrics: { inputSafetyProbability: .74, disruptionProbability: .1, respondProbability: 1.4, private: 'not exported' } },
  }
  const review = historyExport({ ...data, events: { items: [diagnosed], complete: true } })
  expect(review.events[0]?.decision).toMatchObject({ inputSafetyProbability: .74, disruptionProbability: .1 })
  expect(review.events[0]?.decision?.respondProbability).toBeUndefined()
  expect(JSON.stringify(review)).not.toContain('not exported')
})

it('exports podcast memory scope and recalled IDs without copying the prompt', () => {
  const memoryReply: LiveResponse = { ...r, metrics: { podcastMemory: { scope: 'recall', characters: 1730, recalledSegmentIds: ['segment-2'], context: 'PRIVATE_NARRATION_CONTEXT' } } }
  const exported = historyExport({ ...data, responses: { items: [memoryReply], complete: true } })
  expect(exported.responses[0]?.podcastMemory).toEqual({ scope: 'recall', characters: 1730, recalledSegmentIds: ['segment-2'] })
  expect(JSON.stringify(exported)).not.toContain('PRIVATE_NARRATION_CONTEXT')
})
