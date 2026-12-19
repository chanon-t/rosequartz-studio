// DIAGNOSTIC — verifies keyframe playback, easing, bone ownership and looping.
// Not a production gesture. Offsets are relative to the relaxed reference pose.
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'diagnostic.bone-check',
  name: 'Diagnostic · Bone check',
  description: 'Engine test: turns the head, raises the right arm and bends the elbow, then returns. Not a production animation.',
  category: 'Diagnostic',
  duration: 3,
  source: 'keyframes',
  loop: false,
  speed: 1,
  tags: ['diagnostic', 'keyframes'],
  status: 'diagnostic',
  space: 'offset',
  interpolation: 'smooth',
  tracks: {
    head: [
      { t: 0, rot: [0, 0, 0] },
      { t: 0.8, rot: [0, 15, 0] },
      { t: 1.6, rot: [0, -15, 0] },
      { t: 2.4, rot: [0, 0, 0] },
    ],
    // Right side: raising the arm sideways is -Z (mirror of the left side).
    rightUpperArm: [
      { t: 0, rot: [0, 0, 0] },
      { t: 1, rot: [0, 0, -40] },
      { t: 2, rot: [0, 0, -40] },
      { t: 3, rot: [0, 0, 0] },
    ],
    rightLowerArm: [
      { t: 0, rot: [0, 0, 0] },
      { t: 1.2, rot: [0, 30, 0] },
      { t: 1.8, rot: [0, 30, 0] },
      { t: 3, rot: [0, 0, 0] },
    ],
  },
}
export default clip
