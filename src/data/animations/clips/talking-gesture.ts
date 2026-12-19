import { gesture, keys, type Arm } from '../acting.ts'
import { loose, phraseArms } from '../phrasing.ts'

// Arm directions are authored for her right side. The other side mirrors them.
const scoop: Arm = {
  upper: [-.405, -.904, .135], fore: [.05, .03, .995],
  fingers: [.16, -.16, .96], palm: [.92, -.34, -.19], shape: 'soft',
}
const gather: Arm = {
  upper: [-.28, -.905, .315], fore: [.39, .54, .74],
  fingers: [.72, .47, .51], palm: [.55, .19, -.83], shape: 'soft',
}
const offer: Arm = {
  upper: [-.43, -.84, .32], fore: [-.125, .35, .93],
  fingers: [-.4, .26, .88], palm: [.43, .88, -.09], shape: 'offer',
}
const tuck: Arm = {
  upper: [-.28, -.945, .15], fore: [.25, .055, .96],
  fingers: [.47, -.115, .87], palm: [.79, -.55, -.3], shape: 'soft',
}
const accent: Arm = {
  upper: [-.36, -.865, .35], fore: [.25, .62, .74],
  fingers: [.53, .64, .56], palm: [.78, -.01, -.62], shape: 'near',
}

const clip = gesture('talking.gesture', 'Talking Gesture', 'Talking',
  'Three conversational beats, with one arm resting softly as the other speaks.', 8.4,
  ['chat', 'explain', 'hands', 'speech'], {
    // Start the turn through the ribcage before the elbow leaves the side.
    chest: keys([0,0,0,0], [.29,-1.7,3.3,-.7], [.94,1.52,4.6,1.7], [1.77,.46,2,.65],
      [2.58,-1,.34,0], [2.98,-1.65,-2.9,.75], [3.66,1.45,-4.7,-1.68], [4.65,-.6,-1.25,-.4],
      [5.32,-1.58,2.75,-.56], [6.05,1.24,4.2,1.66], [6.9,1.1,2.23,.85], [7.78,-.65,-.55,-.5], [8.4,0,0,0]),
    rightShoulder: keys([0,0,0,0], [.43,0,2.4,-2.46], [1.13,0,3.4,-.58], [1.73,0,1.78,-1.23],
      [2.64,0,.1,.54], [3.63,0,-1.1,.85], [4.8,0,0,0], [5.76,0,2.65,-1.98],
      [6.44,0,2,-.94], [6.82,0,2.42,-1.47], [7.8,0,0,.43], [8.4,0,0,0]),
    leftShoulder: keys([0,0,0,0], [1.03,0,.85,-.94], [2.37,0,.35,-.4], [3.26,0,-2.54,2.4],
      [4.12,0,-1.65,.66], [5.23,0,0,-.38], [6.31,0,1,-.74], [7.44,0,.15,.4], [8.4,0,0,0]),
    head: keys([0,0,0,0], [.68,-2,-1,-2.7], [1.16,2.6,-3,-1.5], [1.74,.1,-2,0], [2.16,2,-1,1],
      [2.91,-.5,.6,1.1], [3.41,-2,2,3.1], [4.13,3,3,1.8], [4.84,.4,1,-.4], [5.62,-1,-1,-2],
      [6.14,3,-2,-1.2], [6.53,1,0,-1.5], [6.89,2.7,-1,1.1], [7.73,-.4,0,0], [8.4,0,0,0]),
  }, true, .18)

// Share the torso with Living Idle instead of flattening the inhale for 8.4 s.
clip.rotationWeight = bone => bone === 'chest' ? .6 : bone.endsWith('Shoulder') ? .55 : 1

export default phraseArms(clip, {
  right: [
    // Sweep up outside the ribs, draw in, then offer the palm to the listener.
    { rise: .6, fall: .69, beats: [
      [.11, loose], [.43, { ...scoop, fore: [.155,.12,.978], fingers: [.28,-.04,.95], palm: [.84,-.26,-.48] }], [.7, { ...gather, fore: [.235,.41,.88], fingers: [.56,.34,.75], palm: [.65,.12,-.74] }], [1.01, gather],
      [1.29, { ...offer, fore: [.19,.50,.845], fingers: [.16,.39,.91], palm: [.55,.75,-.4] }],
      [1.68, offer], [1.93, { ...offer, fore: [-.104,.205,.97], fingers: [-.26,.14,.95], palm: [.77,.61,.05], shape: 'soft' }],
      [2.4, { ...tuck, palm: [.9,-.35,-.28] }], [2.84, loose],
    ] },
    // One small emphasis, a breath, and a softer second beat.
    { rise: .64, fall: .83, beats: [
      [5.37, loose], [5.72, { ...tuck, fore: [.4,.11,.905] }], [6.02, accent],
      [6.36, { ...scoop, upper: [-.32,-.91,.26], fore: [.38,.315,.87], fingers: [.55,.26,.79], palm: [.77,-.05,-.58] }],
      [6.77, { ...offer, fore: [.08,.435,.89], fingers: [.06,.415,.91], palm: [.73,.61,-.31] }],
      [7.16, { ...scoop, fore: [.165,.16,.971] }], [7.55,tuck], [7.96,loose],
    ] },
  ],
  left: [
    { rise: .58, fall: .75, beats: [
      [2.97, loose], [3.28, { ...scoop, fore: [.14,.08,.99] }], [3.66, accent],
      [4.01, { ...accent, upper: [-.445,-.85,.28], fore: [.07,.495,.86], fingers: [.14,.54,.83], shape: 'offer' }],
      [4.38, { ...gather, fore: [.34,.38,.86], fingers: [.66,.31,.685] }],
      [4.78, tuck], [5.2,loose],
    ] },
  ],
}, {
  // The listening arm follows the opposite shoulder with a quieter bend.
  right: [[0,0], [1.5,.35], [2.9,.49], [3.96,.435], [5.16,.53], [7.12,.32], [8.4,0]],
  left: [[0,0], [.95,.54], [1.94,.465], [2.88,.51], [4.66,.32], [5.49,.48], [6.85,.44], [7.36,.47], [8.4,0]],
})
