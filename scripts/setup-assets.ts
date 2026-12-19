// Extracts the three approved RoseQuartz VRM files from the private reference ZIP
// into public/characters/rosequartz/, validates names, sizes and SHA-256 digests.
// Usage: npm run setup [-- --zip /path/to/RoseQuartz-Smile-VRM.zip] [--force]
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHARACTER, OUTFITS } from '../src/data/characters.ts'
import { listZip, readZipEntry } from './zip.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const force = args.includes('--force')
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

const candidates = [
  flag('--zip'),
  process.env.ROSEQUARTZ_VRM_ZIP,
  join(root, 'reference', 'RoseQuartz-Smile-VRM.zip'),
  join(root, 'RoseQuartz-Smile-VRM.zip'),
  join(root, '..', 'reference', 'RoseQuartz-Smile-VRM.zip'),
].filter((p): p is string => !!p)

const outDir = join(root, 'public', ...CHARACTER.assetDir.split('/'))
mkdirSync(outDir, { recursive: true })

// Already in place and valid? Then there is nothing to do.
const status = OUTFITS.map((o) => {
  const p = join(outDir, o.file)
  return { o, p, ok: existsSync(p) && sha256(readFileSync(p)) === o.sha256 }
})
if (!force && status.every((s) => s.ok)) {
  for (const s of status) console.log(`✓ ${s.o.id.padEnd(5)} ${s.o.file}  ${s.o.sha256}`)
  console.log(`All ${OUTFITS.length} VRM files are present and verified in ${outDir}`)
  process.exit(0)
}

const zipPath = candidates.find((p) => existsSync(p))
if (!zipPath) {
  console.error('Could not find RoseQuartz-Smile-VRM.zip. Looked in:\n  ' + candidates.join('\n  '))
  console.error('Pass it explicitly: npm run setup -- --zip /path/to/RoseQuartz-Smile-VRM.zip')
  process.exit(1)
}

console.log(`Reading ${zipPath}`)
const zip = readFileSync(zipPath)
const entries = listZip(zip).filter((e) => !e.name.endsWith('/') && !e.name.startsWith('__MACOSX/'))
const expected = new Set(OUTFITS.map((o) => o.file))
const unexpected = entries.filter((e) => !expected.has(basename(e.name)))
if (unexpected.length) console.warn('Ignoring unexpected entries: ' + unexpected.map((e) => e.name).join(', '))

let failed = false
for (const o of OUTFITS) {
  const matches = entries.filter((e) => e.name === o.file || basename(e.name) === o.file)
  if (matches.length !== 1) {
    console.error(`✗ ${o.file}: expected exactly one entry in the ZIP, found ${matches.length}`)
    failed = true
    continue
  }
  const entry = matches[0]!
  if (entry.name.includes('..') || entry.name.startsWith('/')) {
    console.error(`✗ Refusing unsafe path ${entry.name}`)
    failed = true
    continue
  }
  const data = readZipEntry(zip, entry)
  const digest = sha256(data)
  if (data.length !== o.bytes || digest !== o.sha256) {
    console.error(`✗ ${o.file}: digest mismatch\n    expected ${o.sha256} (${o.bytes} B)\n    got      ${digest} (${data.length} B)`)
    failed = true
    continue
  }
  const target = join(outDir, o.file)
  const tmp = target + '.part'
  writeFileSync(tmp, data)
  if (sha256(readFileSync(tmp)) !== o.sha256) throw new Error(`Write verification failed for ${o.file}`)
  renameSync(tmp, target)
  console.log(`✓ ${o.id.padEnd(5)} ${o.file}  ${digest}`)
}
if (failed) {
  console.error('Asset setup failed. No partial files were kept for failed entries.')
  process.exit(1)
}
console.log(`Extracted ${OUTFITS.length} verified VRM files to ${outDir}`)
