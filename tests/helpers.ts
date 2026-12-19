import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { outfitPath, type Outfit } from '../src/data/characters.ts'

export const root = resolve(import.meta.dirname, '..')
export const modelFile = (o: Outfit) => join(root, 'public', outfitPath(o))
export const haveModels = (outfits: readonly Outfit[]) => outfits.every((o) => existsSync(modelFile(o)))
export const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

export interface GltfJson {
  extensionsUsed?: string[]
  meshes: { name?: string; extras?: { targetNames?: string[] }; primitives: { targets?: unknown[] }[] }[]
  nodes: { mesh?: number }[]
  extensions: {
    VRMC_vrm: {
      specVersion: string
      meta: { name: string }
      expressions: { preset: Record<string, { morphTargetBinds?: { node: number; index: number; weight: number }[] }> }
    }
  }
}
export function glbJson(file: string): GltfJson {
  const b = readFileSync(file)
  const len = b.readUInt32LE(12)
  return JSON.parse(b.toString('utf8', 20, 20 + len)) as GltfJson
}
