// Pairs pre-rendered Airina voice files (from `npm run voice`) with library lines whose text
// matches exactly. Local files only; missing voice pack = subtitles only.
import type { SpeechLibrary } from './speech.ts'

interface Manifest {
  version: 1
  lines: { text: string; file: string; duration: number }[]
}

const BASE = 'voice/airina/'
let loading: Promise<number> | null = null
let audio = new Map<string, { blob: Blob; duration: number; file: string }>()

/** Fetch the voice pack once per tab, then pair every matching line. Resolves to the number paired. */
export function applyVoicePack(library: SpeechLibrary): Promise<number> {
  loading ??= (async () => {
    const res = await fetch(BASE + 'manifest.json', { cache: 'no-cache' }).catch(() => null)
    if (!res?.ok || !(res.headers.get('content-type') ?? '').includes('json')) return 0
    const m = (await res.json()) as Manifest
    const entries = await Promise.all(
      (m.lines ?? []).map(async (l) => {
        const r = await fetch(BASE + l.file).catch(() => null)
        return r?.ok ? ([l.text, { blob: await r.blob(), duration: l.duration, file: l.file }] as const) : null
      }),
    )
    audio = new Map(entries.filter((e) => e !== null))
    return audio.size
  })().catch(() => 0)
  return loading.then(() => pairVoice(library))
}

/** Pair lines that have no audio yet (also after "Restore samples" or adding a matching line). */
export function pairVoice(library: SpeechLibrary): number {
  let n = 0
  for (const line of library.list()) {
    const v = audio.get(line.text)
    if (!v || line.audio) continue
    library.attachAudio(line.id, v.blob, { name: 'Airina voice', duration: v.duration })
    n++
  }
  return n
}

export const voicePackSize = (): number => audio.size
