import { keys } from '../acting.ts'
import { storyBeat } from '../storytelling.ts'

// The eyes lead the dip and find the viewer again before the chin finishes rising.
export default storyBeat('reflective', 'Lower the chin at a memory, then look back up.', 4.35, {
  chest: keys([0, 0, 0, 0], [1.75, 2.25, 1.55, -.45], [2.7, 1.85, 1, -.5], [4.35, 0, 0, 0]),
  neck: keys([0, 0, 0, 0], [1.42, .4, 1, 0], [2.25, .3, 1.4, 0], [4.1, 0, 0, 0]),
  head: keys([0, 0, 0, 0], [.55, 1.8, 2, .45], [1.36, 5.65, 5.9, 2.35],
    [2.1, 5.35, 5.2, 1.95], [2.92, 2.5, 1.7, .6], [3.8, -.7, -.45, -.25], [4.35, 0, 0, 0]),
})
