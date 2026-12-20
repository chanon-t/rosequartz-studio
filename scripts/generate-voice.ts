// Renders Airina's voice for every fixed-text mock speech line (offline, once).
//
//   STUDIO_TTS_TOKEN=… npm run voice            # only missing lines
//   STUDIO_TTS_TOKEN=… npm run voice -- --force # re-render everything
//
// Writes public/voice/airina/<hash>.wav plus manifest.json (both git-ignored). The app pairs
// a library line with audio when its text matches a manifest entry exactly. The style tag is
// sent to the TTS only; subtitles show the plain line. The token is read from the environment
// and never written anywhere. The web app itself never calls the TTS service.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SAMPLE_LINES } from '../src/data/live/speech.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'public', 'voice', 'airina')
const manifestPath = join(outDir, 'manifest.json')

const URL_ = process.env.STUDIO_TTS_URL ?? 'https://studio-tts-804519075008.asia-southeast3.run.app/v1/tts'
const TOKEN = process.env.STUDIO_TTS_TOKEN
const MODEL = process.env.STUDIO_TTS_MODEL ?? 'paxa-tts-flash-v2'
const VOICE = process.env.STUDIO_TTS_VOICE ?? 'cookie'
/** Delivery style prefix for every line. */
const STYLE = '[น่ารักสดใส]'
const force = process.argv.includes('--force')

interface Entry { text: string; file: string; duration: number; style: string; voice: string; model: string }
interface Manifest { version: 1; lines: Entry[] }

if (!TOKEN) {
  console.error('Set STUDIO_TTS_TOKEN (the TTS bearer token) in the environment.')
  process.exit(1)
}

const fixed = [...new Set(Object.values(SAMPLE_LINES).flat().filter((t) => !/\{(name|gift|count)\}/.test(t)))]
const old: Manifest = existsSync(manifestPath) ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest) : { version: 1, lines: [] }
const fileFor = (text: string) => createHash('sha1').update(STYLE + '|' + VOICE + '|' + text).digest('hex').slice(0, 16) + '.wav'

/** Duration of a PCM WAV from its header and data chunk. */
function wavDuration(b: Buffer): number {
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw Error('Not a WAV file')
  let off = 12, byteRate = 0
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4)
    if (id === 'fmt ') byteRate = b.readUInt32LE(off + 16)
    if (id === 'data') return byteRate ? Math.min(size, b.length - off - 8) / byteRate : 0
    off += 8 + size + (size & 1)
  }
  return 0
}

async function render(text: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, voice: VOICE, text: `${STYLE} ${text}` }),
    })
    if (res.ok && (res.headers.get('content-type') ?? '').includes('audio')) return Buffer.from(await res.arrayBuffer())
    const detail = `${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`
    // Rate limits (429/503) get a longer, growing back-off.
    const limited = res.status === 429 || res.status === 503
    if (attempt >= (limited ? 6 : 3) || res.status === 401 || res.status === 403) throw Error(detail)
    await new Promise((r) => setTimeout(r, (limited ? 5000 : 800) * attempt))
  }
}

mkdirSync(outDir, { recursive: true })
const lines: Entry[] = []
let made = 0, failed = 0
const queue = [...fixed]
await Promise.all(
  // One request at a time: the provider rate-limits bursts.
  Array.from({ length: 1 }, async () => {
    for (let text = queue.shift(); text !== undefined; text = queue.shift()) {
      const file = fileFor(text)
      const prev = old.lines.find((l) => l.text === text && l.file === file)
      if (prev && !force && existsSync(join(outDir, file))) {
        lines.push(prev)
        continue
      }
      try {
        const wav = await render(text)
        writeFileSync(join(outDir, file), wav)
        lines.push({ text, file, duration: Number(wavDuration(wav).toFixed(2)), style: STYLE, voice: VOICE, model: MODEL })
        made++
        console.log(`  ✓ ${text}`)
        await new Promise((r) => setTimeout(r, 1200))
      } catch (e) {
        failed++
        console.error(`  ✗ ${text}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
  }),
)
lines.sort((a, b) => fixed.indexOf(a.text) - fixed.indexOf(b.text))
writeFileSync(manifestPath, JSON.stringify({ version: 1, lines } satisfies Manifest, null, 2) + '\n')
console.log(`${lines.length}/${fixed.length} lines voiced (${made} new, ${failed} failed) → public/voice/airina/`)
if (failed) process.exit(1)
