import { arm, gesture, keys, lap, type Arm } from '../acting.ts'

const gather: Arm = {
  upper: [-.56, -.80, .21], fore: [-.28, .51, .81],
  fingers: [-.34, .36, .87], palm: [.58, -.69, .47], shape: 'soft',
}
const out: Arm = {
  upper: [-.6, -.72, .34], fore: [-.26, .925, .27],
  fingers: [-.56, .82, .10], palm: [.06, -.04, .99], shape: 'fan',
}
const inside: Arm = {
  upper: [-.61, -.68, .39], fore: [-.05, .94, .32],
  fingers: [.35, .93, .12], palm: [.08, -.15, 1], shape: 'fan',
}

export default gesture('gesture.wave', 'Wave', 'Gesture', 'A right-handed welcome with two soft wrist sweeps.', 2.72,
  ['greeting', 'hello', 'hand'], {
    ...arm('right', [
      [0, lap], [.34, gather], [.68, out], [.94, inside],
      [1.22, { ...out, fingers: [-.55, .83, .08] }], [1.49, inside],
      [1.81, { ...out, fore: [-.27, .92, .27], fingers: [-.42, .9, .12] }],
      [2.24, { ...gather, fingers: [-.16, .28, .93] }], [2.72, lap],
    ]),
    rightShoulder: keys([0,0,0,0], [.55,0,4,-4], [1.55,0,3,-3], [2.5,0,0,0]),
    head: keys([0,0,0,0], [.5,-2,2,-5], [1.35,2,-1,-4], [2.1,1,0,-2], [2.67,0,0,0]),
    chest: keys([0,-1,0,0], [.6,1,4,-1], [1.62,0,3,-1], [2.6,-1,0,0]),
  })
