import { describe, expect, it } from 'vitest'
import { labReducer, initialLab, viewerTarget, type LabAction, type LabState } from '../src/playground/labState.ts'

const run = (actions: LabAction[], s: LabState = initialLab) => actions.reduce((st, a) => labReducer(st, a).state, s)

describe('lab commands', () => {
  it('choose sets a smooth transition and resets per-preset fields', () => {
    const r = labReducer({ ...initialLab, intensity: 0.4, opening: 0.2, currentSaved: 'X' }, { type: 'choose', id: 'relaxed', weights: { Fcl_ALL_Fun: 1 } })
    expect(r.push).toBe('smooth')
    expect(r.state).toMatchObject({ selected: 'relaxed', weights: { Fcl_ALL_Fun: 1 }, intensity: 1, opening: 1, track: false, currentSaved: '' })
  })
  it('quick blink and vowel controls are exclusive within their group', () => {
    const s = run([
      { type: 'edit', key: 'Fcl_MTH_A', value: 0.5, quick: true, rose: true },
      { type: 'edit', key: 'Fcl_EYE_Close_L', value: 1, quick: true, rose: true },
      { type: 'edit', key: 'Fcl_MTH_O', value: 0.3, quick: true, rose: true },
      { type: 'edit', key: 'Fcl_EYE_Close', value: 1, quick: true, rose: true },
    ])
    expect(s.weights).toEqual({ Fcl_MTH_O: 0.3, Fcl_EYE_Close: 1 })
    expect(s.selected).toBe('')
  })
  it('raw morph edits are not exclusive', () => {
    const s = run([
      { type: 'edit', key: 'Fcl_MTH_A', value: 0.5, rose: true },
      { type: 'edit', key: 'Fcl_MTH_O', value: 0.3, rose: true },
      { type: 'edit', key: 'Fcl_MTH_A', value: 0, rose: true },
    ])
    expect(s.weights).toEqual({ Fcl_MTH_O: 0.3 })
  })
  it('gaze clamps and disables tracking', () => {
    const s = run([{ type: 'track', on: true }, { type: 'gaze', x: 2, y: -0.3 }])
    expect(s.track).toBe(false)
    expect(s.gaze).toEqual([1, -0.3])
  })
  it('split converts whole-face morphs with the current opening', () => {
    const s = run([{ type: 'choose', id: 'happy', weights: { Fcl_ALL_Joy: 1 } }, { type: 'opening', value: 0.5 }, { type: 'split' }])
    expect(s.weights).toEqual({ Fcl_BRW_Joy: 1, Fcl_EYE_Joy: 1, Fcl_MTH_Joy: 0.5, Fcl_MTH_Fun: 0.5 })
  })
  it('the viewer target is scaled by intensity', () => {
    const s = run([{ type: 'choose', id: 'relaxed', weights: { Fcl_ALL_Fun: 1 } }, { type: 'intensity', value: 0.5 }])
    expect(viewerTarget(s)).toEqual({ weights: { Fcl_ALL_Fun: 0.5 }, gaze: [0, 0] })
  })
  it('a new model family resets the lab but keeps the transition time', () => {
    const s = run([{ type: 'fade', value: 900 }, { type: 'choose', id: 'relaxed', weights: { Fcl_ALL_Fun: 1 } }, { type: 'resetModel' }])
    expect(s).toEqual({ ...initialLab, fade: 900 })
  })
  it('fade and currentSaved do not touch the viewer', () => {
    expect(labReducer(initialLab, { type: 'fade', value: 100 }).push).toBe('none')
    expect(labReducer(initialLab, { type: 'currentSaved', name: 'x' }).push).toBe('none')
  })
})
