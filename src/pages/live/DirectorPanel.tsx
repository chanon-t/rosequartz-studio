// Operator-only controls. Broadcast rendering never consumes these texts.
import { useRef, useState } from 'react'
import { api, errorMessage } from '../../api/client.ts'
import type { LiveEvent, LiveInstructionRevision, LiveResponse, Session } from '../../api/types.ts'
import { Icon } from '../../playground/Icon.tsx'
import { Section } from '../../ui/controls.tsx'

const INSTRUCTION_LIMIT = 4000
const COMMAND_LIMIT = 1000

export function LiveInstructionSetup({ value, onChange, disabled }: {
  value: string; onChange(value: string): void; disabled?: boolean
}) {
  return <Section title="Live instruction">
    <label className="field">
      <span>Optional · guidance for this session only</span>
      <textarea rows={3} maxLength={INSTRUCTION_LIMIT} disabled={disabled} value={value}
        placeholder="Today's theme, tone, or special behavior…" onChange={(e) => onChange(e.target.value)} />
    </label>
    <p className="note">Leave blank to use only the character instructions. You can edit this during the session.</p>
  </Section>
}

export function DirectorPanel({ session, events, responses, enabled, notify }: {
  session: Session; events: readonly LiveEvent[]; responses: readonly LiveResponse[];
  enabled: boolean; notify(message: string): void
}) {
  const [saved, setSaved] = useState<LiveInstructionRevision | null>(null)
  const [draft, setDraft] = useState<{ text: string; revision: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const stored = session.liveInstruction
  const current = saved && saved.revision >= (stored?.revision ?? 0) ? saved : stored
  const revision = current?.revision ?? 0
  const value = draft?.text ?? current?.text ?? ''
  const dirty = !!draft && value.trim() !== (current?.text ?? '')
  const conflicted = !!draft && draft.revision !== revision

  const [command, setCommand] = useState('')
  const [sending, setSending] = useState(false)
  const sendLock = useRef(false)
  const retry = useRef<{ text: string; requestId: string } | null>(null)
  const [last, setLast] = useState<LiveEvent | null>(null)
  const latest = last ? events.find((event) => event._id === last._id) ?? last : null
  const reply = latest ? responses.find((r) => r.triggerEventIds.includes(latest._id)) : undefined

  const save = async () => {
    if (!draft || savingRef.current || conflicted || !dirty) return
    savingRef.current = true
    setSaving(true)
    try {
      const next = await api.updateLiveInstruction(session._id, draft.text.trim(), draft.revision)
      setSaved(next)
      setDraft(null)
      notify(next.text ? 'Live instruction saved. Applies to the next decision.' : 'Live instruction cleared.')
    } catch (e) {
      notify('Could not save live instruction. ' + errorMessage(e))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const send = async () => {
    const text = command.trim()
    if (!enabled || !text || sendLock.current) return
    sendLock.current = true
    setSending(true)
    if (retry.current?.text !== text) retry.current = { text, requestId: crypto.randomUUID() }
    try {
      const result = await api.sendDirectorCommand(session._id, text, retry.current.requestId)
      setLast(result)
      setCommand('')
      retry.current = null
      notify(result.status === 'pending' ? 'Director command queued.' : 'Director command: ' + result.status + (result.decision?.reason ? ' · ' + result.decision.reason.replaceAll('_', ' ') : ''))
    } catch (e) {
      // An ambiguous network failure keeps the same request ID, making a retry idempotent.
      notify('Could not confirm command. Retry the same text. ' + errorMessage(e))
    } finally {
      sendLock.current = false
      setSending(false)
    }
  }

  return <section className="directorPanel">
    <details className="directorInstruction">
      <summary><span><Icon name="edit" /> Live instruction</span><small>{current?.text ? 'Active · r' + revision : 'Not set'}</small></summary>
      <label className="field">
        <span>Private guidance · revision {revision}</span>
        <textarea rows={4} value={value} maxLength={INSTRUCTION_LIMIT} disabled={saving}
          placeholder="Theme, tone, or behavior for this live…" onChange={(e) => setDraft({ text: e.target.value, revision: draft?.revision ?? revision })} />
      </label>
      {conflicted ? <p className="note warn">A newer revision was saved. Reload it before editing.</p> : null}
      <div className="directorActions">
        <button className="ghostBtn small" disabled={saving || !draft} onClick={() => setDraft(null)}>Reload saved</button>
        <button className="primaryBtn small" disabled={saving || !dirty || conflicted} onClick={() => void save()}>{saving ? 'Saving…' : 'Save instruction'}</button>
      </div>
      <p className="note">Save an empty instruction to clear it. Already generating or playing responses are unchanged.</p>
    </details>
    <div className="directorCommand">
      <div className="directorHead"><h3><Icon name="bolt" /> Director command</h3><span>High priority</span></div>
      <label className="field">
        <span>Private, one-time request</span>
        <textarea rows={3} maxLength={COMMAND_LIMIT} disabled={!enabled || sending} value={command}
          onChange={(e) => setCommand(e.target.value)} placeholder={`Ask ${session.characterSnapshot.name} to share a story, announce a break…`} />
      </label>
      <div className="directorActions">
        <small>{command.length}/{COMMAND_LIMIT}</small>
        <button className="primaryBtn small" disabled={!enabled || sending || !command.trim()} onClick={() => void send()}><Icon name="arrowRight" /> {sending ? 'Sending…' : 'Send command'}</button>
      </div>
      <p className="note">{enabled ? 'Runs after the current response, ahead of audience events. Does not interrupt audio.' : 'Connect TikTok to enable commands.'}</p>
      {latest ? <div className="directorLast" role="status"><b>Last command · {reply?.status ?? (latest.status === 'handled' ? 'generated' : latest.status)}</b>
        <p>{latest.type === 'director_command' ? latest.payload.text : ''}</p>
        {latest.decision?.reason && latest.status !== 'handled' ? <small>{latest.decision.reason.replaceAll('_', ' ')}</small> : null}
        {reply?.text ? <p>{reply.text}</p> : null}
      </div> : null}
    </div>
  </section>
}
