// Packs several GLB/VRM files into one shared bin plus one bin per model.
// BufferViews with identical bytes in two or more models are stored once in
// `shared`. Reassembly (engine/assets.ts `assemble`) is byte-for-byte exact.
// Same layout as the reference offline format (index.json + shared.bin + <id>.bin).
import type { PackIndex } from '../engine/assets.ts'

export interface PackInput {
  id: string
  bytes: Uint8Array
}
export interface Packed {
  index: PackIndex
  bins: Record<string, Uint8Array>
}

interface Range {
  start: number
  end: number
}

/** BufferView byte ranges (absolute file offsets), sorted and non-overlapping. */
export function glbViewRanges(bytes: Uint8Array): Range[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (dv.getUint32(0, true) !== 0x46546c67) throw Error('Not a GLB file')
  const jsonLen = dv.getUint32(12, true)
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw Error('GLB: first chunk is not JSON')
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))) as {
    bufferViews?: { buffer: number; byteOffset?: number; byteLength: number }[]
  }
  const binHeader = 20 + jsonLen
  if (binHeader + 8 > bytes.length) return []
  const binStart = binHeader + 8
  const binEnd = binStart + dv.getUint32(binHeader, true)
  const ranges = (json.bufferViews ?? [])
    .filter((v) => v.buffer === 0)
    .map((v) => ({ start: binStart + (v.byteOffset ?? 0), end: binStart + (v.byteOffset ?? 0) + v.byteLength }))
    .filter((r) => r.end <= binEnd && r.end > r.start)
    .sort((a, b) => a.start - b.start)
  const out: Range[] = []
  let cursor = 0
  for (const r of ranges) {
    if (r.start < cursor) continue // overlapping views stay in the unique stream
    out.push(r)
    cursor = r.end
  }
  return out
}

function fnv(b: Uint8Array): string {
  let h = 0x811c9dc5
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i]!, 0x01000193)
  return (h >>> 0).toString(16) + ':' + b.length
}
const same = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

class Growable {
  private chunks: Uint8Array[] = []
  length = 0
  push(b: Uint8Array): number {
    const at = this.length
    this.chunks.push(b)
    this.length += b.length
    return at
  }
  bytes(): Uint8Array {
    const out = new Uint8Array(this.length)
    let w = 0
    for (const c of this.chunks) {
      out.set(c, w)
      w += c.length
    }
    return out
  }
}

export function packGlbs(models: PackInput[]): Packed {
  // 1. Count in how many models each distinct view occurs.
  const groups = new Map<string, { bytes: Uint8Array; owners: Set<string> }[]>()
  const find = (b: Uint8Array) => groups.get(fnv(b))?.find((g) => same(g.bytes, b))
  const views = new Map<string, Range[]>()
  for (const m of models) {
    const ranges = glbViewRanges(m.bytes)
    views.set(m.id, ranges)
    for (const r of ranges) {
      const b = m.bytes.subarray(r.start, r.end)
      const g = find(b)
      if (g) g.owners.add(m.id)
      else {
        const key = fnv(b)
        const list = groups.get(key) ?? []
        list.push({ bytes: b, owners: new Set([m.id]) })
        groups.set(key, list)
      }
    }
  }
  // 2. Emit segments.
  const shared = new Growable()
  const sharedAt = new Map<object, number>()
  const index: PackIndex = {}
  const bins: Record<string, Uint8Array> = {}
  for (const m of models) {
    const unique = new Growable()
    const segs: [string, number, number][] = []
    const addUnique = (b: Uint8Array) => {
      if (!b.length) return
      const at = unique.push(b)
      const last = segs[segs.length - 1]
      if (last && last[0] === m.id && last[1] + last[2] === at) last[2] += b.length
      else segs.push([m.id, at, b.length])
    }
    let cursor = 0
    for (const r of views.get(m.id)!) {
      addUnique(m.bytes.subarray(cursor, r.start))
      const b = m.bytes.subarray(r.start, r.end)
      const g = find(b)!
      if (g.owners.size > 1) {
        let at = sharedAt.get(g)
        if (at === undefined) sharedAt.set(g, (at = shared.push(b)))
        segs.push(['shared', at, b.length])
      } else addUnique(b)
      cursor = r.end
    }
    addUnique(m.bytes.subarray(cursor))
    index[m.id] = segs
    bins[m.id] = unique.bytes()
  }
  bins.shared = shared.bytes()
  return { index, bins }
}
