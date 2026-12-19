import { arm, gesture, keys, lap, lift, type Arm } from '../acting.ts'

const cover: Arm = {
  upper: [-.23,-.75,.62], fore: [.43,.91,.08],
  fingers: [.58,.82,-.14], palm: [.18,-.22,-.97], shape: 'near',
}
export default gesture('reaction.laugh', 'Laugh', 'Reaction', 'A hand to the lips and two light shoulder bounces. Try Happy alongside it.', 2.84,
  ['amused', 'giggle', 'happy'], {
    ...arm('right', [[0,lap], [.34,lift], [.75,cover], [1.47,{ ...cover, fingers: [.63,.8,-.12] }], [1.98,cover], [2.4,lift], [2.84,lap]]),
    ...arm('left', [[0,lap], [.45,lap], [.85,{ ...lap, fore: [.34,-.01,.94] }], [1.51,{ ...lap, fore: [.34,-.04,.94] }], [2.51,lap], [2.84,lap]]),
    chest: keys([0,-1,0,0], [.45,-4,-2,1], [.85,3,-2,0], [1.05,1,-2,0], [1.28,4,-2,0], [1.54,1,-1,0], [1.75,2,-1,0], [2.63,-1,0,0]),
    head: keys([0,0,0,0], [.46,-5,1,4], [.93,4,1,2], [1.13,1,1,2], [1.34,4,1,2], [1.63,1,0,2], [1.82,2,0,2], [2.72,0,0,0]),
    leftShoulder: keys([0,0,0,0], [.68,0,1,5], [.94,0,1,1], [1.17,0,1,4], [1.42,0,1,1], [1.61,0,1,3], [2.21,0,0,0]),
  }, false, .27)
