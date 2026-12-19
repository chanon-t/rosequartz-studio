import { describe, expect, it } from 'vitest'
import { extra, label, category, mixes, presets } from '../src/data/expressions.ts'
import { evaluateFrame, interpolate, keyFor, lids, roseInfluence, scaled, split, blinkCurve } from '../src/engine/expressions.ts'

const close = (a: Record<string, number>, b: Record<string, number>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) expect(a[k] ?? 0, k).toBeCloseTo(b[k] ?? 0, 10)
}

describe('expression mapping', () => {
  it('maps presets to raw morphs on RoseQuartz and VRM expressions elsewhere', () => {
    expect(keyFor('relaxed', true)).toBe('Fcl_ALL_Fun')
    expect(keyFor('happy', true)).toBe('Fcl_ALL_Joy')
    expect(keyFor('blink', true)).toBe('Fcl_EYE_Close')
    expect(keyFor('aa', true)).toBe('Fcl_MTH_A')
    expect(keyFor('happy', false)).toBe('@happy')
    expect(keyFor('blinkLeft', false)).toBe('@blinkLeft')
  })
  it('keeps the catalogue: 6 cards, 9 studio mixes, 3 blink + 5 vowel controls', () => {
    expect(Object.values(presets)).toEqual(['Neutral', 'Happy', 'Angry', 'Sad', 'Relaxed', 'Surprised'])
    expect(mixes.map((m) => m.name)).toEqual(['Soft smile', 'Playful', 'Shy', 'Thinking', 'Laugh', 'Pout', 'Sleepy', 'Excited', 'Worried'])
    expect(Object.keys(extra)).toEqual(['blink', 'blinkLeft', 'blinkRight', 'aa', 'ih', 'ou', 'ee', 'oh'])
  })
  it('labels and groups morphs', () => {
    expect(label('Fcl_EYE_Close_L')).toBe('Close · Left')
    expect(label('Fcl_HA_Fung1_Low')).toBe('Fang 1 · Lower')
    expect(label('Fcl_MTH_SkinFung_R')).toBe('Skin fang · Right')
    expect(category('Fcl_BRW_Joy')).toBe('Brows')
    expect(category('Fcl_HA_Hide')).toBe('Teeth')
    expect(category('Other')).toBe('Other')
  })
  it('Relaxed is the whole-face Fun morph and passes through unchanged', () => {
    close(lids({ Fcl_ALL_Fun: 1 }, 1), { Fcl_ALL_Fun: 1 })
  })
})

describe('Happy smile opening', () => {
  it('100% is the approved open smile (whole-face Joy, untouched)', () => {
    close(lids({ Fcl_ALL_Joy: 1 }, 1), { Fcl_ALL_Joy: 1 })
  })
  it('0% closes the mouth while smiling eyes and brows remain', () => {
    close(lids({ Fcl_ALL_Joy: 1 }, 0), { Fcl_BRW_Joy: 1, Fcl_EYE_Joy: 1, Fcl_MTH_Fun: 1 })
  })
  it('50% crossfades only the mouth', () => {
    close(lids({ Fcl_ALL_Joy: 1 }, 0.5), { Fcl_BRW_Joy: 1, Fcl_EYE_Joy: 1, Fcl_MTH_Joy: 0.5, Fcl_MTH_Fun: 0.5 })
  })
  it('scales with intensity', () => {
    close(lids(scaled({ Fcl_ALL_Joy: 1 }, 0.6), 0.5), { Fcl_BRW_Joy: 0.6, Fcl_EYE_Joy: 0.6, Fcl_MTH_Joy: 0.3, Fcl_MTH_Fun: 0.3 })
  })
})

describe('eyelids', () => {
  it('manual blink over Happy closes both eyes and removes the smiling-eye shape', () => {
    const m = lids({ Fcl_ALL_Joy: 1, Fcl_EYE_Close: 1 }, 1)
    expect(m.Fcl_EYE_Close).toBe(1)
    expect(m.Fcl_EYE_Joy_L).toBe(0)
    expect(m.Fcl_EYE_Joy_R).toBe(0)
    expect(m.Fcl_EYE_Joy).toBeUndefined()
    expect(m.Fcl_ALL_Joy).toBeUndefined()
    expect(m.Fcl_MTH_Joy).toBe(1)
    expect(m.Fcl_BRW_Joy).toBe(1)
  })
  it('wink over Happy keeps the other eye smiling', () => {
    const m = lids({ Fcl_ALL_Joy: 1, Fcl_EYE_Close_L: 1 }, 1)
    expect(m.Fcl_EYE_Joy_L).toBe(0)
    expect(m.Fcl_EYE_Joy_R).toBe(1)
    expect(m.Fcl_EYE_Close_L).toBe(1)
  })
  it('auto-blink is suppressed by smiling or closed eyes and added otherwise', () => {
    expect(evaluateFrame({ Fcl_ALL_Joy: 1 }, 1, true, 1).blink).toBe(0)
    expect(evaluateFrame({ Fcl_ALL_Joy: 0.4 }, 1, true, 1).blink).toBeCloseTo(0.6)
    const f = evaluateFrame({ Fcl_ALL_Fun: 1 }, 0.7, true, 1)
    expect(f.blink).toBe(0.7)
    expect(roseInfluence(f.weights, 'Fcl_EYE_Close', f.blink)).toBe(0.7)
    expect(roseInfluence({ Fcl_EYE_Close: 0.8 }, 'Fcl_EYE_Close', 0.5)).toBe(1)
  })
  it('third-party models keep their weights (VRM expression path)', () => {
    expect(evaluateFrame({ '@happy': 1 }, 0.5, false, 0).weights).toEqual({ '@happy': 1 })
    expect(evaluateFrame({ '@blink': 1 }, 0.5, false, 0).blink).toBe(0)
  })
  it('blink curve closes fast and opens slower', () => {
    expect(blinkCurve(0)).toBe(0)
    expect(blinkCurve(0.35)).toBeCloseTo(1)
    expect(blinkCurve(0.45)).toBe(1)
    expect(blinkCurve(1)).toBe(0)
  })
})

describe('vowel mixing', () => {
  it('reserves mouth room for vowels on Happy', () => {
    const m = lids({ Fcl_ALL_Joy: 1, Fcl_MTH_A: 0.6 }, 1)
    expect(m.Fcl_ALL_Joy).toBeUndefined()
    expect(m.Fcl_MTH_A).toBe(0.6)
    expect(m.Fcl_MTH_Joy).toBeCloseTo(0.4)
    expect((m.Fcl_MTH_Joy ?? 0) + (m.Fcl_MTH_Fun ?? 0) + (m.Fcl_MTH_A ?? 0)).toBeCloseTo(1)
    expect(m.Fcl_EYE_Joy).toBe(1)
  })
  it('reserves mouth room for vowels on Relaxed', () => {
    const m = lids({ Fcl_ALL_Fun: 1, Fcl_MTH_O: 0.25 }, 1)
    expect(m.Fcl_MTH_Fun).toBeCloseTo(0.75)
    expect(m.Fcl_EYE_Fun).toBe(1)
  })
  it('does not touch the smile when there is room', () => {
    close(lids({ Fcl_ALL_Joy: 1, Fcl_MTH_A: 0.5 }, 0), { Fcl_BRW_Joy: 1, Fcl_EYE_Joy: 1, Fcl_MTH_Fun: 0.5, Fcl_MTH_A: 0.5 })
  })
})

describe('helpers', () => {
  it('split ignores base-pose morphs and clamps sums', () => {
    close(split({ Fcl_ALL_Neutral: 1, Fcl_ALL_Angry: 0.7, Fcl_BRW_Angry: 0.6 }), {
      Fcl_ALL_Neutral: 1,
      Fcl_BRW_Angry: 1,
      Fcl_EYE_Angry: 0.7,
      Fcl_MTH_Angry: 0.7,
    })
  })
  it('scaled drops zeros', () => {
    expect(scaled({ a: 0, b: 0.5, c: -1 }, 0.5)).toEqual({ b: 0.25 })
  })
  it('interpolate fills missing keys with zero', () => {
    close(interpolate({ a: 1 }, { b: 1 }, 0.25), { a: 0.75, b: 0.25 })
  })
})
