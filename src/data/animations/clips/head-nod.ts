// TEMPLATE — not animated yet. Reserved for Astra.
// Fill in `tracks` with keyframes (see docs/animation.md), then change status to 'ready'.
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'head.nod',
  name: 'Nod',
  description: 'Small agreeing nod.',
  category: 'Head',
  duration: 1.2,
  source: 'keyframes',
  loop: false,
  speed: 1,
  tags: ['agree', 'head'],
  status: 'template',
  bones: ['neck', 'head'],
  space: 'offset',
  interpolation: 'smooth',
  tracks: {
    // Example shape (degrees, offsets from the relaxed pose):
    // head: [
    //   { t: 0, rot: [0, 0, 0] },
    //   { t: 0.5, rot: [12, 0, 0] },
    //   { t: 1.2, rot: [0, 0, 0] },
    // ],
  },
}
export default clip
