// TEMPLATE — not animated yet. Reserved for Astra.
// Fill in `tracks` with keyframes (see docs/animation.md), then change status to 'ready'.
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'pose.thinking',
  name: 'Thinking',
  description: 'Hand towards the chin with a slight head tilt.',
  category: 'Pose',
  duration: 3.5,
  source: 'keyframes',
  loop: false,
  speed: 1,
  tags: ['thinking', 'pose'],
  status: 'template',
  bones: ['rightUpperArm', 'rightLowerArm', 'rightHand', 'neck', 'head'],
  space: 'offset',
  interpolation: 'smooth',
  tracks: {
    // Example shape (degrees, offsets from the relaxed pose):
    // head: [
    //   { t: 0, rot: [0, 0, 0] },
    //   { t: 0.5, rot: [0, 0, 8] },
    //   { t: 3.5, rot: [0, 0, 0] },
    // ],
  },
}
export default clip
