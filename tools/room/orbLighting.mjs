// Re-light the existing v1 vertex layout without replacing the immutable registry file.
// Match the baked vertices back to the high-resolution meshes, before simplification.
import fs from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

export function writeOrbLighting(groups, rgb) {
  const input = JSON.parse(fs.readFileSync('../../src/room/lavender.json', 'utf8'))
  const original = gunzipSync(Buffer.from(input.data, 'base64'))
  const deltas = []
  const ranges = []
  let cursor = 0
  for (const group of input.groups) {
    const { prop, count, start } = group
    const from = cursor
    cursor += 16 * count + 4 * group.length
    if (!['Writing desk', 'Floor', 'Shell chair', 'Stardust'].includes(prop)) continue

    const batch = groups.find(b => b.prop === prop && b.start === start)
    if (!batch) throw Error('Source layout changed for ' + prop)
    const { position, normal } = batch.g.attributes
    const vertices = new Map()
    for (let i = 0; i < batch.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 8000))
      key.push(...[normal.getX(i), normal.getY(i), normal.getZ(i)].map(x => Math.round(x * 127)))
      vertices.set(key.join(), start + i)
    }

    const delta = Buffer.alloc(3 * count)
    for (let i = 0; i < count; i++) {
      const key = [0, 1, 2].map(j => original.readInt16LE(from + i * 6 + j * 2))
      for (let j = 0; j < 3; j++) key.push(original.readInt8(from + 13 * count + i * 3 + j))
      const source = vertices.get(key.join())
      if (source === undefined) throw Error('Unmatched vertex in ' + prop)
      for (let j = 0; j < 3; j++) {
        const local = 3 * i + j
        const change = rgb[3 * source + j] - original[from + 10 * count + local]
        // Ignore sub-visible sampling differences on distant floorboards.
        if (Math.abs(change) > 1) delta[local] = change
      }
    }
    // Colour bytes follow the packed position and UV data.
    ranges.push([from + 10 * count, delta.length])
    deltas.push(delta)
  }
  if (cursor !== original.length) throw Error('Unexpected v1 mesh length')
  const data = gzipSync(Buffer.concat(deltas), { level: 9 }).toString('base64')
  const source = createHash('sha256').update(input.data).digest('hex')
  fs.writeFileSync('../../src/room/orbLighting.json', JSON.stringify({ source, ranges, data }) + '\n')
  console.log('Orb lighting:', data.length, 'base64 characters')
}
