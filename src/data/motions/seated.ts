import { arm, keys, lap } from '../animations/acting.ts'
import { keyframeClip, newSample } from '../../engine/animation/clips.ts'
import type { BoneName } from '../../engine/motion/types.ts'

export const SEAT_DROP = 0.316
// A persistent base pose leaves the player free for a one-shot or looping gesture.
// Bend the knees a little inward and offset one heel for a softer silhouette.
const seat = keyframeClip({
  id: 'posture.seated', name: 'Sitting Idle', category: 'Posture', description: 'Seated rest',
  duration: 1, loop: true, tags: [], status: 'ready', source: 'keyframes', speed: 1, space: 'absolute',
  tracks: {
    hips: keys([0, 0, 0, 0]),
    leftUpperLeg: keys([0, -86, 0, -3.3]),
    rightUpperLeg: keys([0, -86, 0, 3.3]),
    leftLowerLeg: keys([0, 91, 0, 2]),
    rightLowerLeg: keys([0, 86.5, 0, -2]),
    leftFoot: keys([0, -5, 5, 0]),
    rightFoot: keys([0, -.5, -4, 0]),
    spine: keys([0, 3, 0, 0]),
    chest: keys([0, -1, 0, 0]),
    neck: keys([0, -2, 0, 0]),
    ...arm('right', [[0, lap]]),
    ...arm('left', [[0, { ...lap, fore: [.374, -.115, .91], fingers: [.21, -.17, .94] }]]),
  },
})
const rest = newSample(seat.bones)
seat.sample(0, rest)
export const SITTING = {
  rotations: rest.rotations,
  drop: SEAT_DROP,
  // Feet and lap need stable contacts. Retain breathing and head motion.
  influence(bone: BoneName) {
    if (bone === 'hips' || /Leg|Foot/.test(bone)) return 0
    if (/^(left|right)/.test(bone)) return .22
    return 1
  },
}
