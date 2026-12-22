import { describe, expect, it } from 'vitest'
import { BehaviorController, type BehaviorIntent } from '../src/engine/behavior/BehaviorController.ts'
import type { AnimationState } from '../src/engine/animation/types.ts'

function setup() {
  let playing = false
  let starts = 0
  let stops = 0
  let animating = false
  const clips: string[] = []
  const expressions: string[] = []
  const behavior = new BehaviorController({
    expression: (emotion, intensity) => expressions.push(emotion + ':' + intensity),
    playClip: (id) => { clips.push(id); animating = true },
    stopClip: () => { animating = false },
    animation: () => ({ playing: animating } as AnimationState),
    voiceLoaded: () => true,
    playVoice: async () => { starts++; playing = true },
    stopVoice: () => { stops++; playing = false },
    voicePlaying: () => playing,
    error: (message) => { throw Error(message) },
  })
  return { behavior, clips, expressions, get starts() { return starts }, get stops() { return stops }, finishClip: () => { animating = false }, endAudio: () => { playing = false } }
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
