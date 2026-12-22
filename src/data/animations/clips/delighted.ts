import { keys } from '../acting.ts'
import { storyBeat } from '../storytelling.ts'
import { DELIGHTED_DURATION } from '../../../engine/animation/emotes/delighted.js'

// A talking-rest carrier clip establishes the normal hand contacts and
// transport. The additive emote supplies the actual acting in the Viewer.
export default storyBeat('delighted', 'A brief genuine burst of joy, then a soft return to rest.',
  DELIGHTED_DURATION, {
    head: keys([0, 0, 0, 0], [DELIGHTED_DURATION, 0, 0, 0]),
    chest: keys([0, 0, 0, 0], [DELIGHTED_DURATION, 0, 0, 0]),
  })
