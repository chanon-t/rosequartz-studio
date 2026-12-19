// Animation library registry. New entries need no code changes elsewhere:
//   - keyframe/procedural clips: add a file to src/data/animations/clips/ (default export);
//   - permanent VRMA files: add <name>.vrma (and optional <name>.json metadata) to src/assets/animations/.
// Both folders are discovered at build time with import.meta.glob.
import { keyframeClip, proceduralClip, validateKeyframes } from '../../engine/animation/clips.ts'
import type { AnimationDefinition, AnimationMeta, ClipData } from '../../engine/animation/types.ts'
import { loadVrma } from '../../engine/animation/vrma.ts'

export type AnimationOrigin = 'built-in' | 'project' | 'imported'

export interface LibraryEntry {
  meta: AnimationMeta
  origin: AnimationOrigin
  /** Set when the definition is invalid; the entry is listed but cannot play. */
  error?: string
  /** Templates and invalid entries cannot play. */
  playable: boolean
  load(): Promise<ClipData>
}

const clipModules = import.meta.glob<AnimationDefinition>('./clips/*.ts', { eager: true, import: 'default' })
const vrmaUrls = import.meta.glob<string>('../../assets/animations/*.vrma', { eager: true, query: '?url', import: 'default' })
const vrmaMeta = import.meta.glob<Partial<AnimationMeta>>('../../assets/animations/*.json', { eager: true, import: 'default' })

const cache = new Map<string, Promise<ClipData>>()
/** Load once per session; failed loads can be retried. */
export function cached(id: string, make: () => Promise<ClipData>): Promise<ClipData> {
  let p = cache.get(id)
  if (!p) {
    p = make().catch((e: unknown) => {
      cache.delete(id)
      throw e
    })
    cache.set(id, p)
  }
  return p
}
export const forget = (id: string) => cache.delete(id)

function fromDefinition(file: string, def: AnimationDefinition): LibraryEntry {
  const meta: AnimationMeta = { fade: 0.25, ...def }
  let error: string | undefined
  if (!def?.id || !def.name) error = `${file}: missing id or name`
  else if (def.source === 'keyframes' && def.status !== 'template') {
    const problems = validateKeyframes(def)
    if (problems.length) error = problems.join('; ')
    else if (!Object.values(def.tracks).some((k) => k?.length)) error = 'no keyframes'
  }
  const playable = !error && def.status !== 'template' && def.source !== 'vrma'
  return {
    meta,
    origin: 'built-in',
    error,
    playable,
    load: () =>
      cached(meta.id, async () => {
        if (def.source === 'keyframes') return keyframeClip(def)
        if (def.source === 'procedural') return proceduralClip(def)
        throw Error('VRMA definitions belong in src/assets/animations/')
      }),
  }
}

function fromProjectVrma(path: string, url: string): LibraryEntry {
  const base = path.split('/').pop()!.replace(/\.vrma$/i, '')
  const side = vrmaMeta[path.replace(/\.vrma$/i, '.json')] ?? {}
  const meta: AnimationMeta = {
    id: side.id ?? 'project.' + base,
    name: side.name ?? base,
    description: side.description ?? 'Project VRMA file.',
    category: side.category ?? 'VRMA',
    duration: side.duration ?? 0,
    source: 'vrma',
    loop: side.loop ?? false,
    speed: side.speed ?? 1,
    tags: side.tags ?? ['vrma'],
    status: side.status ?? 'ready',
    fade: side.fade ?? 0.25,
  }
  return {
    meta,
    origin: 'project',
    playable: meta.status !== 'template',
    load: () =>
      cached(meta.id, async () => {
        const res = await fetch(url)
        if (!res.ok) throw Error(`${base}.vrma · HTTP ${res.status}`)
        const { clip } = await loadVrma(await res.arrayBuffer())
        meta.duration = clip.duration
        return clip
      }),
  }
}

function build(): LibraryEntry[] {
  const entries = [
    ...Object.entries(clipModules).map(([file, def]) => fromDefinition(file, def)),
    ...Object.entries(vrmaUrls).map(([path, url]) => fromProjectVrma(path, url)),
  ]
  const seen = new Set<string>()
  for (const e of entries) {
    if (seen.has(e.meta.id)) {
      e.error = `duplicate id "${e.meta.id}"`
      e.playable = false
    }
    seen.add(e.meta.id)
    if (e.error) console.warn(`[animations] ${e.meta.id || '?'}: ${e.error}`)
  }
  const order: Record<string, number> = { ready: 0, diagnostic: 1, template: 2 }
  const featured = ['talking.rest', 'gesture.wave', 'head.nod', 'talking.gesture']
  const rank = (id: string) => {
    const index = featured.indexOf(id)
    return index < 0 ? featured.length : index
  }
  return entries.sort((a, b) =>
    (order[a.meta.status] ?? 3) - (order[b.meta.status] ?? 3) ||
    rank(a.meta.id) - rank(b.meta.id) || a.meta.name.localeCompare(b.meta.name))
}

export const BUILT_IN_ANIMATIONS: readonly LibraryEntry[] = build()
