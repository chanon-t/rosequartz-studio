// Only authored narration and the Behavior Lab opt into these one-shot movements.
// The demo emotion is a suggestion. Episodes keep their own expression.
export const STORY_GESTURES = [
  { id: 'gentleLean', label: 'Gentle lean', emotion: 'neutral' },
  { id: 'reflective', label: 'Reflective', emotion: 'sad' },
  { id: 'empathetic', label: 'Empathetic', emotion: 'relaxed' },
  { id: 'softChuckle', label: 'Soft chuckle', emotion: 'happy' },
  { id: 'curious', label: 'Curious', emotion: 'relaxed' },
  { id: 'delighted', label: 'Delighted', emotion: 'happy' },
] as const

export type StoryGesture = typeof STORY_GESTURES[number]['id']
export const storyClipId = (id: StoryGesture) => 'story.' + id
export const storyGesture = (id?: StoryGesture) => STORY_GESTURES.find(item => item.id === id)
