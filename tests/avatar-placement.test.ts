import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { applyAvatarPlacement } from '../src/engine/camera.ts'
import layouts from '../src/shows/layouts.json'

describe('virtual avatar framing on full-frame canvas', () => {
  for (const [layout, sizes] of Object.entries(layouts)) {
    for (const [aspect, { avatar }] of Object.entries(sizes)) {
      it(`${layout} ${aspect} preserves framing and expands beyond the virtual gate`, () => {
        const [w, h] = aspect === '9:16' ? [1080, 1920] : [1920, 1080]
        const gate = new PerspectiveCamera(22, w * avatar.width / (h * avatar.height), .01, 70)
        const camera = new PerspectiveCamera(22, w / h, .01, 70)
        applyAvatarPlacement(camera, w, h, avatar)
        // Compare an arbitrary projected point in the virtual gate with its
        // expected absolute screen position, also beyond the gate's edge.
        for (const xy of [[0, 0], [.4, -.7], [1.12, .2], [-.2, 1.1]]) {
          const [x, y] = xy as [number, number]
          const point = new Vector3(x, y, .9).unproject(gate)
          const projected = point.project(camera)
          expect((projected.x + 1) / 2).toBeCloseTo(avatar.left + avatar.width * (x + 1) / 2, 8)
          expect((1 - projected.y) / 2).toBeCloseTo(avatar.top + avatar.height * (1 - y) / 2, 8)

        }
        const above = new Vector3(0, 1.03, .9).unproject(gate).project(camera)
        expect(Math.abs(above.y)).toBeLessThan(1)
        applyAvatarPlacement(camera, w, h, null)
        expect(camera.view?.enabled).toBe(false)
        expect(camera.aspect).toBeCloseTo(w/h)
        const classic = new PerspectiveCamera(22, w/h, .01, 70)
        expect(camera.projectionMatrix.toArray()).toEqual(classic.projectionMatrix.toArray())
      })
    }
  }
})
