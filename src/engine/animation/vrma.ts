// VRMA (VRM Animation 1.0) loading. Tracks are kept in normalised humanoid space,
// so a clip retargets to any VRM humanoid (all RoseQuartz outfits share one rig).
// Expression and lookAt tracks are ignored: the face and eyes stay owned by the
// Expression Lab and gaze controls.
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMAnimationLoaderPlugin, type VRMAnimation } from '@pixiv/three-vrm-animation'
import type { BoneName } from '../motion/types.ts'
import type { ClipData } from './types.ts'

/** KeyframeTrack.createInterpolant exists at runtime (set by setInterpolation) but is untyped. */
const interpolant = (track: T.KeyframeTrack): T.Interpolant =>
  (track as unknown as { createInterpolant(): T.Interpolant }).createInterpolant()

export interface VrmaInfo {
  duration: number
  bones: number
  hasHips: boolean
  /** Tracks present in the file but not played (face/eyes stay independent). */
  ignored: string[]
}

export async function loadVrma(bytes: ArrayBuffer): Promise<{ clip: ClipData; info: VrmaInfo }> {
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (/^blob:|^data:/i.test(url)) return url
    throw Error('VRMA must be self-contained (.vrma / .glb).')
  })
  if (bytes.byteLength < 12 || new TextDecoder().decode(new Uint8Array(bytes, 0, 4)) !== 'glTF')
    throw Error('Not a VRMA file. Expected a binary glTF (.vrma) exported as VRM Animation.')
  const loader = new GLTFLoader(manager)
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser))
  let gltf
  try {
    gltf = await loader.parseAsync(bytes, '')
  } catch (e) {
    throw Error('Not a valid VRMA file: ' + (e instanceof Error ? e.message : String(e)))
  }
  const anim = (gltf.userData.vrmAnimations as VRMAnimation[] | undefined)?.[0]
  if (!anim) throw Error('This file has no VRMC_vrm_animation data. Export it as VRM Animation (.vrma).')
  const rotation = anim.humanoidTracks.rotation
  const translation = anim.humanoidTracks.translation.get('hips')
  if (!rotation.size && !translation) throw Error('The animation has no humanoid bone tracks.')
  if (!(anim.duration > 0)) throw Error('The animation has zero duration.')

  const rot = [...rotation.entries()].map(([bone, track]) => [bone, interpolant(track)] as const)
  const hips = translation ? interpolant(translation) : null
  const bones: BoneName[] = rot.map(([b]) => b)
  if (hips && !bones.includes('hips')) bones.push('hips')
  const ignored: string[] = []
  const expr = anim.expressionTracks.preset.size + anim.expressionTracks.custom.size
  if (expr) ignored.push(`${expr} expression track${expr > 1 ? 's' : ''}`)
  if (anim.lookAtTrack) ignored.push('lookAt track')

  const clip: ClipData = {
    duration: anim.duration,
    space: 'absolute',
    bones,
    hasHips: !!hips,
    restHipsY: anim.restHipsPosition.y || undefined,
    sample(t, out) {
      for (const [bone, interp] of rot) {
        const v = interp.evaluate(t)
        out.rotations.get(bone)!.set(v[0]!, v[1]!, v[2]!, v[3]!).normalize()
      }
      if (hips) {
        const v = hips.evaluate(t)
        ;(out.hips ??= new T.Vector3()).set(v[0]!, v[1]!, v[2]!)
      }
    },
  }
  return { clip, info: { duration: anim.duration, bones: rot.length, hasHips: !!hips, ignored } }
}
