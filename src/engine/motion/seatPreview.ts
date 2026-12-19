// Temporary preview objects for the bundled RoseQuartz outfits. No edits to VRM bytes,
// bind pose, textures or spring configuration. Restore exact geometry before disposal.
import * as T from 'three'
import type { VRM } from '@pixiv/three-vrm'

const smooth = T.MathUtils.smoothstep
const mix = T.MathUtils.lerp

// Lift the front panel over the thighs. Keep the original pleats in the radial
// direction, taper over the knees and let fabric at the sides hang under gravity.
function drape(x: number, y: number, z: number, maid: boolean, jacket: boolean) {
  const depth = .963 - y
  const front = smooth(z / Math.max(.0001, Math.hypot(x, z)), -.19, .58)
  const fold = smooth(depth, 0, .092) * front
  const knee = Math.max(0, depth - (maid ? .272 : .239))
  const radius = Math.hypot(x * .77, z)
  const surface = maid ? .125 + depth * .21 : .106 + depth * .115
  const folds = T.MathUtils.clamp(radius - surface, -.014, .029)
  const top = .949 - depth * .232 + folds * .45 - knee * 1.10 + (maid ? .008 : 0) + (jacket ? .012 : 0)
  const hang = y + smooth(depth, .16, .4) * .025
  const reach = Math.min(.31, depth) * (maid ? .83 : .98) - knee * .85
  return [x * (1 + .06 * smooth(depth, .03, .28)), mix(hang, top, fold), z + reach * fold] as const
}

function fitLap(vrm: VRM): () => void {
  const restore: (() => void)[] = []
  const hips = vrm.humanoid.getRawBoneNode('hips')
  vrm.scene.traverse((obj) => {
    const mesh = obj as T.SkinnedMesh
    if (!mesh.isSkinnedMesh || !mesh.geometry.index || !hips) return
    const name = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name ?? ''
    const maid = name.startsWith('Maid')
    const jacket = name.includes('_Tops_')
    if (!maid && !jacket && !name.includes('Plaid') && !name.includes('_Bottoms_')) return
    const hipIndex = mesh.skeleton.bones.findIndex((bone) => bone === hips)
    if (hipIndex < 0) return
    const original = mesh.geometry
    const geo = original.clone()
    const { position, skinIndex, skinWeight } = geo.attributes
    const moved: number[] = []
    for (const i of new Set(geo.index!.array)) {
      const x = position!.getX(i), y = position!.getY(i), z = position!.getZ(i)
      if (y >= .963 || Math.abs(x) > .28) continue
      const [px, py, pz] = drape(x, y, z, maid, jacket)
      position!.setXYZ(i, px, py, pz)
      // The lap stays fixed in pelvis space in this pose. Keep the rest
      // of the garment (notably sleeves and upper body) fully articulated.
      skinIndex!.setXYZW(i, hipIndex, 0, 0, 0)
      skinWeight!.setXYZW(i, 1, 0, 0, 0)
      moved.push(i)
    }
    if (!moved.length) {
      geo.dispose()
      return
    }
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    const prior = geo.attributes.normal!
    geo.deleteAttribute('normal')
    geo.computeVertexNormals()
    const normals = geo.getAttribute('normal')
    for (const i of moved) prior.setXYZ(i, normals.getX(i), normals.getY(i), normals.getZ(i))
    geo.setAttribute('normal', prior)
    mesh.geometry = geo
    restore.push(() => { mesh.geometry = original; geo.dispose() })
  })
  return () => restore.forEach((fn) => fn())
}

// Small armless upholstered stool. Rounded profile and a narrow brass welt.
// The open back leaves room for the ponytail.
export function seatPreview(vrm: VRM, scene: T.Scene): () => void {
  const undo = fitLap(vrm)
  const seat = new T.Group()
  seat.name = 'Seat reference'
  seat.position.z = .029
  seat.scale.set(.83, 1, .8)
  const materials = [0x594665, 0xab87b9, 0xdfb784].map(color => new T.MeshStandardMaterial({ color, roughness: .83 }))
  function part(geometry: T.BufferGeometry, m: number) {
    const mesh = new T.Mesh(geometry, materials[m]!)
    seat.add(mesh)
    return mesh
  }
  const cushion = part(new T.LatheGeometry([
    [0,.383],[.195,.383],[.211,.387],[.218,.401],[.218,.42],[.209,.434],[.19,.441],[.16,.445],[0,.45],
  ].map(([x,y]) => new T.Vector2(x,y)), 64), 1)
  cushion.scale.z = .85
  part(new T.CylinderGeometry(.205,.196,.028,64),0).position.y = .377
  part(new T.CylinderGeometry(.205,.205,.005,64),2).position.y = .384
  seat.children.slice(1).forEach((item) => { item.scale.z = .85 })
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const leg = part(new T.CylinderGeometry(.021,.012,.38,12),0)
    leg.position.set(.142*x,.193,.104*z)
    leg.rotation.set(-.09*z,0,.127*x)
    const foot = part(new T.CylinderGeometry(.013,.012,.032,12),2)
    foot.position.set(.164*x,.016,.12*z)
    foot.rotation.copy(leg.rotation)
  }
  scene.add(seat)
  return () => {
    undo()
    seat.removeFromParent()
    for (const obj of seat.children) (obj as T.Mesh).geometry.dispose()
    materials.forEach(m => m.dispose())
  }
}
