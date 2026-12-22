import { useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../api/client.ts'
import type { LiveEvent, LiveResponse, Session } from '../api/types.ts'
import {
  collectHistory, elapsed, eventText, historyExport, indexHistory, isRecordedLiveSession, matchesHistory,
  podcastMemoryMetrics, responseTimings, summarizeHistory, timeline, type HistoryData, type HistoryFilter, type HistoryRow,
} from '../live/history.ts'
import { decisionConfidence, guardrailReason, isCooldownEvent, outputConfidence } from '../live/guardrail.ts'
import { Icon } from '../playground/Icon.tsx'
import { clockText, PageHeader } from '../ui/controls.tsx'
import { EVENT_ICON, EVENT_STATUS } from './live/EventFeed.tsx'

const SESSION_LIMIT = 200
const ROWS_PER_PAGE = 40
const fmtDate = (s?: string) => s ? new Date(s).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const fmtTime = (s?: string) => s ? new Date(s).toLocaleTimeString(undefined, { hour12: false }) : '—'
const fmtMs = (n?: number) => n === undefined ? '—' : n < 1000 ? Math.round(n) + ' ms' : (n / 1000).toFixed(2) + ' s'
const fmtNumber = (n: number) => n.toLocaleString()
const startAt = (s: Session) => s.liveStartedAt ?? s.startedAt
const duration = (s: Session) => {
  const ms = elapsed(startAt(s), s.endedAt)
  return ms === undefined ? '—' : clockText(ms)
}
const statusClass = (s: string) => s === 'failed' || s === 'blocked' ? 'bad' : s === 'completed' || s === 'ended' ? 'good' : s === 'active' || s === 'playing' ? 'active' : ''
const FILTERS: { id: HistoryFilter; name: string }[] = [
  { id: 'conversation', name: 'Conversation' }, { id: 'all', name: 'All live records' },
  { id: 'comment', name: 'Comments' }, { id: 'director_command', name: 'Director commands' }, { id: 'response', name: 'Responses' },
  { id: 'issues', name: 'Issues' }, { id: 'guardrail', name: 'Guardrail' }, { id: 'like', name: 'Likes' },
  { id: 'gift', name: 'Gifts' }, { id: 'join', name: 'Joins / follows' },
]

function downloadReview(data: HistoryData) {
  const blob = new Blob([JSON.stringify(historyExport(data), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'rosequartz-live-review-' + data.session.startedAt.slice(0, 10) + '-' + data.session._id.slice(0, 8) + '.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function LiveHistoryPage() {
  const [listing, setListing] = useState<{ sessions: Session[]; capped: boolean } | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    setListing(null)
    setError('')
    api.sessions({ limit: SESSION_LIMIT, mode: 'live' }, ctrl.signal).then((records) => {
      if (ctrl.signal.aborted) return
      const sessions = records.filter(isRecordedLiveSession)
      setListing({ sessions, capped: records.length === SESSION_LIMIT })
      // Prefer the most recent ended/failed broadcast that actually connected to TikTok.
      setSelected((previous) => sessions.some((s) => s._id === previous) ? previous :
        (sessions.find((s) => s.status !== 'active') ?? sessions[0])?._id ?? null)
    }).catch((e: unknown) => { if (!ctrl.signal.aborted) setError(errorMessage(e)) })
    return () => ctrl.abort()
  }, [reload])

  const sessions = listing?.sessions ?? null
  const chosen = sessions?.find((s) => s._id === selected)
  return (
    <div className="pageScroll historyPage">
      <PageHeader title="LIVE History" subtitle="Review real TikTok LIVE sessions, audience events and character replies.">
        <button className="ghostBtn" onClick={() => setReload((n) => n + 1)}><Icon name="reset" /> Refresh</button>
      </PageHeader>
      <div className="historyLayout">
        <aside className="historySessions">
          <div className="historySidebarHead">
            <h3>TikTok LIVE sessions</h3>
          </div>
          {error ? <p className="historyError" role="alert">{error}</p> : !sessions ? <p className="historyEmpty" role="status">Loading sessions…</p> :
            !sessions.length ? <p className="historyEmpty">No connected TikTok LIVE sessions yet.</p> :
              <ul className="historySessionList">
                {sessions.map((s) => <li key={s._id}>
                  <button className="historySession" aria-pressed={selected === s._id} onClick={() => setSelected(s._id)}>
                    <span className="historySessionName"><b>{s.characterSnapshot.name}</b><span className={'historyBadge ' + statusClass(s.status)}>{s.status}</span></span>
                    <small>{fmtDate(startAt(s))}</small>
                    <span className="historySessionMeta">TikTok LIVE · {s.engine === 'ai' ? 'Real AI' : 'Mock'}<span>{duration(s)}</span></span>
                    {s.tiktokUsername ? <small>@{s.tiktokUsername}</small> : null}
                  </button>
                </li>)}
              </ul>}
          {listing?.capped ? <p className="historyEmpty">Showing connected broadcasts among the latest {SESSION_LIMIT} LIVE-mode sessions.</p> : null}
        </aside>
        <section className="historyDetail" aria-label="Session review">
          {chosen ? <SessionHistory key={chosen._id + ':' + reload} id={chosen._id} /> :
            <div className="historyEmpty">Select a session to review its history.</div>}
        </section>
      </div>
    </div>
  )
}

function SessionHistory({ id }: { id: string }) {
  const [data, setData] = useState<HistoryData | null>(null)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState({ events: 0, responses: 0 })
  useEffect(() => {
    const ctrl = new AbortController()
    const { signal } = ctrl
    Promise.all([
      api.session(id, signal),
      collectHistory((limit, before) => api.events(id, limit, before, signal), signal, undefined, (events) => setProgress((p) => ({ ...p, events }))),
      collectHistory((limit, before) => api.responses(id, limit, before, signal), signal, undefined, (responses) => setProgress((p) => ({ ...p, responses }))),
    ]).then(([session, events, responses]) => {
      if (signal.aborted) return
      if (!isRecordedLiveSession(session)) throw new Error('This session did not connect to TikTok.')
      setData({ session, events, responses, fetchedAt: new Date().toISOString() })
    }).catch((e: unknown) => {
      if (signal.aborted) return
      setError(errorMessage(e))
      ctrl.abort()
    })
    return () => ctrl.abort()
  }, [id])
  if (error) return <div className="notice error" role="alert"><Icon name="alert" /><div><b>Could not load history</b><p>{error} · Use Refresh to try again.</p></div></div>
  if (!data) return <div className="historyEmpty" role="status">Loading records… {fmtNumber(progress.events)} events · {fmtNumber(progress.responses)} responses</div>
  return <HistoryReview data={data} />
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="historyStat"><span>{label}</span><strong>{value}</strong>{note ? <small>{note}</small> : null}</div>
}
function Breakdown({ title, items }: { title: string; items: { name: string; count: number }[] }) {
  return <div className="historyPanel historyBreakdown"><h3>{title}</h3>
    {items.length ? <ul>{items.map((item) => <li key={item.name}><span>{item.name.replaceAll('_', ' ')}</span><b>{fmtNumber(item.count)}</b></li>)}</ul> : <p className="note">No records</p>}
  </div>
}

function HistoryReview({ data }: { data: HistoryData }) {
  const s = data.session
  const summary = useMemo(() => summarizeHistory(data), [data])
  const index = useMemo(() => indexHistory(data.events.items, data.responses.items), [data])
  const rows = useMemo(() => timeline(data.events.items, data.responses.items), [data])
  const [filter, setFilter] = useState<HistoryFilter>('conversation')
  const [search, setSearch] = useState('')
  const [newest, setNewest] = useState(false)
  const [page, setPage] = useState(0)
  const [listening, setListening] = useState<LiveResponse | null>(null)
  const filtered = useMemo(() => {
    const matched = rows.filter((r) => matchesHistory(r, filter, search))
    return newest ? matched.reverse() : matched
  }, [rows, filter, search, newest])
  const pageCount = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE))
  const pageRows = filtered.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE)
  const full = data.events.complete && data.responses.complete
  const percentage = summary.comments ? Math.round(summary.delivered / summary.comments * 100) + '%' : '—'
  const jump = (r: LiveResponse) => {
    setFilter('response')
    setSearch(r._id)
    setPage(0)
  }
  const latencies = [
    ['Comment → speech starts', summary.latency.commentToPlay],
    ['First event → response created', summary.latency.receiptToCreate],
    ['Decision model', summary.latency.decision],
    ['LLM generation', summary.latency.llm],
    ['Output moderation', summary.latency.safety],
    ['TTS synthesis', summary.latency.tts],
    ['Response creation → ready', summary.latency.createToReady],
    ['Ready → playback starts', summary.latency.readyToPlay],
  ] as const
  return (
    <>
      <div className="historyReviewHead">
        <div>
          <div className="historyTitle"><h2>{s.characterSnapshot.name} · TikTok LIVE</h2><span className={'historyBadge ' + statusClass(s.status)}>{s.status}</span></div>
          <p>{fmtDate(startAt(s))} {s.endedAt ? '→ ' + fmtTime(s.endedAt) : ''} · {duration(s)}{s.tiktokUsername ? ' · @' + s.tiktokUsername : ''}</p>
          <p className="historyConfig">{s.engine === 'ai' ? 'Real AI' : 'Mock AI'} · {s.characterSnapshot.voice.name} ({s.characterSnapshot.voice.provider}) · {s.characterSnapshot.model}</p>
        </div>
        <div className="historyExport">
          <button className="ghostBtn" onClick={() => downloadReview(data)}><Icon name="download" /> Export JSON</button>
          <small>Viewer IDs replaced. Includes private instructions; review before sharing.</small>
        </div>
      </div>
      {!full ? <div className="notice warn" role="status"><Icon name="alert" /><div><b>Partial history</b><p>Only the latest records up to the safety limit were loaded. All metrics, filters and export describe the loaded records only.</p></div></div> : null}
      {s.status === 'active' ? <p className="historyCallout">Snapshot of an active session · Refresh for newer records.</p> : null}
      <section className="historyStats" aria-label="Session statistics">
        <Stat label="Captured events" value={fmtNumber(summary.events)} note={fmtNumber(summary.viewers) + ' distinct viewers · ' + summary.directorCommands + ' director commands (separate)'} />
        <Stat label="Comments" value={fmtNumber(summary.comments)} note={fmtNumber(summary.delivered) + ' linked to completed speech'} />
        <Stat label="Comment coverage" value={percentage} note="Completed speak responses / comments" />
        <Stat label="Responses completed" value={fmtNumber(summary.completed) + ' / ' + fmtNumber(summary.responses)} note={fmtNumber(summary.failed) + ' failed · ' + fmtNumber(summary.speech) + ' speech' + (summary.narration.total ? ' · ' + summary.narration.completed + '/' + summary.narration.total + ' narration segments completed separately' : '')} />
        <Stat label="Likes received" value={fmtNumber(summary.likes)} note={fmtNumber(summary.gifts) + ' gift items received'} />
        <Stat label="Comment to speech · P95" value={fmtMs(summary.latency.commentToPlay.p95)} note={summary.latency.commentToPlay.count + ' measured comments'} />
      </section>
      <p className="historyFootnote">Counts are from captured interaction records, not total TikTok viewers or official analytics.{s.engine === 'mock' ? ' Mock replies may be text-only.' : ''}</p>
      {(s.liveInstructionHistory?.length || s.liveInstruction) ? (
        <details className="historyPanel historyInstruction">
          <summary>Live instruction revisions ({s.liveInstructionHistory?.length ?? 1})</summary>
          {(s.liveInstructionHistory ?? (s.liveInstruction ? [s.liveInstruction] : [])).map((entry) => (
            <div key={entry.revision}><b>Revision {entry.revision}</b><small>{fmtDate(entry.updatedAt)}</small><p>{entry.text || 'Instruction cleared'}</p></div>
          ))}
        </details>
      ) : null}
      <div className="historyDiagnostics">
        <section className="historyPanel">
          <h3>Response latency</h3>
          <div className="historyTableScroll"><table className="historyLatency">
            <thead><tr><th>Stage</th><th>Average</th><th>P95</th><th>Samples</th></tr></thead>
            <tbody>{latencies.map(([name, l]) => <tr key={name}><td>{name}</td><td>{fmtMs(l.average)}</td><td>{fmtMs(l.p95)}</td><td>{l.count}</td></tr>)}</tbody>
          </table></div>
          <p className="note">Stages may overlap. First event → response created includes decision time; do not add it to decision latency. Missing measurements are not zero.</p>
        </section>
        <div className="historyBreakdowns">
          <Breakdown title="Comment outcomes" items={summary.commentStatuses} />
          <Breakdown title="Reasons comments were not handled" items={summary.skippedCommentReasons} />
          {summary.guardrailEvents > 0 ? <div className="historyPanel historyBreakdown">
            <h3>Guardrail outcomes</h3>
            <p className="note">{fmtNumber(summary.guardrailEvents)} affected events · {fmtNumber(summary.cooldownViewers)} viewers with reply cooldowns ({fmtNumber(summary.cooldownEvents)} events)</p>
            <ul>{summary.guardrailReasons.map((item) => <li key={item.name}><span>{item.name}</span><b>{fmtNumber(item.count)}</b></li>)}</ul>
            <button className="linkBtn" onClick={() => { setFilter('guardrail'); setSearch(''); setPage(0) }}>Review affected records <Icon name="arrowRight" /></button>
          </div> : null}
          <Breakdown title="Response errors" items={summary.responseErrors} />
          <Breakdown title="Event outcomes" items={summary.eventStatuses} />
          {summary.directorCommands ? <Breakdown title="Director command outcomes" items={summary.directorStatuses} /> : null}
          <Breakdown title="Response outcomes" items={summary.responseStatuses} />
        </div>
      </div>
      <section className="historyPanel historyTimeline">
        <div className="historyTimelineHead">
          <h3>Timeline <span>{fmtNumber(filtered.length)} records</span></h3>
          <button className="ghostBtn small" onClick={() => { setNewest(!newest); setPage(0) }}>{newest ? 'Newest first' : 'Oldest first'}</button>
        </div>
        <div className="historyFilters">
          <label className="field"><span>Show</span><select value={filter} onChange={(e) => { setFilter(e.target.value as HistoryFilter); setPage(0) }}>{FILTERS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <label className="field"><span>Search records</span><input placeholder="Viewer, text, reason or response ID" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} /></label>
          <button className="ghostBtn small" disabled={!search} onClick={() => { setSearch(''); setPage(0) }}>Clear</button>
        </div>
        {listening ? <HistoryAudio key={listening._id} response={listening} onClose={() => setListening(null)} /> : null}
        <ol className="historyTimelineList">
          {pageRows.map((row) => <TimelineItem key={row.id} row={row} base={startAt(s)} character={s.characterSnapshot.name}
            linked={row.kind === 'event' ? index.replyTo(row.event) : undefined} eventsById={index.eventsById} jump={jump} listen={setListening} />)}
          {!pageRows.length ? <li className="historyEmpty">No matching records. Try a different filter.</li> : null}
        </ol>
        <div className="historyPagination">
          <span>{filtered.length ? page * ROWS_PER_PAGE + 1 : 0}–{Math.min((page + 1) * ROWS_PER_PAGE, filtered.length)} of {fmtNumber(filtered.length)}</span>
          <div><button className="ghostBtn small" disabled={!page} onClick={() => setPage((p) => p - 1)}>Previous</button><span>{page + 1} / {pageCount}</span><button className="ghostBtn small" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)}>Next</button></div>
        </div>
      </section>
    </>
  )
}

function timestamp(at: string, base: string) {
  const ms = Date.parse(at) - Date.parse(base)
  return Number.isFinite(ms) ? (ms < 0 ? '−' : '+') + clockText(Math.abs(ms)) : '—'
}
function TimelineItem({ row, base, character, linked, eventsById, jump, listen }: {
  row: HistoryRow; base: string; character: string; linked?: LiveResponse; eventsById: ReadonlyMap<string, LiveEvent>;
  jump(r: LiveResponse): void; listen(r: LiveResponse): void
}) {
  const e = row.kind === 'event' ? row.event : undefined
  const r = row.kind === 'response' ? row.response : undefined
  const status = e?.status ?? r?.status ?? ''
  const label = e ? isCooldownEvent(e) ? 'Cooldown' : e.status === 'handled' ? 'Handled' : (EVENT_STATUS[e.status]?.label ?? e.status) : status
  const confidence = e ? decisionConfidence(e) : {}
  const score = (n: number | undefined) => n === undefined ? '—' : Math.round(n * 100) + '%'
  const outputSafety = r ? outputConfidence(r.metrics) : undefined
  const memory = r ? podcastMemoryMetrics(r) : undefined
  const triggerEvents = r?.triggerEventIds.map((id) => eventsById.get(id)).filter((x): x is LiveEvent => !!x) ?? []
  return <li className={'historyTimelineRow ' + (r ? 'reply' : '')}>
    <time title={fmtDate(row.at)}>{timestamp(row.at, base)}<small>{fmtTime(row.at)}</small></time>
    <span className={'historyGlyph ' + (r ? 'reply' : '')}><Icon name={e ? EVENT_ICON[e.type] : 'spark'} /></span>
    <div className="historyRowContent">
      <div className="historyRowTop"><b>{e?.viewer.name ?? character}</b><span>{e?.type === 'director_command' ? 'Director command' : e?.type ?? (r?.purpose === 'narration' ? 'Prepared narration' : r?.mode === 'react' ? 'Reaction' : 'Speech')}</span><span className={'historyBadge ' + statusClass(status)}>{label}</span></div>
      <p className="historyUtterance">{e ? eventText(e) : r?.text ?? (r?.mode === 'react' ? 'Nonverbal reaction' : 'No speech text recorded')}</p>
      {e?.instructionRevision !== undefined ? <p className="note">Live instruction revision {e.instructionRevision}</p> : null}
      {e?.decision ? <p className="historyDecision"><b>Decision:</b> {e.decision.mode} · {guardrailReason(e) ?? e.decision.reason.replaceAll('_', ' ')} · {e.decision.intent} / {e.decision.emotion} · {e.decision.safe ? 'safe' : 'not approved'}</p> : null}
      {e && (confidence.inputSafetyProbability !== undefined || confidence.disruptionProbability !== undefined || confidence.respondProbability !== undefined) ? <p className="note">Model scores · Input safety {score(confidence.inputSafetyProbability)} · Disruption {score(confidence.disruptionProbability)} · Respond {score(confidence.respondProbability)}</p> : null}
      {e && guardrailReason(e) && e.viewerBehavior ? <p className="note">Prior comments in 10s: {e.viewerBehavior.recentComments} · Repeats in 45s: {e.viewerBehavior.repeatedComments} · Confirmed disruption: {e.viewerBehavior.confirmedDisruptive}{e.viewerBehavior.cooldownUntil ? ' · Reply cooldown until ' + fmtTime(e.viewerBehavior.cooldownUntil) : ''}</p> : null}
      {linked ? <div className="historyLinked"><span>{linked.mode === 'speak' ? 'Speech' : 'Reaction'} · {linked.status}{linked.text ? ' · ' + linked.text : ''}</span><button className="linkBtn" onClick={() => jump(linked)}>View response <Icon name="arrowRight" /></button></div> : e?.responseId ? <p className="note">Linked response not in loaded records.</p> : null}
      {r ? <>
        {outputSafety !== undefined ? <p className="note">Output safety score {score(outputSafety)}</p> : null}
        {memory && <p className="note">Story memory · {memory.scope} · {fmtNumber(memory.characters)} characters{memory.recalledSegmentIds.length ? ' · recalled ' + memory.recalledSegmentIds.join(', ') : ''}</p>}
        {typeof r.metrics?.liveInstructionRevision === 'number' ? <p className="note">Live instruction revision {r.metrics.liveInstructionRevision}</p> : null}
        <p className="historyDecision">{r.intent} / {r.emotion}{r.audio ? ' · Audio' : ' · No audio'}{r.error ? ' · ' + r.error.replaceAll('_', ' ') : ''}</p>
        {triggerEvents.length ? <p className="historyTriggers">For {triggerEvents.slice(0, 4).map((x) => x.viewer.name + ': ' + eventText(x)).join(' · ')}{triggerEvents.length > 4 ? ' +' + (triggerEvents.length - 4) + ' more' : ''}{triggerEvents.length < r.triggerEventIds.length ? ' · Additional events not loaded' : ''}</p> : r.triggerEventIds.length ? <p className="note">{r.triggerEventIds.length} triggering events not in loaded records.</p> : null}
        <div className="historyStages">
          <span>Created {fmtTime(r.createdAt)}</span><span>Ready {fmtTime(r.readyAt)}</span><span>Played {fmtTime(r.playedAt)}</span><span>Terminal {fmtTime(r.completedAt)}</span>
        </div>
        <div className="historyStages">
          {Object.entries(responseTimings(r)).filter(([, ms]) => ms !== undefined).map(([k, ms]) => <span key={k}>{TIMING_LABELS[k] ?? k} {fmtMs(ms)}</span>)}
        </div>
        {r.audio ? <button className="ghostBtn small historyListen" onClick={() => listen(r)}><Icon name="volume" /> Listen to generated speech</button> : null}
      </> : null}
    </div>
  </li>
}
const TIMING_LABELS: Record<string, string> = {
  receiptToCreate: 'Receipt → create', decision: 'Decision', llm: 'LLM', safety: 'Safety', tts: 'TTS',
  createToReady: 'Create → ready', readyToPlay: 'Ready → play', playback: 'Playback',
}

function HistoryAudio({ response, onClose }: { response: LiveResponse; onClose(): void }) {
  const [state, setState] = useState<{ url?: string; error?: string }>({})
  useEffect(() => {
    const ctrl = new AbortController()
    let objectUrl: string | undefined
    if (response.audio) {
      api.audio(response.audio.url, ctrl.signal).then((blob) => {
        if (ctrl.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setState({ url: objectUrl })
      }).catch((e: unknown) => { if (!ctrl.signal.aborted) setState({ error: errorMessage(e) }) })
    }
    return () => { ctrl.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [response])
  return <div className="historyAudio">
    <div><b>Recorded response audio</b><button className="iconBtn small" onClick={onClose} aria-label="Close audio player"><Icon name="close" /></button></div>
    <p>{response.text ?? 'Generated speech'}</p>
    {state.url ? <audio src={state.url} controls autoPlay /> : <p role="status">{state.error ? 'Audio unavailable: ' + state.error : 'Loading audio…'}</p>}
    <small>Local replay only. Does not generate speech or send playback acknowledgements.</small>
  </div>
}
