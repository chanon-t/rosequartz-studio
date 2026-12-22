import { describe, expect, it } from 'vitest'
import { BUILT_IN_ANIMATIONS } from '../src/data/animations/index.ts'
import { needsStanding } from '../src/engine/animation/AnimationPlayer.ts'
import { newSample } from '../src/engine/animation/clips.ts'
import { BEHAVIOR_CLIP_IDS } from '../src/engine/behavior/BehaviorController.ts'
import { STORY_GESTURES, storyClipId } from '../src/engine/behavior/storyGestures.ts'

describe('storytelling clips', () => {
  for (const gesture of STORY_GESTURES) {
    if (gesture.id === 'delighted') continue // tested with its additive performance layer
    it(gesture.id + ' is seated-safe and keeps hands at rest across outfits', async () => {
      const id = storyClipId(gesture.id)
      const entry = BUILT_IN_ANIMATIONS.find(item => item.meta.id === id)!
      expect(BEHAVIOR_CLIP_IDS).toContain(id)
      expect(entry.playable).toBe(true)
      expect(entry.meta.loop).toBe(false)
      const clip = await entry.load()
      const rest = await BUILT_IN_ANIMATIONS.find(item => item.meta.id === 'talking.rest')!.load()
      expect(needsStanding(clip)).toBe(false)
      for (const key of ['sweet', 'maid', 'base']) {
        for (const seated of [true, false]) {
          expect(clip.poseOverride?.(key, seated)).toEqual(rest.poseOverride?.(key, seated))
        }
      }
      const sample = newSample(clip.bones)
      const initial = newSample(rest.bones)
      rest.sample(0, initial)
      const head = sample.rotations.get('head')!
      const previous = head.clone()
      let peak = 0, step = 0, handDrift = 0
      for (let i = 0; i <= 240; i++) {
        clip.sample(clip.duration * i / 240, sample)
        peak = Math.max(peak, head.angleTo(initial.rotations.get('head')!))
        step = Math.max(step, head.angleTo(previous))
        previous.copy(head)
        for (const [bone, q] of initial.rotations) {
          if (/^(left|right)/.test(bone)) handDrift = Math.max(handDrift, sample.rotations.get(bone)!.angleTo(q))
        }
      }
      expect(peak).toBeGreaterThan(.04)
      expect(peak).toBeLessThan(.21)
      expect(step).toBeLessThan(.02)
      expect(handDrift).toBeLessThan(1e-6)
      expect(head.angleTo(initial.rotations.get('head')!)).toBeLessThan(1e-6)
    })
  }
})
