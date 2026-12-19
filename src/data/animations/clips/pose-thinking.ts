import { arm, gesture, keys, lap, lift, type Arm } from '../acting.ts'

const chin: Arm = {
  upper: [-.25, -.84, .48], fore: [.5, .86, .12],
  fingers: [.26, .91, -.28], palm: [.88, -.13, -.49], shape: 'point',
}
export default gesture('pose.thinking', 'Thinking', 'Pose', 'Index finger near the chin, a searching tilt and a small return nod.', 3.88,
  ['ponder', 'hmm', 'consider'], {
    ...arm('right', [[0, lap], [.48, lift], [1.06, chin], [2.36, { ...chin, fingers: [.19,.94,-.24] }],
      [2.88, { ...chin, fore: [.48,.82,.27] }], [3.35, lift], [3.88, lap]]),
    head: keys([0,0,0,0], [.54,3,-2,1], [1.34,-5,6,6], [2.54,-4,7,5], [2.98,3,2,2], [3.72,0,0,0]),
    chest: keys([0,-1,0,0], [.96,0,2,0], [2.43,-1,2,0], [3.82,-1,0,0]),
  })
