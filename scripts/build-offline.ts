// Builds the portable single-file offline HTML from this source tree:
//   1. production Vite build into .offline-build/ (no public/ copy),
//   2. inlines JS, CSS, fonts and favicon, packs the three verified VRMs,
//   3. writes dist-offline/RoseQuartz-Playground-Smile.html.
// Open the result directly from disk (file://) in Chrome. Nothing is uploaded.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { OUTFITS, outfitPath } from '../src/data/characters.ts'
import { buildPortable, OFFLINE_FILENAME } from '../src/offline/portable.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const tmp = join(root, '.offline-build')
const outDir = join(root, 'dist-offline')

for (const o of OUTFITS) {
  const p = join(root, 'public', outfitPath(o))
  if (!existsSync(p)) throw new Error(`Missing ${outfitPath(o)}. Run npm run setup first.`)
  const digest = createHash('sha256').update(readFileSync(p)).digest('hex')
  if (digest !== o.sha256) throw new Error(`${o.file} does not match its approved SHA-256. Run npm run setup -- --force.`)
}

console.log('Building application bundle…')
await build({
  root,
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'warn',
  build: { outDir: tmp, emptyOutDir: true, copyPublicDir: false },
})

const read = async (path: string): Promise<Uint8Array> => {
  const built = join(tmp, path)
  if (existsSync(built)) return readFileSync(built)
  const pub = join(root, 'public', path)
  if (existsSync(pub)) return readFileSync(pub)
  throw new Error('Unavailable file ' + path)
}

const parts = await buildPortable({
  read,
  gzip: async (b) => gzipSync(b, { level: 9 }),
  dataUrl: async (b, mime) => `data:${mime};base64,${Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('base64')}`,
  progress: (n, t) => process.stdout.write(`\rPacking ${n} / ${t}`),
})
process.stdout.write('\n')
mkdirSync(outDir, { recursive: true })
const target = join(outDir, OFFLINE_FILENAME)
writeFileSync(target, parts.join(''))
rmSync(tmp, { recursive: true, force: true })
console.log(`Wrote ${target} (${(statSync(target).size / 1048576).toFixed(1)} MiB)`)
console.log('Open it from disk in Chrome, e.g.: open -a "Google Chrome" ' + JSON.stringify(target))
