// In-app "Download offline HTML": packs the running production build in this tab.
import { siteUrl } from '../engine/assets.ts'
import { buildPortable } from './portable.ts'

async function read(path: string): Promise<Uint8Array> {
  const res = await fetch(siteUrl(path))
  if (!res.ok) throw Error('Unavailable file ' + path)
  return new Uint8Array(await res.arrayBuffer())
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function dataUrl(bytes: Uint8Array, mime: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([bytes as BlobPart], { type: mime }))
  })
}

export async function portableBlob(progress: (n: number, total: number) => void): Promise<Blob> {
  const parts = await buildPortable({ read, gzip, dataUrl, progress })
  return new Blob(parts, { type: 'text/html' })
}
