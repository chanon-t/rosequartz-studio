// Voice profiles for one character: browse provider catalogs, audition with editable text,
// keep several profiles and pick the default. Saved with the existing character PUT.
// Auditions are paid backend requests played on their own audio element (never through a
// live session).
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError, errorMessage } from '../../api/client.ts'
import type { CatalogVoice, Character, CharacterInput, TtsProvider, TtsProviderId, VoiceProfile } from '../../api/types.ts'
import { Icon } from '../../playground/Icon.tsx'
import { catalog } from '../../studio/catalog.ts'
import { Segmented } from '../../ui/controls.tsx'

const SAMPLE_TEXT = 'สวัสดีค่า ยินดีที่ได้เจอนะคะ วันนี้มานั่งคุยกันสบาย ๆ นะคะ'
const PROVIDER_ORDER: TtsProviderId[] = ['paxa', 'cartesia', 'gemini']
/** Providers whose voice profiles carry the optional `instruction` (Paxa: the backend adapter
 *  prefixes it in square brackets; Gemini: style metadata). Sent raw: never prefixed here. */
const INSTRUCTION_PROVIDERS: ReadonlySet<TtsProviderId> = new Set(['paxa', 'gemini'])

/** Body for PUT /v1/characters/:id: exactly the fields the backend accepts. */
export function characterInput(c: Character, patch: Partial<CharacterInput> = {}): CharacterInput {
  const { slug, name, instruction, behaviorInstruction, avatarId, llm, voices, defaultVoiceId, visualProfile, status } = c
  return { slug, name, instruction, behaviorInstruction, avatarId, llm, voices, defaultVoiceId, ...(visualProfile ? { visualProfile } : {}), status, ...patch }
}

const cleanVoice = (v: VoiceProfile): VoiceProfile => {
  const { id, name, provider, model, voiceId } = v
  const instruction = v.instruction?.trim()
  return { id, name: name.trim(), provider, model: model.trim(), voiceId: voiceId.trim(), ...(INSTRUCTION_PROVIDERS.has(provider) && instruction ? { instruction } : {}) }
}

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

function uniqueId(name: string, taken: readonly string[]): string {
  const base = slugify(name) || 'voice'
  let id = base
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`
  return id
}

function previewBlocker(p: TtsProvider | undefined): string | null {
  if (!p) return 'Provider information unavailable'
  if (!p.configured) return `${p.name} is not configured on the backend`
  if (!p.previewEnabled) return 'Auditions need real AI enabled on the backend (ALLOW_REAL_AI=true)'
  return null
}

export function VoiceSettings({ character, notify }: { character: Character; notify(msg: string): void }) {
  const [providers, setProviders] = useState<TtsProvider[] | null>(null)
  const [providerError, setProviderError] = useState('')
  const [voices, setVoices] = useState<VoiceProfile[]>(character.voices)
  const [defaultId, setDefaultId] = useState(character.defaultVoiceId)
  const [editing, setEditing] = useState<{ index: number | null; voice: VoiceProfile } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  // Reset the draft when another character is selected or the saved record changes.
  useEffect(() => {
    setVoices(character.voices)
    setDefaultId(character.defaultVoiceId)
    setEditing(null)
    setSaveError('')
  }, [character])

  useEffect(() => {
    let alive = true
    api.ttsProviders().then(
      (p) => alive && setProviders(p),
      (e: unknown) => alive && setProviderError(errorMessage(e)),
    )
    return () => { alive = false }
  }, [])

  const dirty = useMemo(
    () => defaultId !== character.defaultVoiceId || JSON.stringify(voices) !== JSON.stringify(character.voices),
    [voices, defaultId, character],
  )

  const save = async () => {
    setSaving(true)
    setSaveError('')
    try {
      const saved = await api.replaceCharacter(character._id, characterInput(character, { voices: voices.map(cleanVoice), defaultVoiceId: defaultId }))
      catalog.putCharacter(saved)
      notify('Voice profiles saved')
    } catch (e) {
      setSaveError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const providerName = (id: TtsProviderId) => providers?.find((p) => p.id === id)?.name ?? id

  const startNew = () => {
    const p = providers?.find((x) => x.configured) ?? providers?.[0]
    const provider = p?.id ?? 'paxa'
    setEditing({ index: null, voice: { id: '', name: '', provider, model: p?.defaultModel ?? '', voiceId: '' } })
  }

  const apply = (v: VoiceProfile) => {
    const next = editing?.index == null ? [...voices, v] : voices.map((x, i) => (i === editing.index ? v : x))
    setVoices(next)
    setEditing(null)
  }

  return (
    <div className="voiceSettings">
      {providerError ? <p className="note warn">TTS providers unavailable: {providerError}</p> : null}
      <ul className="voiceList" role="radiogroup" aria-label="Default voice">
        {voices.map((v, i) => (
          <li key={v.id} className={'voiceRow' + (editing?.index === i ? ' editing' : '')}>
            <label className="voiceDefault" title="Default voice for new sessions">
              <input type="radio" name={'default-voice-' + character._id} checked={defaultId === v.id} onChange={() => setDefaultId(v.id)} />
            </label>
            <span className="voiceText">
              <b>
                {v.name}
                {defaultId === v.id ? <em>default</em> : null}
              </b>
              <small>
                {providerName(v.provider)} · {v.voiceId} · {v.model}
              </small>
            </span>
            <button className="iconBtn small" title="Edit or audition" onClick={() => setEditing({ index: i, voice: { ...v } })}>
              <Icon name="edit" />
            </button>
            <button
              className="iconBtn small"
              title={defaultId === v.id ? 'Choose another default first' : 'Remove voice profile'}
              disabled={defaultId === v.id || voices.length < 2}
              onClick={() => {
                setVoices(voices.filter((_, j) => j !== i))
                if (editing?.index === i) setEditing(null)
              }}
            >
              <Icon name="remove" />
            </button>
          </li>
        ))}
      </ul>

      {editing ? (
        <VoiceEditor
          key={editing.index ?? 'new'}
          initial={editing.voice}
          isNew={editing.index == null}
          takenIds={voices.filter((_, i) => i !== editing.index).map((v) => v.id)}
          providers={providers}
          onApply={apply}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button className="ghostBtn wide" disabled={voices.length >= 20} onClick={startNew}>
          <Icon name="plus" />
          Add voice profile
        </button>
      )}

      {dirty || saveError ? (
        <div className="saveBar">
          {saveError ? <p className="note warn">{saveError}</p> : <p className="note">Unsaved voice changes.</p>}
          <div className="saveActions">
            <button
              className="ghostBtn"
              disabled={saving}
              onClick={() => {
                setVoices(character.voices)
                setDefaultId(character.defaultVoiceId)
                setEditing(null)
                setSaveError('')
              }}
            >
              Discard
            </button>
            <button className="primaryBtn small" disabled={saving || !dirty || !!editing} title={editing ? 'Apply or cancel the open editor first' : undefined} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save voices'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function VoiceEditor(p: {
  initial: VoiceProfile
  isNew: boolean
  takenIds: string[]
  providers: TtsProvider[] | null
  onApply(v: VoiceProfile): void
  onCancel(): void
}) {
  const [v, setV] = useState<VoiceProfile>(p.initial)
  const provider = p.providers?.find((x) => x.id === v.provider)
  const set = (patch: Partial<VoiceProfile>) => setV((cur) => ({ ...cur, ...patch }))
  const id = p.isNew ? uniqueId(v.name || v.voiceId, p.takenIds) : v.id
  const problem = !v.name.trim() ? 'Name the profile' : !v.voiceId.trim() ? 'Choose a voice or enter a provider voice ID' : !v.model.trim() ? 'Enter a model' : null

  return (
    <div className="voiceEditor">
      <div className="sectionHead">
        <h3>{p.isNew ? 'New voice profile' : 'Edit ' + p.initial.name}</h3>
      </div>
      <Segmented<TtsProviderId>
        label="Provider"
        small
        value={v.provider}
        onChange={(provider) => {
          const next = p.providers?.find((x) => x.id === provider)
          set({ provider, model: next?.defaultModel ?? '', voiceId: '', instruction: undefined })
        }}
        options={PROVIDER_ORDER.map((id) => {
          const x = p.providers?.find((y) => y.id === id)
          return { id, label: x?.name ?? id, title: x && !x.configured ? 'Not configured on the backend' : undefined }
        })}
      />
      {provider && !provider.configured ? <p className="note warn">{provider.name} is not configured on the backend. You can save the profile; sessions using it will be refused until it is.</p> : null}
      <div className="formRow">
        <label className="field grow">
          <span>Profile name</span>
          <input value={v.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Cookie" />
        </label>
        <label className="field grow">
          <span>Model</span>
          <input value={v.model} maxLength={150} onChange={(e) => set({ model: e.target.value })} />
        </label>
      </div>
      <VoiceBrowser provider={provider} selected={v.voiceId} onPick={(cv) => set({ voiceId: cv.id, model: cv.model || v.model, name: v.name || cv.name })} />
      <label className="field">
        <span>Provider voice ID (manual entry allowed)</span>
        <input value={v.voiceId} maxLength={150} onChange={(e) => set({ voiceId: e.target.value })} spellCheck={false} />
      </label>
      {v.provider === 'paxa' ? (
        <label className="field">
          <span>Voice Instruction (optional)</span>
          <input value={v.instruction ?? ''} maxLength={1000} onChange={(e) => set({ instruction: e.target.value })} placeholder="น่ารักสดใส" />
        </label>
      ) : v.provider === 'gemini' && provider?.supportsInstruction ? (
        <label className="field">
          <span>Voice instruction (style metadata, not spoken)</span>
          <textarea rows={3} maxLength={1000} value={v.instruction ?? ''} onChange={(e) => set({ instruction: e.target.value })} placeholder="Speak natural Thai in a soft, warm voice." />
        </label>
      ) : null}
      <Audition voice={v} provider={provider} />
      <p className="note">Profile ID: <code>{id || '—'}</code>{p.isNew ? ' (from the name; fixed once saved)' : ''}</p>
      <div className="saveActions">
        <button className="ghostBtn" onClick={p.onCancel}>
          Cancel
        </button>
        <button className="primaryBtn small" disabled={!!problem || !id} title={problem ?? undefined} onClick={() => p.onApply(cleanVoice({ ...v, id }))}>
          {p.isNew ? 'Add profile' : 'Apply'}
        </button>
      </div>
    </div>
  )
}

function VoiceBrowser({ provider, selected, onPick }: { provider: TtsProvider | undefined; selected: string; onPick(v: CatalogVoice): void }) {
  const [q, setQ] = useState('')
  const [language, setLanguage] = useState('')
  const [list, setList] = useState<CatalogVoice[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const req = useRef(0)
  const remote = provider?.catalog === 'remote'

  const fetchPage = async (after: string | null) => {
    if (!provider) return
    const token = ++req.current
    setBusy(true)
    setError('')
    try {
      const page = await api.ttsVoices({ provider: provider.id, q: q.trim() || undefined, language: remote && language.trim() ? language.trim() : undefined, cursor: after ?? undefined, limit: 30 })
      if (token !== req.current) return
      setList((cur) => (after ? [...cur, ...page.voices] : page.voices))
      setCursor(page.nextCursor)
    } catch (e) {
      if (token !== req.current) return
      setError(e instanceof ApiError && e.unavailable ? `${provider.name} catalog unavailable: ${e.message}` : errorMessage(e))
      if (!after) setList([])
      setCursor(null)
    } finally {
      if (token === req.current) setBusy(false)
    }
  }

  // Search as you type (debounced); same filters for "Load more".
  useEffect(() => {
    if (!provider) return
    if (!provider.catalogAvailable) {
      setList([])
      setCursor(null)
      setError(`${provider.name} catalog needs its API key on the backend. Enter a voice ID manually.`)
      return
    }
    const t = setTimeout(() => void fetchPage(null), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider?.id, provider?.catalogAvailable, q, language])

  if (!provider) return null
  return (
    <div className="voiceBrowser">
      <div className="formRow">
        <label className="field grow">
          <span>Search {provider.name} voices</span>
          <input value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} placeholder="Name or ID" />
        </label>
        {remote ? (
          <label className="field narrow">
            <span>Language</span>
            <input value={language} maxLength={5} onChange={(e) => setLanguage(e.target.value)} placeholder="th" />
          </label>
        ) : null}
      </div>
      {error ? <p className="note warn">{error}</p> : null}
      <ul className="voiceResults" aria-busy={busy}>
        {list.map((cv) => (
          <li key={cv.id}>
            <button className={'voiceResult' + (cv.id === selected ? ' on' : '')} onClick={() => onPick(cv)} title={cv.description ?? cv.id}>
              <b>{cv.name}</b>
              <small>{[cv.language, cv.gender, cv.id !== cv.name ? cv.id : null].filter(Boolean).join(' · ')}</small>
              {cv.id === selected ? <Icon name="check" /> : null}
            </button>
          </li>
        ))}
        {!list.length && !busy && !error ? <li className="note">No voices match.</li> : null}
      </ul>
      {cursor ? (
        <button className="linkBtn" disabled={busy} onClick={() => void fetchPage(cursor)}>
          {busy ? 'Loading…' : 'Load more'}
        </button>
      ) : busy ? (
        <span className="note">Loading…</span>
      ) : null}
    </div>
  )
}

function Audition({ voice, provider }: { voice: VoiceProfile; provider: TtsProvider | undefined }) {
  const [text, setText] = useState(SAMPLE_TEXT)
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle')
  const [error, setError] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const url = useRef<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  const release = () => {
    audio.current?.pause()
    audio.current = null
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = null
  }
  useEffect(() => () => {
    abort.current?.abort()
    release()
  }, [])

  const blocker = previewBlocker(provider) ?? (!voice.voiceId.trim() ? 'Choose a voice first' : !text.trim() ? 'Enter preview text' : null)

  const play = async () => {
    release()
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setError('')
    setState('loading')
    try {
      const blob = await api.ttsPreview(
        { provider: voice.provider, model: voice.model.trim(), voiceId: voice.voiceId.trim(), text: text.trim().slice(0, 500), ...(INSTRUCTION_PROVIDERS.has(voice.provider) && voice.instruction?.trim() ? { instruction: voice.instruction.trim() } : {}) },
        ctrl.signal,
      )
      if (ctrl.signal.aborted) return
      url.current = URL.createObjectURL(blob)
      const el = new Audio(url.current)
      audio.current = el
      el.onended = () => setState('idle')
      el.onerror = () => {
        setState('idle')
        setError('This audio could not be played.')
      }
      await el.play()
      setState('playing')
    } catch (e) {
      if (ctrl.signal.aborted) return
      setState('idle')
      setError(e instanceof ApiError && e.conflict ? 'Another audition is still running. Try again in a moment.' : errorMessage(e))
    }
  }

  return (
    <div className="audition">
      <label className="field">
        <span>Audition text</span>
        <textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} lang="th" />
      </label>
      <div className="auditionBar">
        {state === 'idle' ? (
          <button className="ghostBtn" disabled={!!blocker} title={blocker ?? 'Synthesize with the selected voice (paid request)'} onClick={() => void play()}>
            <Icon name="volume" />
            Audition
          </button>
        ) : (
          <button
            className="ghostBtn active"
            onClick={() => {
              abort.current?.abort()
              release()
              setState('idle')
            }}
          >
            <Icon name="stop" />
            {state === 'loading' ? 'Synthesizing…' : 'Stop'}
          </button>
        )}
        <small>{blocker ?? 'Paid request · real TTS'}</small>
      </div>
      {error ? <p className="note warn">{error}</p> : null}
    </div>
  )
}
