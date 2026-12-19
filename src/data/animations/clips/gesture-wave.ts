// TEMPLATE — not animated yet. Reserved for Astra.
// Fill in `tracks` with keyframes (see docs/animation.md), then change status to 'ready'.
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'gesture.wave',
  name: 'Wave',
  description: 'Friendly hand wave with the right hand.',
  category: 'Gesture',
  duration: 2.4,
  source: 'keyframes',
  loop: false,
  speed: 1,
  tags: ['greeting', 'hand'],
  status: 'template',
  bones: ['rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand'],
  space: 'offset',
  interpolation: 'smooth',
  tracks: {
    // Example shape (degrees, offsets from the relaxed pose):
    // rightUpperArm: [
    //   { t: 0, rot: [0, 0, 0] },
    //   { t: 0.5, rot: [0, 0, -70] },
    //   { t: 2.4, rot: [0, 0, 0] },
    // ],
  },
}
export default clip
