// Expression Lab state and commands (pure). Mirrors the reference app.js
// semantics for choose/edit/intensity/opening/gaze/track/split/clear.
import { clamp, keyFor, scaled, split, type Gaze, type Weights } from '../engine/expressions.ts'
import { blinkControls, vowelControls } from '../data/expressions.ts'

export interface LabState {
  weights: Weights
  intensity: number
  gaze: Gaze
  /** Happy smile opening (RoseQuartz only). */
  opening: number
  /** Look at camera. */
  track: boolean
  /** Selected card id ('' when edited by hand, `saved:<json>` for saved presets). */
  selected: string
  /** Name of the saved preset currently applied ('' if none). */
  currentSaved: string
  /** Transition time in ms. */
  fade: number
}

export const initialLab: LabState = {
  weights: {},
  intensity: 1,
  gaze: [0, 0],
  opening: 1,
  track: false,
  selected: 'neutral',
  currentSaved: '',
  fade: 350,
}

export type LabAction =
  | { type: 'choose'; id: string; weights: Weights; gaze?: Gaze; intensity?: number; track?: boolean; opening?: number }
  | { type: 'edit'; key: string; value: number; quick?: boolean; rose: boolean }
  | { type: 'intensity'; value: number }
  | { type: 'opening'; value: number }
  | { type: 'fade'; value: number }
  | { type: 'gaze'; x: number; y: number }
  | { type: 'track'; on: boolean }
  | { type: 'split' }
  | { type: 'clear' }
  | { type: 'currentSaved'; name: string }
  /** New model family loaded: start fresh but keep the transition time. */
  | { type: 'resetModel' }

/** How the viewer should receive the new state. */
export type Push = 'none' | 'instant' | 'smooth'

export interface LabResult {
  state: LabState
  push: Push
}

export function labReducer(s: LabState, a: LabAction): LabResult {
  switch (a.type) {
    case 'choose':
      return {
        state: {
          ...s,
          opening: a.opening ?? 1,
          selected: a.id,
          weights: { ...a.weights },
          gaze: [...(a.gaze ?? [0, 0])] as Gaze,
          intensity: a.intensity ?? 1,
          track: a.track ?? false,
          currentSaved: a.id.startsWith('saved:') ? s.currentSaved : '',
        },
        push: 'smooth',
      }
    case 'edit': {
      const weights = { ...s.weights }
      if (a.quick && a.rose && a.value > 0) {
        // Blink controls and vowels are exclusive within their group.
        const toggles = a.key.startsWith('Fcl_EYE_') ? blinkControls : vowelControls
        for (const item of toggles) if (keyFor(item, true) !== a.key) delete weights[keyFor(item, true)]
      }
      if (a.value > 0) weights[a.key] = a.value
      else delete weights[a.key]
      return { state: { ...s, weights, selected: '', currentSaved: '' }, push: 'instant' }
    }
    case 'intensity':
      return { state: { ...s, intensity: a.value }, push: 'instant' }
    case 'opening':
      return { state: { ...s, opening: a.value, currentSaved: '' }, push: 'instant' }
    case 'fade':
      return { state: { ...s, fade: a.value }, push: 'none' }
    case 'gaze':
      return { state: { ...s, track: false, gaze: [clamp(a.x, -1, 1), clamp(a.y, -1, 1)] }, push: 'instant' }
    case 'track':
      return { state: { ...s, track: a.on }, push: 'instant' }
    case 'split':
      return { state: { ...s, weights: split(s.weights, s.opening), selected: '' }, push: 'instant' }
    case 'clear':
      return { state: { ...s, weights: {}, selected: 'neutral' }, push: 'instant' }
    case 'currentSaved':
      return { state: { ...s, currentSaved: a.name }, push: 'none' }
    case 'resetModel':
      return { state: { ...initialLab, fade: s.fade }, push: 'instant' }
  }
}

/** What the viewer receives for a state. */
export const viewerTarget = (s: LabState): { weights: Weights; gaze: Gaze } => ({
  weights: scaled(s.weights, s.intensity),
  gaze: [...s.gaze] as Gaze,
})
