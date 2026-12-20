// Mock speech library: Thai response lines by category, optionally paired with a locally
// uploaded audio file. Text persists in this browser; audio stays in memory for the tab.
// A line with audio is fixed text (no placeholders) and is locked while paired, so the
// subtitle never disagrees with what is heard.
import { SAMPLE_LINES } from '../data/live/speech.ts'

export type SpeechCategory =
  | 'join' | 'follow' | 'gift' | 'giftBig' | 'likes'
  | 'hello' | 'wellbeing' | 'name' | 'compliment' | 'question' | 'chat'

export const SPEECH_CATEGORIES: { id: SpeechCategory; label: string; when: string }[] = [
  { id: 'join', label: 'Welcome', when: 'A viewer joins (with cooldown)' },
  { id: 'follow', label: 'Follow', when: 'A viewer follows' },
  { id: 'gift', label: 'Gift', when: 'Small gifts' },
  { id: 'giftBig', label: 'Big gift', when: 'Gifts worth 100+ coins' },
  { id: 'likes', label: 'Like milestone', when: 'Every 300 likes' },
  { id: 'hello', label: 'Hello', when: 'Comments that greet Airina' },
  { id: 'wellbeing', label: 'How are you', when: 'Comments asking how Airina is' },
  { id: 'name', label: 'Name', when: 'Comments asking her name' },
  { id: 'compliment', label: 'Compliment', when: 'Comments with praise' },
  { id: 'question', label: 'Question', when: 'Other questions' },
  { id: 'chat', label: 'Chat', when: 'Other comments, when Airina is free to talk' },
]

export interface SpeechAudioInfo {
  name: string
  duration: number
}
export interface SpeechLine {
  id: string
  category: SpeechCategory
  text: string
  audio?: SpeechAudioInfo
}
export interface SpeechVars {
  name?: string
  gift?: string
  count?: number
}

const PLACEHOLDER = /\{(name|gift|count)\}/
export const hasPlaceholders = (text: string): boolean => PLACEHOLDER.test(text)

export function fillTemplate(text: string, v: SpeechVars): string {
  return text
    .replaceAll('{name}', v.name ?? 'ทุกคน')
    .replaceAll('{gift}', v.gift ?? 'ของขวัญ')
    .replaceAll('{count}', String(v.count ?? 1))
    .replace(/\s+/g, ' ')
    .trim()
}

// v2: sample set with fixed (voiceable) lines per category.
export const SPEECH_KEY = 'rosequartz.live.speech.v2'

const samples = (): SpeechLine[] =>
  Object.entries(SAMPLE_LINES).flatMap(([category, list]) =>
    list.map((text, i) => ({ id: `${category}.${i + 1}`, category: category as SpeechCategory, text })),
  )

export class SpeechLibrary {
  private lines: SpeechLine[]
  private audio = new Map<string, Blob>()
  private cursor = new Map<SpeechCategory, number>()
  private listeners = new Set<() => void>()
  private seq = 0
  private persist: boolean
  version = 0

  constructor({ persist = true }: { persist?: boolean } = {}) {
    this.persist = persist
    this.lines = (persist && this.read()) || samples()
  }

  private read(): SpeechLine[] | null {
    try {
      const raw = JSON.parse(globalThis.localStorage?.getItem(SPEECH_KEY) ?? 'null') as { lines?: unknown } | null
      if (!raw || !Array.isArray(raw.lines)) return null
      const ok = new Set(SPEECH_CATEGORIES.map((c) => c.id))
      const lines = raw.lines.filter(
        (l): l is SpeechLine =>
          !!l && typeof l.id === 'string' && typeof l.text === 'string' && ok.has(l.category) && l.text.trim().length > 0,
      )
      return lines.length ? lines.map(({ id, category, text }) => ({ id, category, text: text.slice(0, 280) })) : null
    } catch {
      return null
    }
  }

  private changed(): void {
    this.version++
    if (this.persist) {
      try {
        const lines = this.lines.map(({ id, category, text }) => ({ id, category, text }))
        globalThis.localStorage?.setItem(SPEECH_KEY, JSON.stringify({ version: 1, lines }))
      } catch {
        /* memory only */
      }
    }
    for (const fn of this.listeners) fn()
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  list(category?: SpeechCategory): readonly SpeechLine[] {
    return category ? this.lines.filter((l) => l.category === category) : this.lines
  }
  get(id: string): SpeechLine | undefined {
    return this.lines.find((l) => l.id === id)
  }
  audioFor(id: string): Blob | undefined {
    return this.audio.get(id)
  }

  add(category: SpeechCategory, text: string): SpeechLine {
    const line = { id: `custom.${Date.now().toString(36)}.${this.seq++}`, category, text: text.trim().slice(0, 280) }
    this.lines = [...this.lines, line]
    this.changed()
    return line
  }

  update(id: string, text: string): void {
    const line = this.get(id)
    if (!line) return
    if (line.audio) throw Error('Remove the paired audio before editing this line.')
    const t = text.trim().slice(0, 280)
    if (!t) return
    this.lines = this.lines.map((l) => (l.id === id ? { ...l, text: t } : l))
    this.changed()
  }

  remove(id: string): void {
    this.audio.delete(id)
    this.lines = this.lines.filter((l) => l.id !== id)
    this.changed()
  }

  /** Pair audio with a fixed-text line. The audio's spoken words must match the text. */
  attachAudio(id: string, blob: Blob, info: SpeechAudioInfo): void {
    const line = this.get(id)
    if (!line) return
    if (hasPlaceholders(line.text)) throw Error('Audio can only be paired with fixed text (no {name}, {gift} or {count}).')
    this.audio.set(id, blob)
    this.lines = this.lines.map((l) => (l.id === id ? { ...l, audio: info } : l))
    this.changed()
  }

  detachAudio(id: string): void {
    this.audio.delete(id)
    this.lines = this.lines.map((l) => (l.id === id ? { id: l.id, category: l.category, text: l.text } : l))
    this.changed()
  }

  /** Next line of a category, in turn. Voiced lines (paired audio) are preferred when any exist. */
  next(category: SpeechCategory): SpeechLine | null {
    const all = this.list(category)
    const voiced = all.filter((l) => l.audio && this.audio.has(l.id))
    const list = voiced.length ? voiced : all
    if (!list.length) return null
    const i = (this.cursor.get(category) ?? 0) % list.length
    this.cursor.set(category, i + 1)
    return list[i]!
  }

  resetToSamples(): void {
    this.audio.clear()
    this.cursor.clear()
    this.lines = samples()
    this.changed()
  }
}

let shared: SpeechLibrary | null = null
/** The studio's speech library (one per tab, so paired audio survives page switches). */
export const speechLibrary = (): SpeechLibrary => (shared ??= new SpeechLibrary())
