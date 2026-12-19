// TEMPLATE — not animated yet. Reserved for Astra.
// Fill in `tracks` with keyframes (see docs/animation.md), then change status to 'ready'.
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'head.shake',
  name: 'Shake Head',
  description: 'Gentle disagreeing head shake.',
  category: 'Head',
  duration: 1.4,
  source: 'keyframes',
  loop: false,
  speed: 1,
  tags: ['disagree', 'head'],
  status: 'template',
  bones: ['neck', 'head'],
  space: 'offset',
  interpolation: 'smooth',
  tracks: {
    // Example shape (degrees, offsets from the relaxed pose):
    // head: [
    //   { t: 0, rot: [0, 0, 0] },
    //   { t: 0.5, rot: [0, 14, 0] },
    //   { t: 1.4, rot: [0, 0, 0] },
    // ],
  },
}
export default clip
