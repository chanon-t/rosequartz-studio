// Byte sources for bundled outfits: Vite/public URL during development and
// preview, or the packed `#offline-data` payload in the single-file export.
import type { ModelSource } from './types.ts'

/** Packed layout: each model is a list of [bin, offset, size] segments. */
export type PackIndex = Record<string, [string, number, number][]>

const files = new Map<string, Promise<unknown>>()
let embedded: Record<string, string> | null | undefined

/** Reads (once) and removes the `#offline-data` JSON element, if the page has one. */
export function offlineData(doc: Document | undefined = globalThis.document): Record<string, string> | null {
  if (embedded !== undefined) return embedded
  const el = doc?.getElementById('offline-data')
  embedded = el ? (JSON.parse(el.textContent || '{}') as Record<string, string>) : null
  el?.remove()
  return embedded
}
export const isOfflineBuild = (): boolean => offlineData() !== null

async function gunzip(res: Response): Promise<Uint8Array> {
  if (!res.body) throw Error('Empty asset')
  return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

function readPacked<T>(name: string): Promise<T> {
  if (!files.has(name)) {
    const data = offlineData()
    const p = (async () => {
      const url = data?.[name]
      if (!url) throw Error(name + ' · missing from offline data')
      const res = await fetch(url)
      if (!res.ok) throw Error(name + ' · HTTP ' + res.status)
      return name.endsWith('json') ? res.json() : gunzip(res)
    })().catch((e: unknown) => {
      files.delete(name)
      throw e
    })
    files.set(name, p)
  }
  return files.get(name) as Promise<T>
}

/** Reassemble a packed model byte-for-byte from shared and per-model bins. */
export function assemble(index: PackIndex, key: string, bins: Record<string, Uint8Array>): ArrayBuffer {
  const parts = index[key]
  if (!parts) throw Error('Unknown packed model ' + key)
  const out = new Uint8Array(parts.reduce((n, x) => n + x[2], 0))
  let w = 0
  for (const [bin, offset, size] of parts) {
    const src = bins[bin]
    if (!src) throw Error('Missing bin ' + bin)
    out.set(src.subarray(offset, offset + size), w)
    w += size
  }
  return out.buffer
}

async function packedBytes(key: string): Promise<ArrayBuffer> {
  const [index, shared, unique] = await Promise.all([
    readPacked<PackIndex>('index.json'),
    readPacked<Uint8Array>('shared.bin'),
    readPacked<Uint8Array>(key + '.bin'),
  ])
  return assemble(index, key, { shared, [key]: unique })
}

/** Resolve a site-relative path against the app's base URL (works under dev, preview and sub-folders). */
export function siteUrl(path: string): string {
  const base = import.meta.env?.BASE_URL ?? '/'
  return new URL(base + path, document.baseURI).href
}

export function bundledSource(key: string, label: string, path: string): ModelSource {
  return {
    rose: true,
    key,
    label,
    async read() {
      if (offlineData()) return packedBytes(key)
      const res = await fetch(siteUrl(path))
      if (!res.ok) throw Error(path.split('/').pop() + ' · HTTP ' + res.status + (res.status === 404 ? ' (run npm run setup)' : ''))
      // The dev server answers unknown paths with index.html; treat that as missing too.
      if ((res.headers.get('content-type') || '').includes('text/html'))
        throw Error(path.split('/').pop() + ' · not found (run npm run setup)')
      return res.arrayBuffer()
    },
  }
}

export function fileSource(file: File): ModelSource {
  return { rose: false, key: 'local', label: file.name, read: () => file.arrayBuffer() }
}
