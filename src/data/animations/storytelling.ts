import { MathUtils } from 'three'
import type { KeyframeAnimation } from '../../engine/animation/types.ts'
import { storyClipId, storyGesture, type StoryGesture } from '../../engine/behavior/storyGestures.ts'
import talking from './clips/talking.ts'

// Retain the tested seated/standing hand contacts and cuff overrides, even
// during a crossfade to Talking. Leave some breathing and head drift underneath.
export function storyBeat(id: StoryGesture, description: string, duration: number,
  tracks: Pick<KeyframeAnimation['tracks'], 'head' | 'chest' | 'neck' | 'spine'>): KeyframeAnimation {
  return {
    ...talking,
    id: storyClipId(id),
    name: storyGesture(id)!.label,
    category: 'Storytelling',
    description,
    tags: ['narration', 'podcast', 'seated', 'speech'],
    duration,
    loop: false,
    fade: .68,
    tracks: { ...talking.tracks, ...tracks },
    rotationWeight: (bone, time) => {
      // A seated spine already leans forward. Return its control to the
      // posture before the last key so it never straightens past rest.
      const envelope = MathUtils.smoothstep(time, 0, .8) *
        MathUtils.smoothstep(duration - time, 0, 1.1)
      if (bone === 'spine' || bone === 'neck') return envelope
      if (bone === 'head') return .35 + .49 * envelope
      if (bone === 'chest') return .25 + .47 * envelope
      return 1
    },
  }
}
