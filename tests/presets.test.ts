import { describe, expect, it } from 'vitest'
import {
  exportJson,
  loadPresets,
  mergeImported,
  nameTaken,
  parseImport,
  sanitize,
  storageKey,
  writePresets,
  type KeyValueStore,
} from '../src/data/presetStore.ts'

const memory = (init: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } => {
  const data = { ...init }
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) }
}

describe('sanitize', () => {
  it('normalises a current preset', () => {
    expect(sanitize({ name: '  Wink  ', weights: { Fcl_EYE_Close_L: 1.5, Fcl_MTH_A: 0 }, intensity: 0.8, gaze: [2, -0.5], track: true, opening: 0.4, smileVersion: 2 })).toEqual({
      name: 'Wink',
      weights: { Fcl_EYE_Close_L: 1 },
      intensity: 0.8,
      gaze: [1, -0.5],
      track: true,
      opening: 0.4,
      smileVersion: 2,
    })
  })
  it('converts legacy Happy saves to the new smile opening', () => {
    expect(sanitize({ name: 'Old', weights: { Fcl_ALL_Joy: 1 }, opening: 0.5 }).opening).toBeCloseTo(0.26 + 0.74 * 0.5)
    expect(sanitize({ name: 'Old', weights: { Fcl_ALL_Joy: 1 } }).opening).toBeCloseTo(0.26)
    expect(sanitize({ name: 'Old', weights: { Fcl_ALL_Joy: 1 }, opening: 1, catEye: false }).opening).toBeCloseTo(0.26)
    expect(sanitize({ name: 'Old', weights: { Fcl_ALL_Fun: 1 }, opening: 0.2 }).opening).toBe(1)
    expect(sanitize({ name: 'New', weights: {}, smileVersion: 2 }).opening).toBe(1)
  })
  it('rejects invalid input and prototype keys', () => {
    expect(() => sanitize(null)).toThrow()
    expect(() => sanitize({ name: ' ', weights: {} })).toThrow()
    expect(() => sanitize({ name: 'x', weights: [] })).toThrow()
    expect(() => sanitize({ name: 'x', weights: { a: '1' } })).toThrow()
    expect(() => sanitize({ name: 'x', weights: { a: Infinity } })).toThrow()
    expect(() => sanitize(JSON.parse('{"name":"x","weights":{"__proto__":1}}'))).toThrow()
    expect(() => sanitize({ name: 'x', weights: { constructor: 1 } })).toThrow()
  })
  it('truncates names to 60 characters and defaults missing fields', () => {
    const p = sanitize({ name: 'n'.repeat(80), weights: {} })
    expect(p.name).toHaveLength(60)
    expect(p).toMatchObject({ intensity: 1, gaze: [0, 0], track: false })
  })
})

describe('browser storage', () => {
  it('uses the reference keys', () => {
    expect(storageKey(true, 'Rose Quartz • Maid 1.1B · Smile')).toBe('rosequartz.lab.v1.rose')
    expect(storageKey(false, 'Other Model')).toBe('rosequartz.lab.v1.Other Model')
  })
  it('round-trips presets and never wipes unreadable data', () => {
    const store = memory({ 'rosequartz.lab.v1.rose': 'not json' })
    expect(loadPresets('rosequartz.lab.v1.rose', store)).toEqual([])
    expect(store.data['rosequartz.lab.v1.rose']).toBe('not json')
    const list = [sanitize({ name: 'A', weights: { Fcl_ALL_Fun: 1 }, smileVersion: 2 })]
    expect(writePresets('rosequartz.lab.v1.rose', list, store)).toBe(true)
    expect(loadPresets('rosequartz.lab.v1.rose', store)).toEqual(list)
  })
  it('reports unavailable storage', () => {
    const broken: KeyValueStore = { getItem: () => null, setItem: () => { throw new Error('quota') } }
    expect(writePresets('k', [], broken)).toBe(false)
    expect(writePresets('k', [], null)).toBe(false)
  })
})

describe('rosequartz.expression-lab JSON v1', () => {
  const a = sanitize({ name: 'Smile', weights: { Fcl_ALL_Joy: 0.9 }, intensity: 0.7, gaze: [0.2, 0], opening: 0.5, smileVersion: 2 })
  const b = sanitize({ name: 'Wink', weights: { Fcl_EYE_Close_R: 1 }, smileVersion: 2 })

  it('exports and re-imports losslessly', () => {
    const text = exportJson('RoseQuartz v1.1B Smile', [a, b])
    const obj = JSON.parse(text)
    expect(obj).toMatchObject({ format: 'rosequartz.expression-lab', version: 1, character: 'RoseQuartz v1.1B Smile' })
    expect(parseImport(text)).toEqual([a, b])
  })
  it('rejects other formats and versions', () => {
    expect(() => parseImport('{"format":"other","version":1,"presets":[]}')).toThrow()
    expect(() => parseImport('{"format":"rosequartz.expression-lab","version":2,"presets":[]}')).toThrow()
    expect(() => parseImport('{"format":"rosequartz.expression-lab","version":1}')).toThrow()
    expect(() => parseImport('nope')).toThrow()
  })
  it('merges imports: skips duplicates and renames clashes', () => {
    const clash = { ...b, weights: { Fcl_EYE_Close_L: 1 } }
    const { saved, added } = mergeImported([a, b], [a, clash, clash])
    expect(added).toBe(2)
    expect(saved.map((s) => s.name)).toEqual(['Smile', 'Wink', 'Wink (2)', 'Wink (3)'])
  })
  it('checks unique names case-insensitively', () => {
    expect(nameTaken([a, b], ' smile ')).toBe(true)
    expect(nameTaken([a, b], 'smile', a)).toBe(false)
    expect(nameTaken([a, b], 'Other')).toBe(false)
  })
})
