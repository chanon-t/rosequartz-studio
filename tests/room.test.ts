import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { BroadcastOrb, CLOSE_SHOT, DESK_SHOT } from '../src/room/BroadcastOrb.ts'
import scene from '../src/room/lavender.json'
import lighting from '../src/room/orbLighting.json'

describe('Lavender Hour', () => {
  it('shows the floating camera only to an outside observer', () => {
    const camera = new PerspectiveCamera()
    const orb = new BroadcastOrb()
    camera.position.set(2.52, 1.714, 3.406)
    orb.update(camera, DESK_SHOT, true, 0)
    expect(orb.root.visible).toBe(true)
    const start = orb.root.position.clone()
    const axis = orb.root.getWorldDirection(new Vector3())
    expect(axis.z).toBeLessThan(-.99)
    orb.update(camera, DESK_SHOT, true, 1)
    expect(orb.root.position.y).toBeGreaterThan(start.y)
    expect(orb.root.position.distanceTo(start)).toBeLessThanOrEqual(.008)
    orb.update(camera, DESK_SHOT, false, 1)
    expect(orb.root.visible).toBe(false)
  })

  it('keeps the Desk and Close presets clear, including when orbiting into the housing', () => {
    const camera = new PerspectiveCamera()
    const orb = new BroadcastOrb()
    for (const shot of [DESK_SHOT, CLOSE_SHOT]) {
      camera.position.copy(shot.eye)
      orb.update(camera, shot, true, 0)
      expect(orb.root.visible).toBe(false)
      camera.position.copy(orb.root.position)
      orb.update(camera, shot, true, .03)
      expect(orb.root.visible).toBe(false)
      camera.position.x += 1
      orb.update(camera, shot, true, .03)
      expect(orb.root.visible).toBe(true)
    }
  })

  it('pins the lighting correction to the v1 mesh and restricts it to colour channels', () => {
    expect(createHash('sha256').update(scene.data).digest('hex')).toBe(lighting.source)
    let offset = 0
    const ranges = new Map<number, number>()
    for (const group of scene.groups) {
      ranges.set(offset + group.count * 10, group.count * 3)
      offset += group.count * 16 + group.length * 4
    }
    let length = 0
    for (const [start, size] of lighting.ranges as [number, number][]) {
      expect(ranges.get(start)).toBe(size)
      ranges.delete(start)
      length += size
    }
    expect(gunzipSync(Buffer.from(lighting.data, 'base64')).length).toBe(length)
  })
})
