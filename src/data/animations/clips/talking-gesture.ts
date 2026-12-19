import { arm, gesture, keys, lap, lift, type Arm } from '../acting.ts'

const explain: Arm = {
  upper: [-.45, -.87, .2], fore: [-.1, .39, .91],
  fingers: [-.37, .16, .91], palm: [.25, .97, -.05], shape: 'offer',
}
const inward: Arm = {
  upper: [-.33, -.9, .27], fore: [.39, .69, .64],
  fingers: [.73, .65, .1], palm: [.42, -.1, -.88], shape: 'soft',
}
const aside: Arm = {
  upper: [-.54, -.79, .23], fore: [-.04, .67, .77],
  fingers: [.11, .69, .73], palm: [.82, .51, -.4], shape: 'offer',
}

// One thought, a breath, then an answer. Hand beats deliberately miss the head
// accents by a few frames. The seam is a rest, not a jump back to the first beat.
export default gesture('talking.gesture', 'Talking Gesture', 'Talking', 'Alternating open hands with a pause between phrases. Loops by default.', 8.4,
  ['chat', 'explain', 'hands', 'speech'], {
    ...arm('right', [
      [0, lap], [.53, lift], [1.09, inward], [1.72, explain],
      [2.12, { ...explain, fore: [-.08, .23, .96] }], [2.49, { ...explain, fore: [.11, .49, .86] }],
      [3.1, lift], [3.75, lap], [5.12, lap], [5.78, lift], [6.46, aside],
      [7.08, { ...lift, fore: [.21, .32, .9], shape: 'offer' }], [7.96, lap], [8.4, lap],
    ]),
    ...arm('left', [
      [0, lap], [3.34, lap], [3.97, lift], [4.52, aside],
      [5.1, { ...aside, fore: [.17, .48, .88], fingers: [.42, .35, .84] }],
      [5.76, inward], [6.58, { ...explain, fore: [.12, .38, .92] }],
      [7.36, lift], [8.28, lap], [8.4, lap],
    ]),
    chest: keys([0,-1,0,0], [1.32,.3,4,1], [2.46,1,2,.3], [3.76,-1,0,0], [4.54,.6,-4,-1], [6.22,1.2,-1.5,0], [7.52,-.2,.3,0], [8.4,-1,0,0]),
    head: keys([0,0,0,0], [.83,-2,-2,-3], [1.63,3,-4,-1.5], [2.14,-1,-2,0], [2.53,3,-2,1], [3.68,0,0,.4], [4.37,-2,3,3.5],
      [5.22,3,4,2], [5.97,0,1,-1], [6.62,3,0,-2], [7.26,-1,0,-1], [8.4,0,0,0]),
  }, true)
