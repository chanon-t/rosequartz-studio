import { gesture, keys, lap, type Arm } from '../acting.ts'
import { loose, phraseArms } from '../phrasing.ts'

const lift: Arm = {
  upper: [-.566, -.80, .16], fore: [-.17, .27, .95],
  fingers: [-.245, .035, .96], palm: [.84, -.52, .23], shape: 'soft',
}
const out: Arm = {
  upper: [-.56, -.73, .36], fore: [-.24, .93, .27],
  fingers: [-.54, .84, .06], palm: [.06, -.04, .99], shape: 'wave',
}
const inside: Arm = {
  upper: [-.56, -.70, .39], fore: [-.045, .94, .33],
  fingers: [.35, .93, .08], palm: [.1, -.12, 1], shape: 'waveReturn',
}

const clip = gesture('gesture.wave', 'Wave', 'Gesture', 'A broad hello, a smaller sweep and a relaxed return.', 2.97,
  ['greeting', 'hello', 'hand'], {
    rightShoulder: keys([0,0,0,0], [.19,0,2,-1.3], [.56,0,4,-5.6], [1.25,0,3.4,-4.4],
      [1.83,0,2.8,-3.5], [2.23,0,1.2,-.8], [2.64,0,0,.36], [2.97,0,0,0]),
    head: keys([0,0,0,0], [.32,-1,0,1.3], [.79,-1.3,1.2,4.6], [1.57,1.2,-.4,3.1],
      [2.18,1.5,-.75,.9], [2.68,-.2,0,-.38], [2.97,0,0,0]),
    chest: keys([0,0,0,0], [.38,-1.6,3,.75], [.92,.65,4,.96], [1.76,.4,2.6,.67],
      [2.36,-.5,.86,-.5], [2.97,0,0,0]),
  }, false, .2)

// Preserve the underlying breath while keeping a clear shoulder lift.
clip.rotationWeight = bone => bone === 'chest' ? .63 : bone === 'rightShoulder' ? .78 : 1

export default phraseArms(clip, {
  right: [{ rise: .45, fall: .8, beats: [
    [0, lap], [.24, lift],
    [.46, { ...out, upper: [-.617,-.725,.31], fore: [-.30,.62,.72], fingers: [-.34,.432,.836], palm: [.5,-.54,.73], shape: 'near' }],
    // First sweep opens quickly. The smaller echo takes longer to turn.
    [.65, out], [.89, inside],
    [1.15, { ...out, fore: [-.22,.94,.28], fingers: [-.48,.875,.07] }],
    [1.46, { ...inside, fore: [-.06,.94,.31], fingers: [.24,.967,.10] }],
    [1.82, { ...out, upper: [-.54,-.77,.34], fore: [-.17,.93,.33], fingers: [-.31,.94,.13] }],
    // Drop the elbow while the fingers are still high, then turn the palm
    // in and let the hand trace a shallow hook back to the current posture.
    [2.01, { ...inside, upper: [-.43,-.86,.26], fore: [.02,.84,.54], fingers: [.1,.94,.32], palm: [.55,-.37,.75] }],
    [2.25, { ...lift, upper: [-.34,-.92,.2], fore: [.23,.5,.84], fingers: [.44,.61,.65], palm: [.87,-.47,-.14] }],
    [2.52, { ...loose, upper: [-.31,-.94,.12], fore: [.36,.05,.93], fingers: [.53,-.03,.84] }],
    [2.76, loose], [2.97, lap],
  ] }],
}, {
  left: [[0,0], [.88,.49], [1.72,.44], [2.12,.46], [2.97,0]],
})
