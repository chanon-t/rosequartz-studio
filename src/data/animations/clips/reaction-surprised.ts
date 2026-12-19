import { arm, gesture, keys, lap, lift, type Arm } from '../acting.ts'

const startle: Arm = {
  upper: [-.49,-.81,.29], fore: [.31,.82,.5],
  fingers: [.17,.96,.22], palm: [.8,-.25,.58], shape: 'fan',
}
const settle: Arm = { ...startle, fore: [.43,.7,.58], fingers: [.52,.81,.32], palm: [.98,-.39,-.29], shape: 'cup' }
export default gesture('reaction.surprised', 'Surprised', 'Reaction', 'A short recoil, fingers opening, then a curious lean.', 2.36,
  ['surprise', 'wow', 'gift'], {
    ...arm('right', [[0,lap], [.36,startle], [.78,settle], [1.29,{ ...settle, shape: 'soft' }], [1.8,lift], [2.36,lap]]),
    ...arm('left', [[0,lap], [.43,{ ...startle, fingers: [.34,.93,.19] }], [.92,settle], [1.61,lift], [2.22,lap]]),
    chest: keys([0,-1,0,0], [.31,-6,0,-1], [.99,2,0,-1], [2.23,-1,0,0]),
    head: keys([0,0,0,0], [.23,-5,1,-1], [.6,2,0,-4], [1.12,3,-1,-6], [2.29,0,0,0]),
  }, false, .19)
