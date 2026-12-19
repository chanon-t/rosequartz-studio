import { arm, gesture, keys, lap, lift, type Arm } from '../acting.ts'

const heart: Arm = {
  upper: [-.39,-.8,.46], fore: [.47,.84,.21],
  fingers: [.8,.57,-.12], palm: [.11,-.12,-.99], shape: 'near',
}
export default gesture('gesture.thanks', 'Thank You', 'Gesture', 'Hand over the heart, then a small, unhurried bow.', 3.24,
  ['gratitude', 'gift', 'bow'], {
    ...arm('right', [[0,lap], [.43,lift], [.91,heart], [2.18,heart], [2.73,lift], [3.24,lap]]),
    ...arm('left', [[0,lap], [.74,lap], [1.31,{ ...lap, fore: [.34,.09,.94] }], [1.68,{ ...lap, fore: [.34,.09,.94] }], [2.46,lap], [3.24,lap]]),
    chest: keys([0,-1,0,0], [.74,-2,1,-.5], [1.32,8,1,-.8], [1.65,8,1,-.8], [2.47,-2,0,0], [3.1,-1,0,0]),
    head: keys([0,0,0,0], [.68,-2,0,-2], [1.22,12,0,0], [1.57,13,0,0], [2.17,-3,0,2], [3.13,0,0,0]),
  })
