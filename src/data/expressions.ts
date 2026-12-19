// Expression Lab catalogue: VRM preset cards, Studio mixes and morph labels.
// Values are copied verbatim from the v1.1B Smile reference.
import type { ExpressionName, Gaze, Weights } from '../engine/expressions.ts'

export const categories: Record<string, string> = { ALL: 'Face', BRW: 'Brows', EYE: 'Eyes', MTH: 'Mouth', HA: 'Teeth' }
export const category = (name: string): string => categories[name.split('_')[1] ?? ''] || 'Other'

export function label(name: string): string {
  return name
    .replace(/^Fcl_\w{2,3}_/, '')
    .replace(/_R$/, ' · Right')
    .replace(/_L$/, ' · Left')
    .replace('SkinFung', 'Skin fang')
    .replace('Fung', 'Fang ')
    .replace('_Low', ' · Lower')
    .replace('_Up', ' · Upper')
    .replaceAll('_', ' ')
}

/** The six expression cards. */
export const presets = {
  neutral: 'Neutral',
  happy: 'Happy',
  angry: 'Angry',
  sad: 'Sad',
  relaxed: 'Relaxed',
  surprised: 'Surprised',
} as const satisfies Partial<Record<ExpressionName, string>>
export type PresetId = keyof typeof presets

/** Quick blink/wink and vowel controls. */
export const extra = {
  blink: 'Both eyes',
  blinkLeft: 'Left eye',
  blinkRight: 'Right eye',
  aa: 'A',
  ih: 'I',
  ou: 'U',
  ee: 'E',
  oh: 'O',
} as const satisfies Partial<Record<ExpressionName, string>>
export type ExtraId = keyof typeof extra
export const blinkControls: readonly ExtraId[] = ['blink', 'blinkLeft', 'blinkRight']
export const vowelControls: readonly ExtraId[] = ['aa', 'ih', 'ou', 'ee', 'oh']

export interface Mix {
  name: string
  weights: Weights
  gaze: Gaze
}
function mix(name: string, values: Record<string, number>, gaze: Gaze = [0, 0]): Mix {
  return { name, weights: Object.fromEntries(Object.entries(values).map(([k, v]) => ['Fcl_' + k, v])), gaze }
}

/** The nine Studio mixes (RoseQuartz models only). */
export const mixes: readonly Mix[] = [
  mix('Soft smile', { BRW_Fun: 0.34, EYE_Fun: 0.25, MTH_Fun: 0.42, MTH_Up: 0.12 }),
  mix('Playful', { BRW_Joy: 0.55, EYE_Joy_L: 1, EYE_Fun: 0.12, MTH_Joy: 0.56, MTH_Fun: 0.28 }),
  mix('Shy', { BRW_Sorrow: 0.34, EYE_Close: 0.13, MTH_Fun: 0.28, MTH_Small: 0.18 }, [-0.62, 0.45]),
  mix('Thinking', { BRW_Surprised: 0.49, EYE_Fun: 0.16, MTH_Close: 1, MTH_Small: 0.28 }, [0.62, -0.53]),
  mix('Laugh', { BRW_Joy: 0.74, EYE_Joy: 1, MTH_Joy: 0.68, MTH_A: 0.32, MTH_Large: 0.075 }),
  mix('Pout', { BRW_Angry: 0.58, EYE_Angry: 0.52, MTH_Sorrow: 0.69, MTH_Small: 0.5 }, [0.38, 0.05]),
  mix('Sleepy', { BRW_Sorrow: 0.24, EYE_Close: 0.48, MTH_Small: 0.3, MTH_U: 0.28 }, [0.06, 0.16]),
  mix('Excited', { BRW_Surprised: 0.84, EYE_Spread: 0.34, MTH_Joy: 0.6, MTH_A: 0.4 }),
  mix('Worried', { BRW_Sorrow: 0.78, EYE_Sorrow: 0.68, MTH_Sorrow: 0.62, MTH_A: 0.21 }, [-0.37, 0.2]),
]

export const backgrounds = ['Lilac', 'Sky', 'Petal', 'Silver', 'Midnight', 'Green screen'] as const
