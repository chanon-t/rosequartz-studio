import { MathUtils, Quaternion, Vector3 } from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { AT_DESK } from '../data/motions/seated.ts'

const wrist = new Vector3()
const tip = new Vector3()
const elbow = new Vector3()
const axis = new Vector3()
const q = new Quaternion()
const rot = new Quaternion()
const sides = ['right', 'left'] as const
const arms = sides.map(side => Array.from(AT_DESK.rotations).filter(([b]) =>
  b.startsWith(side) && !/Leg|Foot|Toes/.test(b)))

// The stock clips are authored with a lap rest. Fade each arm independently
// into the desk rest below the gesture range. Runs after normalized motion,
// before VRM.update. The motion controller rebuilds the pose on every tick.
export function supportHands(vrm:VRM) {
  const hum=vrm.humanoid
  for(const [i,side] of sides.entries()){
    const hand=hum.getNormalizedBoneNode(`${side}Hand`)
    const finger=hum.getNormalizedBoneNode(`${side}MiddleDistal`)
    const fore=hum.getNormalizedBoneNode(`${side}LowerArm`)
    if(!hand||!finger||!fore?.parent)continue
    hand.getWorldPosition(wrist)
    const rest=1-MathUtils.smoothstep(wrist.y,.731,.82)
    if(!rest)continue
    for(const [bone,pose] of arms[i]!)hum.getNormalizedBoneNode(bone)?.quaternion.slerp(pose,rest)
    // Allow the chest to breathe without pressing the fingertips into the wood.
    finger.getWorldPosition(tip)
    fore.getWorldPosition(elbow)
    const angle=MathUtils.clamp((tip.y-.712)/Math.max(.18,tip.z-elbow.z),-.20,.16)*rest
    fore.parent.getWorldQuaternion(q).invert()
    axis.set(1,0,0).applyQuaternion(q)
    fore.quaternion.premultiply(rot.setFromAxisAngle(axis,angle))
  }
}
