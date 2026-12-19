// Closed smile sculpt for the three bundled v1.1B Smile faces.
// Work on relative POSITION deltas before the first draw, never on the rest pose.
import type { Mesh } from 'three'
import { clamp, smoothstep, split, type Weights } from './expressions.ts'

const ramp = (lo: number, hi: number, v: number) => smoothstep(clamp((v - lo) / (hi - lo)))

/** Close the lids by the softer Greeting/Thank You intensities. Keep mouth and brows proportional. */
export function happyLids(input: Weights, opening: number): Weights {
  const joy = (input.Fcl_ALL_Joy || 0) + (input.Fcl_EYE_Joy || 0)
  if (joy <= 0.4 || joy >= 1) return input
  const w = input.Fcl_ALL_Joy ? split(input, opening) : { ...input }
  // Reserve room for other eyelid shapes during an expression crossfade.
  // Manual blinks are applied separately by lids(), after this adjustment.
  const other = (w.Fcl_EYE_Fun || 0) + (w.Fcl_EYE_Angry || 0) + (w.Fcl_EYE_Sorrow || 0) +
    (w.Fcl_EYE_Surprised || 0) + (w.Fcl_EYE_Spread || 0) + Math.max(w.Fcl_EYE_Joy_L || 0, w.Fcl_EYE_Joy_R || 0)
  const room = Math.max(0, 1 - joy - other)
  if (!room) return input
  w.Fcl_EYE_Joy = joy + room * ramp(0.4, 0.7, joy)
  return w
}

export function sculptHappy(face: Mesh): void {
  const names = face.morphTargetDictionary
  const geometry = face.geometry
  const pos = geometry.attributes.position
  const uv = geometry.attributes.uv
  const targets = geometry.morphAttributes.position
  if (!uv || !names || !targets || !pos || pos.count !== 4709 || !geometry.morphTargetsRelative) return
  const target = (name: string) => {
    const index = names['Fcl_' + name]
    return index === undefined ? undefined : targets[index]
  }
  const eyes = target('EYE_Joy'), left = target('EYE_Joy_L'), right = target('EYE_Joy_R')
  const full = target('ALL_Joy'), mouth = target('MTH_Joy')
  if (!eyes || !left || !right || !full || !mouth) return

  // The index ranges below are specific to the shared, hash-checked Smile topology.
  // The face, sclera and liner are separate surfaces. Bend them together, using
  // the closed shape (millimetres) so the arch follows both sides symmetrically.
  for (let i = 1633; i < pos.count; i++) {
    const liner = i >= 3909 && i < 4169
    if (i >= 3649 && i < 3759) continue // brows
    const sign = Math.sign(pos.getX(i))
    const side = sign > 0 ? left : right
    const x = Math.abs(pos.getX(i) + eyes.getX(i)) * 1000
    const y = (pos.getY(i) + eyes.getY(i)) * 1000
    const z = (pos.getZ(i) + eyes.getZ(i)) * 1000
    if (x < 6 || x > 78 || z < 32 || y < 1342 || y > 1395) continue
    const mask = liner ? 1 : ramp(6, 20, x) * (1 - ramp(57, 78, x)) *
      ramp(32, 50, z) * (1 - ramp(6, 21, Math.abs(y - 1368)))
    const arch = 1.28 * Math.exp(-(((x - 36) / 12) ** 2)) - 2.7 * ramp(42, 58, x) + 0.6 * ramp(57, 64, x)
    // Upper UV rows hold the fine crease. Move it independently of the lash tips.
    const fold = liner ? (1 - ramp(0.17, 0.28, uv.getY(i))) * (1 - ramp(47, 60, x)) : 0
    const inner = liner ? 1 - ramp(24, 46, x) : 0
    const dx = sign * ((-2.1 * inner) * (1 - fold) + (2 + 2.9 * inner) * fold)
    const foldShift = 1.9 - 0.155 * (x - 24) - 0.002 * (x - 30) ** 2
    const dy = (arch * mask + 1.45 * inner) * (1 - fold) + foldShift * fold
    const dz = 2.65 * inner + (liner ? 0.55 : 0)
    for (const t of [full, eyes, side]) {
      t.setXYZ(i, t.getX(i) + dx / 1000, t.getY(i) + dy / 1000, t.getZ(i) + dz / 1000)
    }
  }

  // Reveal a narrow arc of upper teeth, lower the tongue and soften the upper
  // lip. Apply to the open smile only so closed smiles and speech stay intact.
  for (let i = 0; i < 3359; i++) {
    const x = Math.abs(pos.getX(i) + mouth.getX(i)) * 1000
    const y = (pos.getY(i) + mouth.getY(i)) * 1000
    let dy: number
    if (i < 250) dy = -1.95 // upper teeth
    else if (i < 500) dy = -2.6 // lower teeth
    else if (i >= 791 && i <= 1052) { // tongue
      dy = -(6.1 + 3 * ramp(0, 20, x)) * ramp(1312, 1330, y)
    } else if (i >= 1633 && x < 21 && y > 1321 && y < 1339 && pos.getZ(i) > 0.059) {
      dy = 1.38 * (1 - ramp(0, 16, x)) * ramp(1322, 1327, y) * (1 - ramp(1328, 1339, y))
    } else continue
    for (const t of [full, mouth]) t.setY(i, t.getY(i) + dy / 1000)
  }
}
