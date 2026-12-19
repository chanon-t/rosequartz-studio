// TEMPLATE — not animated yet. Reserved for Astra.
// Fill in `tracks` with keyframes (see docs/animation.md), then change status to 'ready'.
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'talking.gesture',
  name: 'Talking Gesture',
  description: 'Relaxed conversational hand motion while speaking.',
  category: 'Talking',
  duration: 3,
  source: 'keyframes',
  loop: true,
  speed: 1,
  tags: ['speech', 'hands'],
  status: 'template',
  bones: ['leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand'],
  space: 'offset',
  interpolation: 'smooth',
  tracks: {
    // Example shape (degrees, offsets from the relaxed pose):
    // rightLowerArm: [
    //   { t: 0, rot: [0, 0, 0] },
    //   { t: 0.5, rot: [0, 35, 0] },
    //   { t: 3, rot: [0, 0, 0] },
    // ],
  },
}
export default clip
