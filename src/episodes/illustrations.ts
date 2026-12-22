import { api, ApiError } from '../api/client.ts'
import type { AssetRef } from '../api/types.ts'

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const IMAGE_NAME = /^([a-z0-9][a-z0-9-]{0,79})\.(png|jpg|jpeg|webp)$/

export interface Illustration {
  file: File
  ref: AssetRef
  format: 'png' | 'jpg' | 'webp'
  sha256: string
}

export async function describeIllustration(file: File, version: string, contentAddressed = false): Promise<Illustration> {
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES) throw Error('Illustrations must be 1 byte–10 MB: ' + file.name)
  const match = IMAGE_NAME.exec(file.name.toLowerCase())
  if (!match) throw Error('Use asset-id.png, .jpg or .webp: ' + file.name)
  const extension = match[2]
  const format = extension === 'png' ? 'png' : extension === 'webp' ? 'webp' : 'jpg'
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  const sha256 = [...new Uint8Array(digest)].map((v) => v.toString(16).padStart(2, '0')).join('')
  // Full digest, not the author filename: different episodes can reuse the exact same image.
  const ref = { assetId: contentAddressed ? 'podcast-' + sha256 : match[1]!, version }
  return { file, ref, sha256, format }
}

export async function uploadIllustration({ file, ref, sha256, format }: Illustration): Promise<AssetRef> {
  let record
  try { record = await api.registerImage({ ...ref, name: ref.assetId, kind: 'texture', format, sha256, bytes: file.size }) }
  catch (e) {
    if (!(e instanceof ApiError && e.conflict)) throw e
    record = await api.assetRecord(ref)
  }
  if (record.kind !== 'texture' || record.format !== format ||
    (record.sha256 && record.sha256 !== sha256) || (record.bytes && record.bytes !== file.size)) {
    throw Error(ref.assetId + ' already exists with different content. Use a new version.')
  }
  // A ready immutable asset is reused only when its verified content matches.
  if (record.status === 'ready') {
    if (record.sha256 !== sha256 || record.bytes !== file.size) throw Error('Cannot verify existing asset ' + ref.assetId)
  } else {
    await api.uploadImage(ref, file)
  }
  return ref
}
