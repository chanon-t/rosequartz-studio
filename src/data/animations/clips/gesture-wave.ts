import { gesture, keys, lap, type Arm } from '../acting.ts'
import { phraseArms } from '../phrasing.ts'

const lift: Arm = {
  upper: [-.58, -.80, .17], fore: [-.33, .24, .91],
  fingers: [-.36, .06, .93], palm: [.88, -.43, .19], shape: 'soft',
}
const out: Arm = {
  upper: [-.59, -.72, .34], fore: [-.24, .93, .27],
  fingers: [-.55, .83, .10], palm: [.06, -.04, .99], shape: 'fan',
}
const inside: Arm = {
  upper: [-.59, -.69, .38], fore: [-.06, .94, .33],
  fingers: [.34, .935, .1], palm: [.08, -.15, 1], shape: 'fan',
}

const clip = gesture('gesture.wave', 'Wave', 'Gesture', 'Two soft wrist sweeps and a relaxed return.', 2.97,
  ['greeting', 'hello', 'hand'], {
    rightShoulder: keys([0,0,0,0], [.51,0,4,-4], [1.31,0,3.6,-3.4], [1.75,0,3,-2.7], [2.32,0,1.5,.3], [2.9,0,0,0]),
    head: keys([0,0,0,0], [.53,-2,2,-5], [1.35,2,-1,-4], [2.12,1,0,-2], [2.84,0,0,0]),
    chest: keys([0,-1,0,0], [.62,1,4,-1], [1.56,0,3,-1], [2.34,-.4,1,.2], [2.9,-1,0,0]),
  }, false, .2)

export default phraseArms(clip, {
  right: [{ rise: .46, fall: .82, beats: [
    [0, lap], [.27, lift],
    [.46, { ...out, upper: [-.65,-.71,.26], fore: [-.41,.66,.63], fingers: [-.43,.54,.72], palm: [.49,-.52,.75], shape: 'near' }],
    [.67, out], [.93, inside],
    [1.21, { ...out, fingers: [-.49,.86,.08] }],
    [1.49, { ...inside, fore: [-.04,.95,.30], fingers: [.27,.95,.1] }],
    [1.76, { ...out, fore: [-.19,.92,.35], fingers: [-.34,.92,.16] }],
    // Elbow drops first. The loose wrist folds inward across the body,
    // following a different path from the initial outward lift.
    [1.99, { ...inside, upper: [-.51,-.8,.32], fore: [.05,.79,.61], fingers: [.2,.89,.4], palm: [.64,-.37,.78], shape: 'near' }],
    [2.24, { ...lift, upper: [-.39,-.89,.26], fore: [.20,.48,.86], fingers: [.46,.40,.79], palm: [.84,-.47,-.32] }],
    [2.54, { ...lift, upper: [-.33,-.94,.13], fore: [.25,.06,.96], fingers: [.39,-.16,.91], palm: [.48,-.83,-.29] }],
    [2.97, lap],
  ] }],
})
