import { gesture, keys } from '../acting.ts'

export default gesture('head.nod', 'Nod', 'Head', 'A quick acknowledgment and a smaller follow-through.', 1.42,
  ['agree', 'listening', 'yes'], {
    neck: keys([0,-2,0,0], [.16,-3,0,0], [.4,3,0,0], [.68,-2,0,0], [.89,.4,0,0], [1.32,-2,0,0]),
    head: keys([0,0,0,0], [.18,-2,0,.4], [.43,10,0,.9], [.71,-1,0,.7], [.93,4.3,0,.6], [1.38,0,0,0]),
  }, false, .16)
