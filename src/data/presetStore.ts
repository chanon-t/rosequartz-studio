// Saved expression presets: sanitisation, legacy smile conversion, browser
// storage and `rosequartz.expression-lab` JSON v1 import/export.
import { clamp, type Gaze, type Weights } from '../engine/expressions.ts'

export interface SavedPreset {
  name: string
  weights: Weights
  intensity: number
  gaze: Gaze
  track: boolean
  opening: number
  smileVersion: 2
}

export const EXPORT_FORMAT = 'rosequartz.expression-lab'
export const EXPORT_VERSION = 1
export const MAX_IMPORT_BYTES = 2e6
const FORBIDDEN = ['__proto__', 'constructor', 'prototype']

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Validate and normalise one preset. Throws on malformed input. */
export function sanitize(input: unknown): SavedPreset {
  const entry = input as Record<string, unknown> | null
  if (
    !entry ||
    typeof entry.name !== 'string' ||
    !entry.name.trim() ||
    !entry.weights ||
    typeof entry.weights !== 'object' ||
    Array.isArray(entry.weights)
  )
    throw Error('Invalid preset')
  const w: Weights = {}
  for (const [key, value] of Object.entries(entry.weights as Record<string, unknown>)) {
    if (!num(value) || FORBIDDEN.includes(key)) throw Error('Invalid weight')
    if (value > 0) w[key] = clamp(value)
  }
  // Old saves used extra jaw opening on top of a small open smile.
  const previous = entry.catEye === false ? 0 : clamp(num(entry.opening) ? entry.opening : 0)
  const opening =
    entry.smileVersion === 2 ? clamp(num(entry.opening) ? entry.opening : 1) : w.Fcl_ALL_Joy ? 0.26 + 0.74 * previous : 1
  const gaze = entry.gaze as unknown[] | undefined
  return {
    name: entry.name.trim().slice(0, 60),
    weights: w,
    intensity: clamp(num(entry.intensity) ? entry.intensity : 1),
    gaze: [0, 1].map((i) => clamp(+(gaze?.[i] as number) || 0, -1, 1)) as Gaze,
    track: entry.track === true,
    opening,
    smileVersion: 2,
  }
}

/** Browser-local storage key (unchanged from the reference so existing saves keep working). */
export const storageKey = (rose: boolean, modelTitle: string): string => 'rosequartz.lab.v1.' + (rose ? 'rose' : modelTitle)

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Read saved presets. Invalid data yields an empty list but is never deleted. */
export function loadPresets(key: string, store: KeyValueStore | null = defaultStore()): SavedPreset[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(key) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.map(sanitize)
  } catch {
    return []
  }
}

export function writePresets(key: string, saved: SavedPreset[], store: KeyValueStore | null = defaultStore()): boolean {
  try {
    if (!store) return false
    store.setItem(key, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT
  version: typeof EXPORT_VERSION
  character: string
  presets: SavedPreset[]
}

export const exportJson = (character: string, presets: SavedPreset[]): string =>
  JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, character, presets } satisfies ExportFile, null, 2)

/** Parse an export file. Throws on anything that is not Expression Lab JSON v1. */
export function parseImport(text: string): SavedPreset[] {
  const obj = JSON.parse(text) as Record<string, unknown> | null
  if (!obj || obj.format !== EXPORT_FORMAT || obj.version !== EXPORT_VERSION || !Array.isArray(obj.presets)) throw Error('Invalid file')
  return obj.presets.map(sanitize)
}

/**
 * Merge imported presets: skip exact duplicates, rename name clashes to "Name (2)" …
 * Returns the new list and how many were added. Inputs are not mutated.
 */
export function mergeImported(saved: SavedPreset[], rows: SavedPreset[]): { saved: SavedPreset[]; added: number } {
  const out = [...saved]
  let added = 0
  for (const original of rows) {
    const item = { ...original }
    if (out.some((s) => JSON.stringify(s) === JSON.stringify(item))) continue
    const root = item.name
    let i = 1
    while (out.some((s) => s.name.toLowerCase() === item.name.toLowerCase())) item.name = root.slice(0, 52) + ' (' + ++i + ')'
    out.push(item)
    added++
  }
  return { saved: out, added }
}

/** Unique-name check used by the Save/Rename dialog (case-insensitive). */
export const nameTaken = (saved: SavedPreset[], name: string, except?: SavedPreset): boolean =>
  saved.some((s) => s.name.toLowerCase() === name.trim().toLowerCase() && s !== except)
