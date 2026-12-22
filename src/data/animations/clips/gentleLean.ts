import { keys } from '../acting.ts'
import { storyBeat } from '../storytelling.ts'

// Lead from the trunk, then raise the chin a little to keep the eyes on the listener.
export default storyBeat('gentleLean', 'Lean in to share a detail, then settle back.', 3.9, {
  spine: keys([0, 0, 0, 0], [.46, 2.9, .15, 0], [1.12, 5.75, .35, 0], [1.9, 5.3, .2, 0], [3.07, 3, .1, 0], [3.9, 0, 0, 0]),
  chest: keys([0, 0, 0, 0], [1.25, 2.8, 1.1, -.55], [2.08, 2.1, .8, -.4], [3.9, 0, 0, 0]),
  head: keys([0, 0, 0, 0], [.55, -.4, -.8, 0], [1.32, -6.1, -1.4, -1.4],
    [2.16, -4.7, -.4, -.8], [3.3, .65, .5, .4], [3.9, 0, 0, 0]),
})
