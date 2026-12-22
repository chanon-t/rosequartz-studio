import { describe, expect, it } from 'vitest'
import { Object3D } from 'three'
import type { VRM } from '@pixiv/three-vrm'
import { BUILT_IN_ANIMATIONS } from '../src/data/animations/index.ts'
import { DelightedLayer, DELIGHTED_CLIP_ID } from '../src/engine/animation/emotes/DelightedLayer.ts'
import { MotionController } from '../src/engine/motion/MotionController.ts'
import type { BoneName } from '../src/engine/motion/types.ts'
import { needsStanding } from '../src/engine/animation/AnimationPlayer.ts'
import { SITTING, AT_DESK } from '../src/data/motions/seated.ts'
import { speakingWeights } from '../src/engine/audio/mouth.ts'
import { evaluateFrame } from '../src/engine/expressions.ts'

// Normalized human skeleton, independent of the private VRM assets.
function rig(seated: boolean, desk: boolean, outfit: string) {
  const nodes = new Map<BoneName, Object3D>()
  function bone(name: BoneName, x: number, y: number, z = 0) {
    const node = new Object3D()
    node.position.set(x, y, z)
    nodes.set(name, node)
    return node
  }
  bone('hips', 0, .93)
  bone('spine', 0, .10)
  bone('chest', 0, .13)
  bone('upperChest', 0, .08)
  bone('neck', 0, .06)
  bone('head', 0, .07)
  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? 1 : -1
    bone(`${side}Shoulder`, sign * .08, .035)
    bone(`${side}UpperArm`, sign * .07, 0).rotation.z = -sign * 1.105
    bone(`${side}LowerArm`, sign * .23, 0).rotation.y = -sign * .095
    bone(`${side}Hand`, sign * .22, 0)
    bone(`${side}UpperLeg`, sign * .085, -.04)
    bone(`${side}LowerLeg`, 0, -.39)
    bone(`${side}Foot`, 0, -.40)
    bone(`${side}Toes`, 0, -.04, .10)
  }
  const vrm = {
    meta: { metaVersion: '1' },
    humanoid: {
      humanBones: Object.fromEntries([...nodes].map(([name, node]) => [name, { node }])),
      getNormalizedBoneNode: (name: BoneName) => nodes.get(name),
      normalizedRestPose: { hips: { position: [0, .93, 0] } },
    },
  } as unknown as VRM
  const motion = new MotionController()
  motion.posture = seated ? (desk ? AT_DESK : SITTING) : null
  motion.attach(vrm, outfit)
  const layer = new DelightedLayer()
  return { motion, layer, nodes }
}

describe('Delighted additive emote', () => {
  const entry = BUILT_IN_ANIMATIONS.find(entry => entry.meta.id === DELIGHTED_CLIP_ID)!
  it('is a single 4.7 second Storytelling clip, playable in both postures', async () => {
    expect(entry.playable).toBe(true)
    expect(entry.meta.category).toBe('Storytelling')
    expect(entry.meta.loop).toBe(false)
    expect(entry.meta.duration).toBe(4.7)
    expect(needsStanding(await entry.load())).toBe(false)
  })
  for (const outfit of ['sweet', 'maid', 'base']) {
    for (const posture of ['standing', 'sitting', 'desk']) {
      it(`${outfit} ${posture}: moves both arms, preserves seated hips and settles to rest`, async () => {
        const { motion, layer, nodes } = rig(posture !== 'standing', posture === 'desk', outfit)
        const clip = await entry.load()
        motion.player.play(DELIGHTED_CLIP_ID, clip, { fade: .25 })
        let peak = 0
        let joy = 0
        const dt = 1 / 60
        for (let i = 0; i < 420; i++) {
          if (motion.running) motion.update(dt, 'locked')
          else motion.restorePose()
          const left = nodes.get('leftLowerArm')!
          const right = nodes.get('rightLowerArm')!
          const l = left.quaternion.clone(), r = right.quaternion.clone()
          const hips = nodes.get('hips')!.position.clone()
          layer.update(dt, motion.player.state(), motion.performanceContext, posture === 'desk', true)
          if (i > 10 && i < 140) peak = Math.max(peak, Math.min(left.quaternion.angleTo(l), right.quaternion.angleTo(r)))
          const face = layer.expression({})
          joy = Math.max(joy, face.Fcl_EYE_Joy || 0)
          // The lip-sync layer still owns vowels after the emote expression.
          const { weights } = evaluateFrame(speakingWeights(face, .45, true, {}), layer.lid, true, 0)
          expect(weights.Fcl_MTH_A).toBeCloseTo(.45)
          if (posture !== 'standing') expect(nodes.get('hips')!.position.distanceTo(hips)).toBeLessThan(1e-8)
          for (const node of nodes.values()) {
            expect([...node.quaternion.toArray(), ...node.position.toArray()].every(Number.isFinite)).toBe(true)
          }
        }
        expect(peak).toBeGreaterThan(.2)
        expect(joy).toBeGreaterThan(.9)
        expect(layer.active).toBe(false)
        expect(layer.expression({ Fcl_EYE_Fun: .3 })).toEqual({ Fcl_EYE_Fun: .3 })
      })
    }
  }
  it('scrubs, pauses and resets against a freshly composed pose', async () => {
    const { motion, layer, nodes } = rig(true, false, 'sweet')
    motion.player.play(DELIGHTED_CLIP_ID, await entry.load(), { paused: true, at: 1.4, fade: 0 })
    motion.update(0, 'locked')
    layer.update(0, motion.player.state(), motion.performanceContext, false, false)
    const first = nodes.get('rightLowerArm')!.quaternion.clone()
    expect(layer.expression({}).Fcl_EYE_Joy).toBeGreaterThan(.9)
    motion.update(0, 'locked')
    layer.update(0, motion.player.state(), motion.performanceContext, false, false)
    expect(nodes.get('rightLowerArm')!.quaternion.angleTo(first)).toBeLessThan(.015)
    motion.player.seek(0)
    motion.update(0, 'locked')
    layer.update(0, motion.player.state(), motion.performanceContext, false, false)
    expect(layer.expression({}).Fcl_EYE_Joy ?? 0).toBeCloseTo(0)
    layer.reset()
    expect(layer.active).toBe(false)
  })
})
