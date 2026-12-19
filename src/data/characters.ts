// Approved RoseQuartz v1.1B Smile models. Each outfit is a complete VRM 1.0 file
// for one logical character. The bytes are used unmodified.

export type OutfitId = 'sweet' | 'maid' | 'base'

export interface Outfit {
  id: OutfitId
  label: string
  file: string
  sha256: string
  bytes: number
}

export const CHARACTER = {
  id: 'rosequartz',
  name: 'RoseQuartz',
  version: 'v1.1B Smile',
  /** Name written into exported preset files (unchanged from the reference). */
  exportName: 'RoseQuartz v1.1B Smile',
  /** Directory under public/ (and under the build output). */
  assetDir: 'characters/rosequartz',
} as const

export const OUTFITS: readonly Outfit[] = [
  {
    id: 'sweet',
    label: 'Sweet Poison',
    file: 'RoseQuartz-SweetPoison-v1.1B-Smile.vrm',
    sha256: '43ac4d11895bd319ad1870e80dff6cdf026e57ffdd2fa04e6ee66b9ca06b385c',
    bytes: 22866228,
  },
  {
    id: 'maid',
    label: 'Maid',
    file: 'RoseQuartz-Maid-v1.1B-Smile.vrm',
    sha256: '51c17fe223129d8b6751b5a9e3aa2d196033c35d5814a32456bea3031d2afff6',
    bytes: 25662352,
  },
  {
    id: 'base',
    label: 'Original',
    file: 'RoseQuartz-v1.1B-Smile.vrm',
    sha256: '20a9ffd5ad884f55d7e7d22f0cfb19b4d37217e96bb8872176d24507529f3a71',
    bytes: 23912876,
  },
]

export const DEFAULT_OUTFIT: OutfitId = 'sweet'

export const outfitById = (id: string): Outfit | undefined => OUTFITS.find((o) => o.id === id)

/** Model-relative path inside the site, e.g. `characters/rosequartz/…vrm`. */
export const outfitPath = (o: Outfit): string => `${CHARACTER.assetDir}/${o.file}`
