import { gesture, keys, lap, type Arm } from '../acting.ts'
import { phraseArms } from '../phrasing.ts'

// Right-hand poses in chest space. The palm rolls out as the elbow opens.
// Keep the four fingers close, with the ring and little finger trailing.
const scoop: Arm = {
  upper: [-.34, -.92, .17], fore: [.17, .16, .97],
  fingers: [.34, -.02, .94], palm: [.88, -.38, -.27], shape: 'soft',
}
const gather: Arm = {
  upper: [-.27, -.91, .31], fore: [.32, .56, .77],
  fingers: [.67, .51, .54], palm: [.54, .21, -.87], shape: 'soft',
}
const offer: Arm = {
  upper: [-.41, -.86, .27], fore: [-.045, .34, .94],
  fingers: [-.43, .26, .86], palm: [.43, .88, -.09], shape: 'offer',
}
const tuck: Arm = {
  upper: [-.36, -.93, .09], fore: [.39, .12, .91],
  fingers: [.56, .04, .82], palm: [.68, -.51, -.57], shape: 'soft',
}
const accent: Arm = {
  upper: [-.39, -.88, .24], fore: [.17, .65, .74],
  fingers: [.46, .73, .49], palm: [.83, -.04, -.55], shape: 'near',
}

const clip = gesture('talking.gesture', 'Talking Gesture', 'Talking',
  'Three conversational beats with quiet rests between them. Loops by default.', 8.4,
  ['chat', 'explain', 'hands', 'speech'], {
    rightShoulder: keys([0,0,0,0], [.57,0,2,-1.4], [1.18,0,3,-.6], [2.57,0,0,0],
      [4.36,0,0,0], [5.63,0,1.8,-.8], [6.24,0,2,-1.7], [7.72,0,0,0], [8.4,0,0,0]),
    leftShoulder: keys([0,0,0,0], [2.65,0,0,0], [3.39,0,-2,1.4], [4.12,0,-1.6,.6], [5.15,0,0,0], [8.4,0,0,0]),
    chest: keys([0,-1,0,0], [.96,.7,3,1], [1.74,.2,2,.3], [2.69,-1,0,0], [3.63,.7,-3.1,-.8],
      [4.82,-.6,-.6,0], [5.54,-1,.5,0], [6.48,1,2.3,.7], [7.72,-.9,0,0], [8.4,-1,0,0]),
    head: keys([0,0,0,0], [.68,-2,-1,-2.7], [1.16,2.6,-3,-1.5], [1.74,.1,-2,0], [2.16,2,-1,1],
      [2.91,-.5,.6,1.1], [3.41,-2,2,3.1], [4.13,3,3,1.8], [4.84,.4,1,-.4], [5.62,-1,-1,-2],
      [6.14,3,-2,-1.2], [6.53,1,-1.5,.5], [6.89,2.7,-1,1.1], [7.73,-.4,0,0], [8.4,0,0,0]),
  }, true, .18)

export default phraseArms(clip, {
  right: [
    // Draw in, unfurl the hand toward the listener, soften on the way down.
    { rise: .53, fall: .65, beats: [
      [.06, lap], [.4, scoop], [.8, gather],
      [1.16, { ...offer, fore: [.21,.48,.85], fingers: [.21,.38,.91], palm: [.58,.68,-.52] }],
      [1.57, offer], [1.88, { ...offer, fore: [-.07,.21,.98], fingers: [-.29,.18,.94], palm: [.76,.65,-.03], shape: 'soft' }],
      [2.29, { ...scoop, fore: [.11,.11,.98] }], [2.76, lap],
    ] },
    // A short, quieter two-beat accent. No symmetrical two-hand hold.
    { rise: .55, fall: .67, beats: [
      [5.18, lap], [5.58, tuck], [5.99, { ...accent, fore: [.36,.52,.78] }],
      [6.31, { ...scoop, fore: [.29,.3,.91], fingers: [.58,.27,.77], palm: [.8,.04,-.61] }],
      [6.68, { ...offer, fore: [.04,.41,.91], fingers: [.15,.35,.92], palm: [.74,.57,-.36] }],
      [7.11, { ...scoop, fore: [.09,.14,.98] }], [7.74, lap],
    ] },
  ],
  left: [
    { rise: .55, fall: .69, beats: [
      [2.79, lap], [3.13, scoop], [3.53, accent],
      [3.92, { ...accent, upper: [-.44,-.87,.23], fore: [.09,.48,.87], fingers: [.26,.59,.76], shape: 'offer' }],
      [4.28, { ...gather, fore: [.31,.36,.88], fingers: [.61,.34,.72] }],
      [4.63, tuck], [5.19, lap],
    ] },
  ],
})
