// ZIPs stay in the browser. Only validated, referenced image files are uploaded to the registry.
import { Unzip, UnzipInflate, unzipSync } from 'fflate'
import { IMAGE_NAME, MAX_IMAGE_BYTES, describeIllustration, type Illustration } from './illustrations.ts'

export const PACKAGE_LIMITS = {
  archive: 50 * 1024 * 1024,
  expanded: 50 * 1024 * 1024,
  manifest: 512 * 1024,
  images: 30,
} as const

const imagePath = (path: string) => path.startsWith('images/') && IMAGE_NAME.test(path.slice(7))
const limitFor = (name: string) => name === 'episode.json' ? PACKAGE_LIMITS.manifest : name === 'images/' ? 0 : MAX_IMAGE_BYTES
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Validate both central directory declarations and actual streamed output. No filesystem extraction. */
export function readPackageEntries(bytes: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
  if (!bytes.length || bytes.length > PACKAGE_LIMITS.archive) throw Error('Episode ZIP must be at most 50 MB.')
  const declared = new Map<string, number>()
  let totalDeclared = 0
  let imageCount = 0
  // fflate's filter is called without inflating anything when it returns false.
  unzipSync(bytes, { filter: (entry) => {
    const { name, originalSize, compression, attrs } = entry
    if (declared.has(name)) throw Error('Duplicate ZIP entry: ' + name)
    if (name !== 'episode.json' && name !== 'images/' && !imagePath(name)) throw Error('Unexpected ZIP entry: ' + name)
    const unixType = (attrs >>> 28) & 0xf
    if (unixType && unixType !== (name === 'images/' ? 4 : 8)) throw Error('ZIP entries must be regular files.')
    if (compression !== 0 && compression !== 8) throw Error('Unsupported ZIP compression.')
    if (originalSize > limitFor(name) || (name !== 'images/' && originalSize < 1)) throw Error('Invalid ZIP entry size: ' + name)
    if (imagePath(name) && ++imageCount > PACKAGE_LIMITS.images) throw Error('Too many ZIP images (maximum 30).')
    totalDeclared += originalSize
    if (totalDeclared > PACKAGE_LIMITS.expanded) throw Error('Expanded episode ZIP exceeds 50 MB.')
    declared.set(name, originalSize)
    return false
  } })
  if (!declared.has('episode.json')) throw Error('ZIP must contain episode.json at its root.')
  const entries = new Map<string, Uint8Array<ArrayBuffer>>()
  const started = new Set<string>()
  let total = 0
  const unzip = new Unzip((file) => {
    const expected = declared.get(file.name)
    if (expected === undefined || started.has(file.name)) throw Error('Invalid ZIP entry: ' + file.name)
    if (file.compression !== 0 && file.compression !== 8) throw Error('Unsupported ZIP compression.')
    if (file.originalSize !== undefined && file.originalSize !== expected) throw Error('ZIP size mismatch: ' + file.name)
    started.add(file.name)
    const buffer = new Uint8Array(expected)
    let length = 0
    file.ondata = (err, chunk, final) => {
      if (err) throw err
      total += chunk.length
      if (length + chunk.length > expected || total > PACKAGE_LIMITS.expanded) throw Error('ZIP expands beyond declared limits.')
      buffer.set(chunk, length)
      length += chunk.length
      if (final) {
        if (length !== expected) throw Error('Incomplete ZIP entry: ' + file.name)
        entries.set(file.name, buffer)
      }
    }
    file.start()
  })
  unzip.register(UnzipInflate)
  // Bound each inflater push as well as the total output (including forged header sizes).
  const chunkSize = 8192
  for (let i = 0; i < bytes.length; i += chunkSize)
    unzip.push(bytes.subarray(i, i + chunkSize), i + chunkSize >= bytes.length)
  if (entries.size !== declared.size) throw Error('Incomplete episode ZIP.')
  return entries
}

function matchesImage(bytes: Uint8Array, name: string): boolean {
  const has = (offset: number, magic: number[]) => magic.every((n, i) => bytes[offset + i] === n)
  if (name.endsWith('.png')) return has(0, [137, 80, 78, 71, 13, 10, 26, 10])
  if (name.endsWith('.webp')) return has(0, [82, 73, 70, 70]) && has(8, [87, 69, 66, 80])
  return has(0, [255, 216, 255])
}

export interface MappedPackage {
  input: unknown
  illustrations: Illustration[]
}

/** Replace author-local filenames with immutable registry references; keep all other properties
 * for authoritative backend validation. Reject missing, ambiguous and unused images. */
export async function mapEpisodePackage(entries: Map<string, Uint8Array<ArrayBuffer>>): Promise<MappedPackage> {
  const json = entries.get('episode.json')
  if (!json) throw Error('Missing episode.json.')
  const raw: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json))
  if (!isRecord(raw) || !Array.isArray(raw.segments) || raw.segments.length < 1 || raw.segments.length > 120)
    throw Error('Episode must contain 1–120 segments.')
  const images = new Map<string, Illustration>()
  const used = new Set<string>()
  const segments: unknown[] = []
  for (const segment of raw.segments as unknown[]) {
    if (!isRecord(segment)) throw Error('Invalid story segment.')
    const { imageFile, ...rest } = segment
    if (imageFile === undefined) { segments.push(rest); continue }
    if (typeof imageFile !== 'string' || !IMAGE_NAME.test(imageFile)) throw Error('imageFile must be a lowercase image filename, not a path.')
    if ('imageRef' in rest) throw Error('Use imageFile or imageRef, not both.')
    const path = 'images/' + imageFile
    const bytes = entries.get(path)
    if (!bytes) throw Error('Missing illustration: ' + path)
    if (!matchesImage(bytes, imageFile)) throw Error('Invalid image format: ' + imageFile)
    let image = images.get(path)
    if (!image) {
      image = await describeIllustration(new File([bytes], imageFile), 'v1', true)
      images.set(path, image)
    }
    used.add(path)
    segments.push({ ...rest, imageRef: image.ref })
  }
  for (const path of entries.keys()) {
    if (imagePath(path) && !used.has(path)) throw Error('Unused ZIP illustration: ' + path)
  }
  return {
    input: { ...raw, segments },
    illustrations: [...new Map([...images.values()].map((image) => [image.ref.assetId, image])).values()],
  }
}

export async function readEpisodePackage(file: File): Promise<MappedPackage> {
  if (!file.size || file.size > PACKAGE_LIMITS.archive) throw Error('Episode ZIP must be at most 50 MB.')
  return mapEpisodePackage(readPackageEntries(new Uint8Array(await file.arrayBuffer())))
}
