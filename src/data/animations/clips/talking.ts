import { MathUtils } from 'three'
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'
import { keyframeClip, newSample } from '../../../engine/animation/clips.ts'
import { arm, gesture, keys, type Arm } from '../acting.ts'

// Hold both hands in one chest-relative frame. The right hand cups the left
// wrist. Individual arm sway or a repeated reach would break the contact.
const right: Arm = {
  upper: [-.28, -.94, .285], fore: [.547, -.41, .731],
  fingers: [.882, -.452, .1], palm: [0, -.25, -.96], shape: 'rest',
}
const left: Arm = {
  upper: [-.29, -.94, .165], fore: [.476, -.485, .734],
  fingers: [.74, -.642, .21], palm: [0, -.25, -.954], shape: 'soft',
}

// Compute local rotations once. Only the named joints override the main tracks.
function bakePose(tracks: KeyframeAnimation['tracks']) {
  const pose = keyframeClip(gesture('pose.hands', 'Hands', 'Pose', '', 1, [], tracks))
  const sample = newSample(pose.bones)
  pose.sample(0, sample)
  return sample.rotations
}

// Standing: Sweet Poison needs room for the thumb. The much wider Original
// cuffs meet first, so bring the whole right hand forward and cup the sleeve.
const knitCuff = bakePose({ rightThumbMetacarpal: keys([0, 0, -14, -14]) })
const wideCuff = bakePose({
  ...arm('right', [[0, {
    ...right, upper: [-.28, -.94, .567], fingers: [.882, -.452, .09], shape: 'soft',
  }]]),
  rightThumbMetacarpal: keys([0, 0, -14, -8]),
})

// Seated: raise both forearms together over the Maid apron.
function lapPose(lift: number) {
  return bakePose({
    ...arm('right', [[0, {
      upper: [-.29, -.95, .205], fore: [.502, -.02 + lift, .85],
      fingers: [.8, -.105, .596], palm: [0, -1, -.16], shape: 'rest',
    }]]),
    ...arm('left', [[0, {
      upper: [-.28, -.95, .16], fore: [.501, -.15 + lift, .86],
      fingers: [.72, -.11, .694], palm: [0, -1, -.2], shape: 'rest',
    }]]),
  })
}
const lap = lapPose(0)
const apron = lapPose(.074)

const clip = gesture('talking.rest', 'Talking', 'Talking',
  'Hands resting together in front or on the lap. Pair with Living Idle and any expression.', 12,
  ['chat', 'speech', 'rest', 'hands', 'seated'], {
    ...arm('right', [[0, right]]),
    ...arm('left', [[0, left]]),
    rightThumbMetacarpal: keys([0, 0, -14, 6]),
    leftThumbMetacarpal: keys([0, -2, 26, -8]),
    rightShoulder: keys([0, 0, 0, 0]),
    leftShoulder: keys([0, 0, 0, 0]),
    // Let breathing and gaze continue. A little motion remains with idle off.
    chest: keys([0, 0, 0, 0], [2.6, -1.2, .8, .2], [5.1, .5, .4, 0],
      [7.3, -.8, -.8, -.45], [10.4, .55, -.6, -.1], [12, 0, 0, 0]),
    head: keys([0, 0, 0, 0], [1.9, -.9, -1.6, -2.4], [3.1, 1.6, -1.1, -1.5],
      [4.5, .1, 0, -.4], [7.9, -1.35, 2.3, 2.6], [9.4, 1.4, .9, 2.1], [12, 0, 0, 0]),
  }, true, .94)

// The supporting hand arrives first and leaves last. Apply this only during
// play/stop fades, never as part of the repeating 12-second timeline.
clip.fadeWeight = (bone, progress) => {
  const start = bone.startsWith('right') ? .09 : 0
  const end = bone.startsWith('left') ? .91 : 1
  return MathUtils.smoothstep(progress, start, end)
}

clip.poseOverride = (outfit, seated) => {
  if (seated) return outfit === 'maid' ? apron : lap
  if (outfit === 'base') return wideCuff
  if (outfit === 'sweet') return knitCuff
  return undefined
}
clip.rotationSpline = true
clip.rotationWeight = bone => bone === 'head' ? .35 : bone === 'chest' ? .25 : 1
export default clip
