import { MathUtils, Quaternion, Vector3 } from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { AT_DESK } from '../data/motions/seated.ts'

const wrist = new Vector3()
const tip = new Vector3()
const elbow = new Vector3()
const axis = new Vector3()
const q = new Quaternion()
const rot = new Quaternion()

// Heights are in metres. The upper wrist has to clear the back of the left
// hand. The targets refer to the distal joint, slightly above the fingertip.
const supports = [
  { side: 'right', wristHeight: .765, jointHeight: .731 },
  { side: 'left', wristHeight: .731, jointHeight: .712 },
] as const
const arms = supports.map(({ side, wristHeight, jointHeight }) => ({
  side, wristHeight, jointHeight,
  rotations: Array.from(AT_DESK.rotations).filter(([b]) =>
    b.startsWith(side) && !/Leg|Foot|Toes/.test(b)),
}))

// Stock clips have a lap rest. Fade each arm independently into the desk rest
// below the gesture range. Normalized motion rebuilds the pose on every tick.
export function supportHands(vrm: VRM) {
  const hum = vrm.humanoid
  for (const { side, wristHeight, jointHeight, rotations } of arms) {
    const hand = hum.getNormalizedBoneNode(`${side}Hand`)
    const finger = hum.getNormalizedBoneNode(`${side}MiddleDistal`)
    const fore = hum.getNormalizedBoneNode(`${side}LowerArm`)
    if (!hand || !finger || !fore?.parent) continue
    hand.getWorldPosition(wrist)
    const rest = 1 - MathUtils.smoothstep(wrist.y, wristHeight, .82)
    if (!rest) continue
    for (const [bone, pose] of rotations) hum.getNormalizedBoneNode(bone)?.quaternion.slerp(pose, rest)

    // Compensate for chest motion so the fingers stay at their support height.
    finger.getWorldPosition(tip)
    fore.getWorldPosition(elbow)
    const angle = MathUtils.clamp((tip.y - jointHeight) / Math.max(.18, tip.z - elbow.z), -.20, .16) * rest
    fore.parent.getWorldQuaternion(q).invert()
    axis.set(1, 0, 0).applyQuaternion(q)
    fore.quaternion.premultiply(rot.setFromAxisAngle(axis, angle))
  }
}
