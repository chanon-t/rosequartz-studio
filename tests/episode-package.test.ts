import { describe, expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { mapEpisodePackage, readPackageEntries, PACKAGE_LIMITS } from '../src/episodes/episodePackage.ts'

const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2])
const segment = { id: 'scene-1', topic: 'Discovery', text: 'พบจดหมายแล้ว', emotion: 'surprised', intent: 'surprised', imageFile: 'letter.png' }
const manifest = (segments: unknown[] = [segment]) => strToU8(JSON.stringify({ title: 'Story', segments }))
const pack = (files = { 'episode.json': manifest(), 'images/letter.png': png }) => zipSync(files)

describe('episode ZIP', () => {
  it('maps local names to one content-addressed image and keeps narration acting', async () => {
    const entries = readPackageEntries(zipSync({ 'episode.json': manifest([segment, { ...segment, id: 'scene-2', imageFile: 'same.png' }]), 'images/': new Uint8Array(), 'images/letter.png': png, 'images/same.png': png }))
    const mapped = await mapEpisodePackage(entries)
    expect(mapped.illustrations).toHaveLength(1)
    const ref = mapped.illustrations[0]?.ref
    expect(ref?.assetId).toMatch(/^podcast-[a-f0-9]{64}$/)
    expect(mapped.input).toMatchObject({ segments: [
      { id: 'scene-1', emotion: 'surprised', intent: 'surprised', imageRef: ref },
      { id: 'scene-2', imageRef: ref },
    ] })
    expect(JSON.stringify(mapped.input)).not.toContain('imageFile')
  })
  it('accepts a story with no illustrations', async () => {
    const mapped = await mapEpisodePackage(readPackageEntries(zipSync({ 'episode.json': manifest([{ id: 's', topic: 'a', text: 'b' }]) })))
    expect(mapped.illustrations).toEqual([])
  })
  it('rejects traversal, non-allowlisted files, missing manifest and oversized entries', () => {
    for (const name of ['../outside.png', 'images/../escape.png', 'images/a.svg', 'images/sub/a.png', 'images/Bad.png', 'readme.txt']) {
      expect(() => readPackageEntries(zipSync({ 'episode.json': manifest(), [name]: png }))).toThrow()
    }
    expect(() => readPackageEntries(zipSync({ 'images/letter.png': png }))).toThrow(/episode.json/)
    expect(() => readPackageEntries(zipSync({ 'episode.json': new Uint8Array(PACKAGE_LIMITS.manifest + 1) }))).toThrow(/size/)
  })
  it('rejects missing, unused, invalid and ambiguous illustrations before upload', async () => {
    for (const [segments, files] of [
      [[{ ...segment, imageFile: 'missing.png' }], { 'images/letter.png': png }],
      [[segment], { 'images/letter.png': png, 'images/extra.png': png }],
      [[segment], { 'images/letter.png': strToU8('not an image') }],
      [[{ ...segment, imageRef: { assetId: 'existing', version: 'v1' } }], { 'images/letter.png': png }],
    ] as const) {
      const entries = readPackageEntries(zipSync({ 'episode.json': manifest([...segments]), ...files }))
      await expect(mapEpisodePackage(entries)).rejects.toThrow()
    }
  })
  it('rejects a truncated archive', () => {
    const bytes = pack()
    expect(() => readPackageEntries(bytes.subarray(0, bytes.length - 22))).toThrow()
  })
})
