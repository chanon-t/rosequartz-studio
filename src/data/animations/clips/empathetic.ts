import { keys } from '../acting.ts'
import { storyBeat } from '../storytelling.ts'

export default storyBeat('empathetic', 'A slow tilt with a small nod of understanding.', 4.1, {
  chest: keys([0, 0, 0, 0], [1.35, 1.3, -.95, 1.3], [2.46, 1.18, -.6, 1.05], [4.1, 0, 0, 0]),
  head: keys([0, 0, 0, 0], [.88, .3, 1.2, 5.3], [1.45, .95, 1.35, 6],
    [1.99, 3.8, .6, 5.3], [2.63, .15, .4, 4.2], [3.55, -.5, -.25, .8], [4.1, 0, 0, 0]),
})
