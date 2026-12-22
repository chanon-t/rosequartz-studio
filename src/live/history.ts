// Read-only analysis of persisted sessions. No runtime, SSE, acknowledgements or paid calls.
import type { LiveEvent, LiveResponse, Session } from '../api/types.ts'
import { decisionConfidence, guardrailReason, isCooldownEvent, isGuardrailEvent, outputConfidence } from './guardrail.ts'

export const HISTORY_PAGE_SIZE = 200
export const HISTORY_RECORD_LIMIT = 20_000

export interface HistoryRecords<T> {
  items: T[]
  complete: boolean
}

/** Backend cursor pages are newest first, sorted by timestamp AND id. Do not use offset or dates. */
export async function collectHistory<T extends { _id: string }>(
  fetchPage: (limit: number, before?: string) => Promise<T[]>,
  signal: AbortSignal,
  maxRecords = HISTORY_RECORD_LIMIT,
  onProgress?: (count: number) => void,
): Promise<HistoryRecords<T>> {
  const items: T[] = []
  const ids = new Set<string>()
  let before: string | undefined
  while (items.length < maxRecords) {
    signal.throwIfAborted()
    const limit = Math.min(HISTORY_PAGE_SIZE, maxRecords - items.length)
    const page = await fetchPage(limit, before)
    signal.throwIfAborted()
    for (const row of page) {
      if (ids.has(row._id)) throw new Error('History cursor returned duplicate records. Please refresh.')
      items.push(row)
      ids.add(row._id)
    }
    onProgress?.(items.length)
    if (page.length < limit) return { items, complete: true }
    const cursor = page.at(-1)?._id
    if (!cursor || cursor === before) throw new Error('History cursor did not advance.')
    before = cursor
  }
  // Probe rather than claiming truncation when exactly maxRecords records exist.
  signal.throwIfAborted()
  const extra = await fetchPage(1, before)
  signal.throwIfAborted()
  return { items, complete: extra.length === 0 }
}

export interface HistoryData {
  session: Session
  events: HistoryRecords<LiveEvent>
  responses: HistoryRecords<LiveResponse>
  fetchedAt: string
}

export function elapsed(from?: string, to?: string): number | undefined {
  if (!from || !to) return
  const ms = Date.parse(to) - Date.parse(from)
  return Number.isFinite(ms) && ms >= 0 ? ms : undefined
}

function record(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : undefined
}
function number(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined
}
function providerLatency(v: unknown): number | undefined {
  return number(record(v)?.latencyMs)
}

/** Only export bounded diagnostic metadata, never the private context itself. */
export function podcastMemoryMetrics(r: LiveResponse) {
  const value = record(r.metrics?.podcastMemory)
  const scope = value?.scope
  if (scope !== 'none' && scope !== 'overview' && scope !== 'recent' && scope !== 'recall') return undefined
  const characters = number(value?.characters)
  if (characters === undefined) return undefined
  const recalledSegmentIds = Array.isArray(value?.recalledSegmentIds)
    ? value.recalledSegmentIds.filter((id): id is string => typeof id === 'string').slice(0, 2) : []
  return { scope, characters, recalledSegmentIds }
}

export function responseTimings(r: LiveResponse) {
  const m = r.metrics
  return {
    // queueMs includes decision time in the backend (measured when response creation starts).
    receiptToCreate: number(m?.queueMs),
    decision: providerLatency(m?.decision),
    llm: providerLatency(m?.llm),
    safety: providerLatency(m?.outputSafety),
    tts: providerLatency(m?.tts),
    createToReady: elapsed(r.createdAt, r.readyAt),
    readyToPlay: elapsed(r.readyAt, r.playedAt),
    playback: r.status === 'completed' ? elapsed(r.playedAt, r.completedAt) : undefined,
  }
}

export function latencySummary(values: readonly (number | undefined)[]) {
  const samples = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0).sort((a, b) => a - b)
  return {
    count: samples.length,
    average: samples.length ? samples.reduce((a, b) => a + b, 0) / samples.length : undefined,
    p95: samples.length ? samples[Math.ceil(samples.length * .95) - 1] : undefined,
  }
}

function counts(values: Iterable<string>) {
  const m = new Map<string, number>()
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export function indexHistory(events: readonly LiveEvent[], responses: readonly LiveResponse[]) {
  const eventsById = new Map(events.map((e) => [e._id, e]))
  const audienceResponses = responses.filter((r) => r.purpose !== 'preview')
  const responsesById = new Map(audienceResponses.map((r) => [r._id, r]))
  const byTrigger = new Map<string, LiveResponse>()
  // A batch can contain many events. Each can be linked even if updating its responseId failed.
  for (const r of audienceResponses) for (const id of r.triggerEventIds) if (!byTrigger.has(id)) byTrigger.set(id, r)
  const replyTo = (e: LiveEvent) => (e.responseId ? responsesById.get(e.responseId) : undefined) ?? byTrigger.get(e._id)
  return { eventsById, responsesById, replyTo }
}

/** An actual TikTok connection must have recorded its room ID; preparation alone is not LIVE. */
export function isRecordedLiveSession(s: Session): boolean {
  return s.mode === 'live' && s.eventSource === 'tiktok' && s.broadcastPhase !== 'preview' && !!s.tiktokRoomId
}

export function summarizeHistory(data: HistoryData) {
  const events = data.events.items.filter((e) => e.type !== 'director_command')
  const commands = data.events.items.filter((e) => e.type === 'director_command')
  const responses = data.responses.items.filter((r) => r.purpose !== 'preview' && r.purpose !== 'narration')
  const narration = data.responses.items.filter((r) => r.purpose === 'narration')
  const comments = events.filter((e) => e.type === 'comment')
  const guardrailEvents = events.filter(isGuardrailEvent)
  const cooldownEvents = comments.filter(isCooldownEvent)
  const index = indexHistory(events, responses)
  const timings = responses.map(responseTimings)
  const speech = responses.filter((r) => r.mode === 'speak')
  const delivered = comments.filter((e) => {
    const r = index.replyTo(e)
    return r?.mode === 'speak' && r.status === 'completed'
  }).length
  const commentToPlay = comments.map((e) => {
    const reply = index.replyTo(e)
    return reply?.mode === 'speak' ? elapsed(e.receivedAt, reply.playedAt) : undefined
  })
  return {
    events: events.length,
    directorCommands: commands.length,
    directorStatuses: counts(commands.map((e) => e.status)),
    viewers: new Set(events.map((e) => e.viewer.id)).size,
    comments: comments.length,
    delivered,
    guardrailEvents: guardrailEvents.length,
    guardrailReasons: counts(guardrailEvents.map((e) => guardrailReason(e) ?? 'Unknown')),
    cooldownEvents: cooldownEvents.length,
    cooldownViewers: new Set(cooldownEvents.map((e) => e.viewer.id)).size,
    likes: events.reduce((sum, e) => sum + (e.type === 'like' ? e.payload.count : 0), 0),
    gifts: events.reduce((sum, e) => sum + (e.type === 'gift' ? e.payload.quantity : 0), 0),
    joins: events.filter((e) => e.type === 'join').length,
    follows: events.filter((e) => e.type === 'follow').length,
    narration: { total: narration.length, completed: narration.filter((r) => r.status === 'completed').length, failed: narration.filter((r) => r.status === 'failed').length },
    responses: responses.length,
    speech: speech.length,
    completed: responses.filter((r) => r.status === 'completed').length,
    failed: responses.filter((r) => r.status === 'failed').length,
    latency: {
      commentToPlay: latencySummary(commentToPlay),
      receiptToCreate: latencySummary(timings.map((t) => t.receiptToCreate)),
      decision: latencySummary(timings.map((t) => t.decision)),
      llm: latencySummary(timings.map((t) => t.llm)),
      safety: latencySummary(timings.map((t) => t.safety)),
      tts: latencySummary(timings.map((t) => t.tts)),
      createToReady: latencySummary(timings.map((t) => t.createToReady)),
      readyToPlay: latencySummary(timings.map((t) => t.readyToPlay)),
    },
    eventStatuses: counts(events.map((e) => e.status)),
    responseStatuses: counts(responses.map((r) => r.status)),
    commentStatuses: counts(comments.map((e) => e.status)),
    skippedCommentReasons: counts(comments.filter((e) => e.status !== 'handled').map((e) => e.decision?.reason || e.status)),
    responseErrors: counts(responses.filter((r) => r.error).map((r) => r.error ?? 'unknown')),
  }
}

export type HistoryRow =
  | { kind: 'event'; id: string; at: string; event: LiveEvent }
  | { kind: 'response'; id: string; at: string; response: LiveResponse }
export type HistoryFilter = 'conversation' | 'all' | 'comment' | 'response' | 'issues' | 'guardrail' | 'like' | 'gift' | 'join' | 'director_command'

export function eventText(e: LiveEvent): string {
  switch (e.type) {
    case 'comment':
    case 'director_command': return e.payload.text
    case 'like': return e.payload.count.toLocaleString() + ' likes'
    case 'gift': return e.payload.name + ' × ' + e.payload.quantity
    case 'join': return 'Joined the LIVE'
    case 'follow': return 'Followed'
  }
}

export function timeline(events: readonly LiveEvent[], responses: readonly LiveResponse[]): HistoryRow[] {
  const rows: HistoryRow[] = [
    ...events.map((event): HistoryRow => ({ kind: 'event', id: 'e:' + event._id, at: event.receivedAt, event })),
    ...responses.filter((r) => r.purpose !== 'preview').map((response): HistoryRow => ({ kind: 'response', id: 'r:' + response._id, at: response.createdAt, response })),
  ]
  return rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id))
}

const issueEvents = new Set(['failed', 'blocked', 'expired', 'cancelled'])
export function matchesHistory(row: HistoryRow, filter: HistoryFilter, query = ''): boolean {
  let matches: boolean
  let searchable: string
  if (row.kind === 'event') {
    const e = row.event
    matches = filter === 'all' || filter === e.type || (filter === 'conversation' && (e.type === 'comment' || e.type === 'director_command')) ||
      (filter === 'issues' && issueEvents.has(e.status)) || (filter === 'guardrail' && isGuardrailEvent(e)) || (filter === 'join' && e.type === 'follow')
    searchable = [e.viewer.name, eventText(e), e.type, e.status, e.decision?.reason, guardrailReason(e), e.decision?.mode, e.decision?.intent, e.responseId, e._id, e.instructionRevision === undefined ? '' : 'revision ' + e.instructionRevision].join(' ')
  } else {
    const r = row.response
    matches = r.purpose !== 'preview' && (
      filter === 'all' || filter === 'conversation' || filter === 'response' ||
      (filter === 'issues' && (r.status === 'failed' || r.status === 'cancelled')) || (filter === 'guardrail' && r.error === 'output_blocked')
    )
    searchable = [r.text, r.mode, r.status, r.intent, r.emotion, r.error, r._id].join(' ')
  }
  return matches && searchable.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
}

/** Operator review file: private session guidance is included, not character prompts or credentials. */
export function historyExport(data: HistoryData) {
  const s = data.session
  const people = new Map<string, string>()
  const alias = (id: string) => {
    if (!people.has(id)) people.set(id, 'Viewer ' + (people.size + 1))
    return people.get(id)
  }
  return {
    version: 1,
    note: 'Viewer identifiers replaced; comment and reply text may still contain names or personal information. Contains private director commands and live instruction revisions; review before sharing. Pre-LIVE test speech excluded from all records and metrics. Counts describe captured records, not TikTok analytics.',
    complete: data.events.complete && data.responses.complete,
    fetchedAt: data.fetchedAt,
    session: {
      id: s._id, character: s.characterSnapshot.name, mode: s.mode, engine: s.engine,
      status: s.status, broadcastPhase: s.broadcastPhase, startedAt: s.liveStartedAt ?? s.startedAt,
      liveStartedAt: s.liveStartedAt, endedAt: s.endedAt,
      liveInstructionHistory: s.liveInstructionHistory ?? (s.liveInstruction ? [s.liveInstruction] : []),
      model: s.characterSnapshot.model, routerModel: s.characterSnapshot.routerModel,
      voice: { name: s.characterSnapshot.voice.name, provider: s.characterSnapshot.voice.provider, model: s.characterSnapshot.voice.model },
    },
    summary: summarizeHistory(data),
    events: [...data.events.items].reverse().map((e) => ({
      id: e._id, type: e.type, viewer: e.type === 'director_command' ? 'Director' : alias(e.viewer.id), payload: e.payload,
      source: e.source, instructionRevision: e.instructionRevision,
      viewerBehavior: e.viewerBehavior,
      receivedAt: e.receivedAt, occurredAt: e.occurredAt, status: e.status,
      decision: e.decision ? {
        mode: e.decision.mode, reason: e.decision.reason, intent: e.decision.intent,
        emotion: e.decision.emotion, priority: e.decision.priority, safe: e.decision.safe,
        latencyMs: providerLatency(e.decision.metrics),
        showMemoryScope: e.decision.showMemoryScope,
        ...decisionConfidence(e),
      } : undefined,
      responseId: e.responseId,
    })),
    responses: data.responses.items.filter((r) => r.purpose !== 'preview').reverse().map((r) => ({
      id: r._id, triggerEventIds: r.triggerEventIds, purpose: r.purpose ?? 'audience',
      mode: r.mode, intent: r.intent, emotion: r.emotion, status: r.status,
      text: r.text, error: r.error, createdAt: r.createdAt, readyAt: r.readyAt,
      playedAt: r.playedAt, completedAt: r.completedAt,
      audio: r.audio ? { durationMs: r.audio.durationMs, bytes: r.audio.bytes } : null,
      timingsMs: responseTimings(r),
      podcastMemory: podcastMemoryMetrics(r),
      outputSafetyProbability: outputConfidence(r.metrics),
      liveInstructionRevision: number(r.metrics?.liveInstructionRevision),
    })),
  }
}
