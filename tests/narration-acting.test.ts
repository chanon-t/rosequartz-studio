import { describe, expect, it } from 'vitest'
import { BehaviorController, type BehaviorIntent } from '../src/engine/behavior/BehaviorController.ts'
import { IDLE_STATE } from '../src/engine/animation/types.ts'
import { STORY_GESTURES, storyClipId } from '../src/engine/behavior/storyGestures.ts'

function setup() {
  let playing = false
  let starts = 0
  let stops = 0
  let animating = false
  let time = 0
  const gaze: [number, number, boolean][] = []
  const clips: string[] = []
  const expressions: string[] = []
  const behavior = new BehaviorController({
    expression: (emotion, intensity, [x, y], track) => {
      gaze.push([x, y, track])
      expressions.push(emotion + ':' + intensity)
    },
    playClip: (id) => { clips.push(id); animating = true; time = 0 },
    stopClip: () => { animating = false },
    animation: () => ({ ...IDLE_STATE, time, duration: 4, playing: animating }),
    voiceLoaded: () => true,
    playVoice: async () => { starts++; playing = true },
    stopVoice: () => { stops++; playing = false },
    voicePlaying: () => playing,
    error: (message) => { throw Error(message) },
  })
  return { behavior, clips, expressions, gaze, advance: (seconds: number) => {
    time += seconds
    behavior.update(seconds)
  }, get starts() { return starts }, get stops() { return stops }, finishClip: () => { animating = false }, endAudio: () => { playing = false } }
}

describe('prepared narration acting', () => {
  for (const intent of ['thinking', 'laugh', 'surprised', 'greeting', 'thankYou'] as const satisfies BehaviorIntent[]) {
    it('continues voice while performing ' + intent, async () => {
      const h = setup()
      h.behavior.run({ intent, emotion: 'happy', speak: true, narration: true })
      await Promise.resolve()
      expect(h.starts).toBe(1)
      expect(h.expressions[0]).toBe('happy:0.8')
      h.finishClip()
      h.behavior.update(3)
      expect(h.clips.at(-1)).toBe('talking.rest')
      expect(h.starts).toBe(1)
      expect(h.stops).toBe(0)
      h.endAudio()
      h.behavior.update(1)
      h.behavior.update(1)
      expect(h.starts).toBe(1)
      expect(h.clips).toHaveLength(2)
    })
  }
  it('does not start audio on an ordinary silent reaction', () => {
    const h = setup()
    h.behavior.run({ intent: 'laugh', emotion: 'happy', speak: true })
    expect(h.starts).toBe(0)
  })
})

describe('storytelling', () => {
  for (const { id, emotion } of STORY_GESTURES) {
    it(id + ' plays once over the same voice before returning to Talking', async () => {
      const h = setup()
      h.behavior.run({ intent: 'talking', emotion, narration: true, gesture: id, speak: true })
      await Promise.resolve()
      expect(h.clips).toEqual([storyClipId(id)])
      h.advance(2.5)
      h.finishClip()
      h.advance(2)
      h.advance(10)
      expect(h.clips).toEqual([storyClipId(id), 'talking.rest'])
      expect(h.starts).toBe(1)
      expect(h.stops).toBe(0)
      expect(h.gaze.at(-1)).toEqual([0, 0, true])
      h.behavior.release()
      expect(h.stops).toBe(1)
    })
  }

  it('lowers gaze, recenters before the head rises, then returns to tracking', () => {
    const h = setup()
    h.behavior.run({ intent: 'thinking', narration: true, gesture: 'reflective' })
    expect(h.gaze[0]![1]).toBeGreaterThan(0)
    expect(h.gaze[0]![2]).toBe(false)
    h.advance(2.4)
    expect(h.gaze.at(-1)).toEqual([0, 0, false])
    h.finishClip()
    h.advance(2)
    expect(h.gaze.at(-1)).toEqual([0, 0, true])
  })

  it('softens the chuckle only once and cancels a prior look-down while speech starts', async () => {
    const h = setup()
    h.behavior.run({ intent: 'talking', narration: true, gesture: 'reflective', speak: true })
    h.behavior.run({ intent: 'laugh', emotion: 'happy', narration: true, gesture: 'softChuckle', speak: true })
    await Promise.resolve()
    h.advance(2.5)
    h.advance(.3)
    expect(h.expressions).toEqual(['relaxed:0.35', 'happy:1', 'happy:0.36'])
    expect(h.gaze.slice(1)).toEqual([[0, 0, true], [0, 0, true]])
    expect(h.starts).toBe(1)
    expect(h.stops).toBe(0)
  })

  it('respects authored intensity and keeps ordinary live reactions unchanged', () => {
    const h = setup()
    h.behavior.run({ intent: 'talking', gesture: 'reflective' })
    expect(h.clips).toEqual(['talking.rest'])
    h.behavior.run({ intent: 'talking', gesture: 'softChuckle', narration: true, emotion: 'happy', intensity: .22 })
    h.advance(3)
    expect(h.expressions.at(-1)).toEqual('happy:0.22')
  })
})
