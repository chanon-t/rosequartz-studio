// Mock speech library editor: Thai response lines per category, optional local audio for
// fixed-text lines, and "say now" during a session.
import { useEffect, useReducer, useRef, useState, type ChangeEvent } from 'react'
import { hasPlaceholders, SPEECH_CATEGORIES, type SpeechCategory, type SpeechLibrary, type SpeechLine } from '../../live/speech.ts'
import { Icon } from '../../playground/Icon.tsx'

const ACCEPT = 'audio/*,.wav,.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm'
const MAX_AUDIO_BYTES = 30 * 1024 * 1024

/** Read the duration (and check the browser can decode the file). */
function audioDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const a = new Audio()
    const done = (fn: () => void) => {
      a.removeAttribute('src')
      URL.revokeObjectURL(url)
      fn()
    }
    a.preload = 'metadata'
    a.onloadedmetadata = () => done(() => resolve(Number.isFinite(a.duration) ? a.duration : 0))
    a.onerror = () => done(() => reject(Error('This audio format is not supported by this browser.')))
    a.src = url
  })
}

export function SpeechLibraryDialog(p: { library: SpeechLibrary; open: boolean; onClose(): void; canSay: boolean; onSay(lineId: string): void; notify(msg: string): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const [category, setCategory] = useState<SpeechCategory>('join')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState('')
  const fileFor = useRef<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const lib = p.library

  useEffect(() => lib.subscribe(rerender), [lib])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (p.open && !d.open) d.showModal()
    if (!p.open && d.open) d.close()
  }, [p.open])

  const lines = lib.list(category)
  const cat = SPEECH_CATEGORIES.find((c) => c.id === category)!
  const withAudio = lib.list().filter((l) => l.audio).length

  const pair = (line: SpeechLine) => {
    fileFor.current = line.id
    input.current?.click()
  }
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    const id = fileFor.current
    if (!f || !id) return
    try {
      if (f.size > MAX_AUDIO_BYTES) throw Error('File is larger than 30 MB.')
      const duration = await audioDuration(f)
      lib.attachAudio(id, f, { name: f.name, duration })
      p.notify('Paired ' + f.name + '. Make sure the recording says exactly this line.')
    } catch (err) {
      p.notify('Could not pair audio. ' + (err instanceof Error ? err.message : String(err)))
    }
  }
  const save = (line: SpeechLine) => {
    try {
      lib.update(line.id, draft)
      setEditing(null)
    } catch (err) {
      p.notify(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <dialog ref={ref} className="libraryDialog" onClose={p.onClose} onCancel={p.onClose}>
      <div className="libHead">
        <div>
          <h2>Mock speech library</h2>
          <p>
            {lib.list().length} lines · {withAudio} with paired audio. Text is saved in this browser; audio stays in this tab only and is never uploaded.
          </p>
        </div>
        <button className="iconBtn" title="Close" onClick={p.onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className="libBody">
        <nav className="libCats" aria-label="Categories">
          {SPEECH_CATEGORIES.map((c) => (
            <button key={c.id} aria-current={c.id === category} onClick={() => { setCategory(c.id); setEditing(null) }}>
              {c.label}
              <small>{lib.list(c.id).length}</small>
            </button>
          ))}
        </nav>
        <div className="libLines">
          <p className="note">
            <b>{cat.label}</b> · {cat.when}. Placeholders: <code>{'{name}'}</code> <code>{'{gift}'}</code> <code>{'{count}'}</code>. Audio can be paired only with fixed text, so subtitles always match what is heard.
          </p>
          <ul>
            {lines.map((l) => {
              const fixed = !hasPlaceholders(l.text)
              return (
                <li key={l.id} className={'libLine' + (l.audio ? ' paired' : '')}>
                  {editing === l.id ? (
                    <div className="libEdit">
                      <textarea rows={2} maxLength={280} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
                      <div className="libActions">
                        <button className="ghostBtn" onClick={() => setEditing(null)}>Cancel</button>
                        <button className="primaryBtn small" onClick={() => save(l)}>Save</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="libText">
                        {l.text}
                        {l.audio ? (
                          <small>
                            <Icon name="volume" /> {l.audio.name} · {l.audio.duration.toFixed(1)} s
                          </small>
                        ) : null}
                      </span>
                      <span className="libActions">
                        {p.canSay ? (
                          <button className="iconBtn small" title="Say now in the running session" onClick={() => p.onSay(l.id)}>
                            <Icon name="play" />
                          </button>
                        ) : null}
                        {l.audio ? (
                          <button className="iconBtn small" title="Remove paired audio" onClick={() => lib.detachAudio(l.id)}>
                            <Icon name="volume" />
                          </button>
                        ) : (
                          <button className="iconBtn small" title={fixed ? 'Pair a local audio file with this line' : 'Audio needs fixed text (no placeholders)'} disabled={!fixed} onClick={() => pair(l)}>
                            <Icon name="upload" />
                          </button>
                        )}
                        <button className="iconBtn small" title={l.audio ? 'Remove the audio before editing' : 'Edit text'} disabled={!!l.audio} onClick={() => { setEditing(l.id); setDraft(l.text) }}>
                          <Icon name="edit" />
                        </button>
                        <button className="iconBtn small" title="Delete line" onClick={() => lib.remove(l.id)}>
                          <Icon name="remove" />
                        </button>
                      </span>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
          <form
            className="libAdd"
            onSubmit={(e) => {
              e.preventDefault()
              if (!adding.trim()) return
              lib.add(category, adding)
              setAdding('')
            }}
          >
            <input value={adding} maxLength={280} onChange={(e) => setAdding(e.target.value)} placeholder={'New ' + cat.label.toLowerCase() + ' line… (refer to the character as Airina)'} />
            <button className="ghostBtn" type="submit" disabled={!adding.trim()}>
              Add
            </button>
          </form>
        </div>
      </div>
      <div className="libFoot">
        <button className="ghostBtn" onClick={() => { if (confirm('Restore the sample lines? Your edits and paired audio are removed.')) lib.resetToSamples() }}>
          <Icon name="undo" />
          Restore samples
        </button>
        <button className="primaryBtn small" onClick={p.onClose}>Done</button>
      </div>
      <input ref={input} type="file" accept={ACCEPT} hidden onChange={onFile} />
    </dialog>
  )
}
