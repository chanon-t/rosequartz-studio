import { keys } from '../acting.ts'
import { storyBeat } from '../storytelling.ts'

export default storyBeat('curious', 'Lift the chin and tip the head as if inviting an answer.', 3.55, {
  chest: keys([0, 0, 0, 0], [1.21, .8, 1.8, -.75], [2.25, 1.15, 1.5, -.48], [3.55, 0, 0, 0]),
  head: keys([0, 0, 0, 0], [.72, -3.5, -.9, -4.9], [1.19, -2.45, -2.45, -7.8],
    [1.98, -1.08, -2.7, -6.4], [2.89, .7, -.5, -1.05], [3.55, 0, 0, 0]),
})
