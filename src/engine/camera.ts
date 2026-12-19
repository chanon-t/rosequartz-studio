// Camera presets (fractions of the character height h).
import type { Frame } from './types.ts'

/** [target height, min framed height, framed width] as fractions of h. */
export function viewFor(frame: Frame, viewportWidth: number, canvasHeight: number): readonly [number, number, number] {
  switch (frame) {
    case 'face':
      return [0.894, 0.238, 0.206]
    case 'bust':
      return [0.841, 0.371, 0.29]
    case 'body':
      return [0.466, Math.max(1.33, 0.534 / (0.5 - Math.min(0.235, (viewportWidth <= 760 ? 64 : 104) / canvasHeight))), 0.52]
  }
}

/** Visible world height needed for a frame at a given aspect ratio. */
export function framedHeight(view: readonly [number, number, number], aspect: number, h: number): number {
  const [, f, width] = view
  return Math.max(f, width / aspect) * h
}

/** Character height used for bundled RoseQuartz models (m). */
export const ROSE_HEIGHT = 1.57
export const FOV = 22
