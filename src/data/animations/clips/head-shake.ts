import { gesture, keys } from '../acting.ts'

export default gesture('head.shake', 'Shake Head', 'Head', 'A gentle no, settling back toward the camera.', 1.6,
  ['disagree', 'no'], {
    neck: keys([0,-2,0,0], [.29,-1,-5,0], [.68,0,4,0], [1.04,-1,-3,0], [1.5,-2,0,0]),
    head: keys([0,0,0,0], [.32,1,-12,2], [.72,2,12,-1.8], [1.09,.5,-6,1], [1.37,0,1,0], [1.6,0,0,0]),
  }, false, .18)
