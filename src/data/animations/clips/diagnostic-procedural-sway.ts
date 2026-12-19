// DIAGNOSTIC — verifies procedural (code-driven) clips. Not a production animation.
import type { ProceduralAnimation } from '../../../engine/animation/types.ts'

const clip: ProceduralAnimation = {
  id: 'diagnostic.procedural-sway',
  name: 'Diagnostic · Procedural sway',
  description: 'Engine test: a sine-driven upper-body turn written in code. Loops. Not a production animation.',
  category: 'Diagnostic',
  duration: 4,
  source: 'procedural',
  loop: true,
  speed: 1,
  tags: ['diagnostic', 'procedural'],
  status: 'diagnostic',
  bones: ['spine', 'chest', 'neck'],
  evaluate(t, pose) {
    const s = Math.sin((t / 4) * Math.PI * 2)
    pose.rotate('spine', 0, 6 * s, 0)
    pose.rotate('chest', 0, 4 * s, 0)
    pose.rotate('neck', 0, -6 * s, 0) // keep the face roughly towards the camera
  },
}
export default clip
