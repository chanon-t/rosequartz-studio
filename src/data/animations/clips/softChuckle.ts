import { keys } from '../acting.ts'
import { storyBeat } from '../storytelling.ts'

// Two unequal exhales through the chest. Keep the shoulders together so
// the resting hands travel as a pair instead of pulling apart.
export default storyBeat('softChuckle', 'A short, quiet laugh that tapers into a smile.', 2.75, {
  chest: keys([0, 0, 0, 0], [.51, -1.4, 0, .4], [.85, 2.5, -.4, .6], [1.13, .35, -.8, .5],
    [1.37, 1.7, -.6, .25], [1.86, -.72, -.3, 0], [2.75, 0, 0, 0]),
  head: keys([0, 0, 0, 0], [.6, -2.6, -1.6, -2.2], [.97, 2.65, -2.1, -2.85],
    [1.24, 1, -1.8, -2.6], [1.5, 2.2, -1.5, -2], [2.07, -.7, -.8, -.7], [2.75, 0, 0, 0]),
})
