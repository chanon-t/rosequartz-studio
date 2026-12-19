import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OUTFITS } from '../src/data/characters.ts'
import { assemble } from '../src/engine/assets.ts'
import { glbViewRanges, packGlbs } from '../src/offline/pack.ts'
import { resolvePath } from '../src/offline/portable.ts'
import { haveModels, modelFile, sha256 } from './helpers.ts'

function fakeGlb(views: number[][]): Uint8Array {
  const bin = views.flat()
  const pad = (n: number) => (4 - (n % 4)) % 4
  let offset = 0
  const bufferViews = views.map((v) => {
    const bv = { buffer: 0, byteOffset: offset, byteLength: v.length }
    offset += v.length
    return bv
  })
  let json = JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], bufferViews })
  json += ' '.repeat(pad(json.length))
  const binLen = bin.length + pad(bin.length)
  const out = new Uint8Array(12 + 8 + json.length + 8 + binLen)
  const dv = new DataView(out.buffer)
  dv.setUint32(0, 0x46546c67, true)
  dv.setUint32(4, 2, true)
  dv.setUint32(8, out.length, true)
  dv.setUint32(12, json.length, true)
  dv.setUint32(16, 0x4e4f534a, true)
  out.set(new TextEncoder().encode(json), 20)
  dv.setUint32(20 + json.length, binLen, true)
  dv.setUint32(24 + json.length, 0x004e4942, true)
  out.set(bin, 28 + json.length)
  return out
}

describe('offline packing', () => {
  it('shares identical buffer views and reassembles exactly', () => {
    const a = fakeGlb([[1, 2, 3, 4], [9, 9, 9], [5, 6]])
    const b = fakeGlb([[1, 2, 3, 4], [7, 7], [5, 6]])
    const packed = packGlbs([{ id: 'a', bytes: a }, { id: 'b', bytes: b }])
    expect(Array.from(packed.bins.shared!)).toEqual([1, 2, 3, 4, 5, 6])
    expect(new Uint8Array(assemble(packed.index, 'a', packed.bins))).toEqual(a)
    expect(new Uint8Array(assemble(packed.index, 'b', packed.bins))).toEqual(b)
  })
  it('finds buffer view ranges', () => {
    expect(glbViewRanges(fakeGlb([[1], [2, 3]])).map((r) => r.end - r.start)).toEqual([1, 2])
  })
  it('resolves bundle-relative paths', () => {
    expect(resolvePath('index.html', './assets/index.css')).toBe('assets/index.css')
    expect(resolvePath('assets/index.css', './DMSans.ttf')).toBe('assets/DMSans.ttf')
    expect(resolvePath('assets/x/index.css', '../font.ttf')).toBe('assets/font.ttf')
  })
  it.runIf(haveModels(OUTFITS))('packs the three outfits byte for byte with a shared bin', () => {
    const models = OUTFITS.map((o) => ({ id: o.id, bytes: new Uint8Array(readFileSync(modelFile(o))) }))
    const packed = packGlbs(models)
    expect(packed.bins.shared!.length).toBeGreaterThan(10_000_000)
    for (const o of OUTFITS) expect(sha256(new Uint8Array(assemble(packed.index, o.id, packed.bins)))).toBe(o.sha256)
  }, 60_000)
})
