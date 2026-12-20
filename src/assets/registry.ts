// Registry-backed asset bytes. Every read resolves a fresh download URL from the backend
// (signed GCS URL or local API path), fetches the bytes and verifies size and SHA-256 against
// the registry. Signed URLs are never persisted; an expired or rejected URL is re-resolved
// once. Verified bytes are kept in a small in-memory cache so switching outfits or pages
// does not download the same approved version twice.
import { api, apiFetch, ApiError } from '../api/client.ts'
import type { AssetDownload, AssetRef } from '../api/types.ts'

export const assetKey = (r: AssetRef): string => `${r.assetId}@${r.version}`

/** Most bytes held in memory (three outfits plus the room fit comfortably). */
const CACHE_LIMIT = 160 * 1024 * 1024
/** Re-resolve a signed URL this close to its expiry instead of using it. */
const EXPIRY_MARGIN_MS = 30_000

interface Entry {
  promise: Promise<ArrayBuffer>
  bytes: number
  used: number
}
const cache = new Map<string, Entry>()

function trim(): void {
  let total = 0
  for (const e of cache.values()) total += e.bytes
  const oldest = [...cache.entries()].sort((a, b) => a[1].used - b[1].used)
  for (const [key, e] of oldest) {
    if (total <= CACHE_LIMIT || cache.size <= 1) break
    cache.delete(key)
    total -= e.bytes
  }
}

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buf))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Where download links come from: the operator API, or a broadcast output's own session. */
export interface AssetSource {
  resolve(ref: AssetRef, signal?: AbortSignal): Promise<AssetDownload>
  fetch(url: string, init: RequestInit): Promise<Response>
}

const operatorSource: AssetSource = {
  resolve: (ref, signal) => api.assetDownload(ref, signal),
  // Signed GCS URLs are fetched without the operator token; local API paths carry it.
  fetch: (url, init) => apiFetch(url, init),
}
let source: AssetSource = operatorSource

/** The broadcast output loads only its session's assets, with its broadcast token. */
export function setAssetSource(next: AssetSource | null): void {
  source = next ?? operatorSource
}

const expired = (d: AssetDownload) => !!d.expiresAt && Date.parse(d.expiresAt) - Date.now() < EXPIRY_MARGIN_MS

async function download(ref: AssetRef, signal?: AbortSignal): Promise<ArrayBuffer> {
  const label = assetKey(ref)
  let d = await source.resolve(ref, signal)
  for (let attempt = 0; ; attempt++) {
    if (expired(d)) d = await source.resolve(ref, signal)
    let res: Response
    try {
      res = await source.fetch(d.url, { signal, cache: 'no-store' })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      throw new ApiError('network', 0, `${label}: the asset download failed (network or storage CORS)`)
    }
    // GCS answers 400/403 for expired or invalid signatures: resolve a new URL once.
    if ((res.status === 400 || res.status === 401 || res.status === 403) && attempt === 0) {
      d = await source.resolve(ref, signal)
      continue
    }
    if (!res.ok) throw new ApiError('http', res.status, `${label}: storage answered HTTP ${res.status}`)
    const buf = await res.arrayBuffer()
    if (buf.byteLength !== d.bytes) throw Error(`${label}: expected ${d.bytes} bytes, received ${buf.byteLength}`)
    const digest = await sha256Hex(buf)
    if (digest !== d.sha256) throw Error(`${label}: checksum mismatch; refusing to use this file`)
    return buf
  }
}

/** Verified bytes of a ready asset version (cached in memory). Callers must not mutate them. */
export function assetBytes(ref: AssetRef): Promise<ArrayBuffer> {
  const key = assetKey(ref)
  const hit = cache.get(key)
  if (hit) {
    hit.used = performance.now()
    return hit.promise
  }
  const entry: Entry = { promise: Promise.resolve(new ArrayBuffer(0)), bytes: 0, used: performance.now() }
  entry.promise = download(ref).then(
    (buf) => {
      entry.bytes = buf.byteLength
      trim()
      return buf
    },
    (e: unknown) => {
      if (cache.get(key) === entry) cache.delete(key)
      throw e
    },
  )
  cache.set(key, entry)
  return entry.promise
}

/** Verified JSON content of a ready asset version. */
export async function assetJson<T>(ref: AssetRef): Promise<T> {
  const buf = await assetBytes(ref)
  return JSON.parse(new TextDecoder().decode(buf)) as T
}

/** Whether an asset version's bytes are already in memory (for "instant" UI hints). */
export const assetCached = (ref: AssetRef): boolean => cache.has(assetKey(ref))
