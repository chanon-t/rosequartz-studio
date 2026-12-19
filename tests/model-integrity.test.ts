import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_OUTFIT, OUTFITS } from '../src/data/characters.ts'
import { mixes, presets } from '../src/data/expressions.ts'
import { raw } from '../src/engine/expressions.ts'
import { glbJson, haveModels, modelFile, sha256 } from './helpers.ts'

describe('approved outfits', () => {
  it('lists exactly the three approved models with stable ids', () => {
    expect(OUTFITS.map((o) => [o.id, o.label, o.file])).toEqual([
      ['sweet', 'Sweet Poison', 'RoseQuartz-SweetPoison-v1.1B-Smile.vrm'],
      ['maid', 'Maid', 'RoseQuartz-Maid-v1.1B-Smile.vrm'],
      ['base', 'Original', 'RoseQuartz-v1.1B-Smile.vrm'],
    ])
    expect(DEFAULT_OUTFIT).toBe('sweet')
  })
})

describe.runIf(haveModels(OUTFITS))('model integrity (run `npm run setup` first)', () => {
  for (const o of OUTFITS) {
    describe(o.label, () => {
      const json = glbJson(modelFile(o))
      const vrm = json.extensions.VRMC_vrm
      const names = json.meshes.flatMap((m) => m.extras?.targetNames ?? [])

      it('matches the approved SHA-256 byte for byte', () => {
        const bytes = readFileSync(modelFile(o))
        expect(bytes.length).toBe(o.bytes)
        expect(sha256(bytes)).toBe(o.sha256)
      })
      it('is a VRM 1.0 model with MToon', () => {
        expect(vrm.specVersion).toBe('1.0')
        expect(json.extensionsUsed).toEqual(expect.arrayContaining(['VRMC_vrm', 'VRMC_materials_mtoon', 'VRMC_springBone']))
      })
      it('has all 57 named face morph targets', () => {
        expect(new Set(names).size).toBe(57)
        for (const suffix of Object.values(raw)) expect(names).toContain('Fcl_' + suffix)
        for (const m of mixes) for (const k of Object.keys(m.weights)) expect(names).toContain(k)
      })
      it('has the 14 VRM expression bindings, each bound to its raw morph', () => {
        const preset = vrm.expressions.preset
        expect(Object.keys(preset).sort()).toEqual(Object.keys(raw).sort())
        for (const [name, suffix] of Object.entries(raw)) {
          const binds = preset[name]!.morphTargetBinds ?? []
          expect(binds).toHaveLength(1)
          const bind = binds[0]!
          const mesh = json.meshes[json.nodes[bind.node]!.mesh!]!
          expect(mesh.extras?.targetNames?.[bind.index]).toBe('Fcl_' + suffix)
        }
      })
      it('exposes every preset card', () => {
        for (const id of Object.keys(presets)) expect(raw[id as keyof typeof presets]).toBeTruthy()
      })
    })
  }
})
