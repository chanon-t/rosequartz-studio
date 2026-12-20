// Builds the portable single-file HTML from a production build of this app:
// inlines the JS bundle, CSS (with fonts) and favicon, and embeds the three
// packed VRM outfits in `#offline-data`. Runs in Node (build script) and in
// the browser (Help → Download offline HTML). Nothing leaves the machine.
import { OUTFITS, outfitPath } from '../data/characters.ts'
import { assemble } from '../engine/assets.ts'
import { packGlbs } from './pack.ts'

export const OFFLINE_FILENAME = 'RoseQuartz-Playground-Smile.html'
export const LICENSE_FILES = ['licenses/THREE-LICENSE.txt', 'licenses/VRM-LICENSE.txt', 'licenses/NOTO-SANS-THAI-LICENSE.txt']

export interface PortableIO {
  /** Read a site-relative file of the production build as bytes. */
  read(path: string): Promise<Uint8Array>
  gzip(bytes: Uint8Array): Promise<Uint8Array>
  dataUrl(bytes: Uint8Array, mime: string): Promise<string>
  progress?(step: number, total: number): void
}

const text = (b: Uint8Array) => new TextDecoder().decode(b)
const MIME: Record<string, string> = { ttf: 'font/ttf', woff2: 'font/woff2', woff: 'font/woff', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp' }
const mimeOf = (path: string) => MIME[path.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream'

/** Normalise `./a/../b` style paths relative to a base file path. */
export function resolvePath(from: string, rel: string): string {
  const parts = from.split('/').slice(0, -1)
  for (const seg of rel.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg && seg !== '.') parts.push(seg)
  }
  return parts.join('/')
}

const local = (url: string) => !/^(data:|blob:|https?:|\/\/|#)/i.test(url)

/** Returns the parts of the HTML document (strings), in order. */
export async function buildPortable(io: PortableIO): Promise<string[]> {
  const total = OUTFITS.length + 3
  let step = 0
  const tick = () => io.progress?.(++step, total)
  let html = text(await io.read('index.html'))

  // Stylesheets → <style>, with url() assets as data URLs.
  const linkRe = /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g
  for (const [tag, href] of [...html.matchAll(linkRe)].map((m) => [m[0], m[1]!] as const)) {
    const cssPath = resolvePath('index.html', href)
    let css = text(await io.read(cssPath))
    const urls = [...new Set([...css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)].map((m) => m[2]!).filter(local))]
    for (const u of urls) {
      const p = resolvePath(cssPath, u)
      css = css.split(u).join(await io.dataUrl(await io.read(p), mimeOf(p)))
    }
    html = html.replace(tag, () => '<style>' + css + '</style>')
  }
  // Local favicon or images referenced from index.html.
  for (const m of [...html.matchAll(/(href|src)="([^"]+\.(?:svg|png|webp))"/g)]) {
    if (!local(m[2]!)) continue
    const p = resolvePath('index.html', m[2]!)
    const url = await io.dataUrl(await io.read(p), mimeOf(p))
    html = html.replace(m[0], () => m[1] + '="' + url + '"')
  }
  html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '')
  tick()

  // The module bundle (moved to the end of <body>, after the offline data).
  const scriptRe = /<script\b[^>]*type="module"[^>]*src="([^"]+)"[^>]*><\/script>/
  const sm = html.match(scriptRe)
  if (!sm) throw Error('Could not find the application bundle in index.html')
  const js = text(await io.read(resolvePath('index.html', sm[1]!))).replace(/<\/script/gi, '<\\/script')
  html = html.replace(sm[0], '')
  tick()

  // Packed outfits.
  const models = []
  for (const o of OUTFITS) {
    models.push({ id: o.id, bytes: await io.read(outfitPath(o)) })
    tick()
  }
  const packed = packGlbs(models)
  // Self-check: every outfit must reassemble byte-for-byte.
  for (const m of models) {
    const back = new Uint8Array(assemble(packed.index, m.id, packed.bins))
    if (back.length !== m.bytes.length || back.some((v, i) => v !== m.bytes[i])) throw Error('Packing check failed for ' + m.id)
  }
  const assets: Record<string, string> = {
    'index.json': await io.dataUrl(new TextEncoder().encode(JSON.stringify(packed.index)), 'application/json'),
  }
  for (const [name, bytes] of Object.entries(packed.bins)) assets[name + '.bin'] = await io.dataUrl(await io.gzip(bytes), 'application/octet-stream')
  const legal = (await Promise.all(LICENSE_FILES.map(async (p) => text(await io.read(p))))).join('\n').replaceAll('--', '—')
  tick()

  const close = html.lastIndexOf('</body>')
  if (close < 0) throw Error('Could not assemble application')
  return [
    html.slice(0, close),
    '<script type="application/json" id="offline-data">',
    JSON.stringify(assets),
    '</script><script type="module">',
    js,
    '</script><!--',
    legal,
    '-->',
    html.slice(close),
  ]
}
