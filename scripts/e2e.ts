// Browser end-to-end checks of the Playground page (#/playground) in local Google Chrome (no browser download, no remote services).
// Runs against the production build via `vite preview` and against the dev server
// (React Strict Mode). Usage: npm run build && npm run test:e2e
// Options: --chrome <path> (or CHROME_PATH), --skip-dev, --offline (also test in-app offline export).
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer, { type Browser, type Page } from 'puppeteer-core'
import { createServer, preview } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const arg = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined)
const chrome =
  arg('--chrome') ||
  process.env.CHROME_PATH ||
  ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync)
if (!chrome) throw new Error('Google Chrome not found. Pass --chrome <path> or set CHROME_PATH.')
if (!existsSync(join(root, 'dist', 'index.html'))) throw new Error('No production build. Run npm run build first.')

let failures = 0
const ok = (cond: unknown, msg: string) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + msg)
  if (!cond) failures++
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Debug = {
  live: number
  loops: number
  canvases: number
  cpu: boolean
  rose: boolean
  frame: string
  influences: Record<string, number>
  label: string
  selected: string | null
}
const state = (page: Page) =>
  page.evaluate((): Debug => {
    const w = window as unknown as { __rosequartz: { viewer: { debugState(): { cpu: boolean; rose: boolean; frame: string; influences: Record<string, number> } }; Viewer: { live: number; loops: number } } }
    const d = w.__rosequartz.viewer.debugState()
    return {
      live: w.__rosequartz.Viewer.live,
      loops: w.__rosequartz.Viewer.loops,
      canvases: document.querySelectorAll('canvas').length,
      cpu: d.cpu,
      rose: d.rose,
      frame: d.frame,
      influences: d.influences,
      label: document.querySelector('#outfitLabel')?.textContent ?? '',
      selected: document.querySelector('#cards .card.on')?.getAttribute('data-key') ?? null,
    }
  })
const ready = async (page: Page) => {
  await page.waitForFunction(() => (document.querySelector('#loading') as HTMLElement | null)?.hidden === true, { timeout: 120_000 })
  await sleep(400)
}
const click = (page: Page, sel: string) => page.evaluate((s) => (document.querySelector(s) as HTMLElement).click(), sel)
const setRange = (page: Page, label: string, value: number) =>
  page.evaluate(
    (label, value) => {
      const input = [...document.querySelectorAll<HTMLInputElement>('input[type=range]')].find((i) => i.getAttribute('aria-label') === label)!
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(value))
      input.dispatchEvent(new Event('input', { bubbles: true }))
    },
    label,
    value,
  )
const wear = async (page: Page, name: string) => {
  await click(page, '#outfit')
  await page.evaluate((n) => [...document.querySelectorAll<HTMLElement>('#wardrobe button')].find((b) => b.textContent?.trim() === n)!.click(), name)
  await ready(page)
}
const near = (a: number | undefined, b: number) => Math.abs((a ?? 0) - b) < 1e-6

async function open(browser: Browser, url: string, requests: string[] = []) {
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e instanceof Error ? e.message : String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('request', (r) => requests.push(r.url()))
  await page.setViewport({ width: 1440, height: 900 })
  await page.goto(url)
  await ready(page)
  await setRange(page, 'Transition', 0)
  return { page, errors }
}

async function productionChecks(browser: Browser, base: string) {
  console.log('Production build (vite preview): ' + base)
  const requests: string[] = []
  const { page, errors } = await open(browser, base + '?debug=1#/playground', requests)
  let s = await state(page)
  ok(!s.cpu, 'WebGL 2 renderer active')
  ok(s.canvases === 2 && s.live === 1 && s.loops === 1, `one viewer, one 3D canvas, one render loop (canvases=${s.canvases} live=${s.live} loops=${s.loops})`)
  ok(s.label === 'Sweet Poison' && s.frame === 'bust' && s.selected === 'neutral', 'starts in Sweet Poison, Lavender Hour desk camera, Neutral')
  const vrms = () => requests.filter((u) => u.endsWith('.vrm')).map((u) => decodeURIComponent(u.split('/').pop()!))
  ok(vrms().length === 1 && vrms()[0] === 'RoseQuartz-SweetPoison-v1.1B-Smile.vrm', 'only the selected model is fetched at start')
  ok((await page.$$('#cards .card')).length === 6, 'six expression cards')
  await page.evaluate(() => {
    const s = document.querySelector('#set') as HTMLSelectElement
    s.value = 'studio'
    s.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await sleep(200)
  ok((await page.$$('#cards .card')).length === 9, 'nine Studio mixes')
  await page.evaluate(() => {
    const s = document.querySelector('#set') as HTMLSelectElement
    s.value = 'vrm'
    s.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await click(page, '#tabs [data-panel=morphs]')
  await sleep(200)
  ok((await page.$eval('#num', (e) => e.textContent)) === '57 / 57', 'Morphs panel lists 57 morph targets')
  await click(page, '#tabs [data-panel=presets]')

  // Happy opening.
  await click(page, '#cards [data-key=happy]')
  await sleep(150)
  s = await state(page)
  ok(near(s.influences.Fcl_ALL_Joy, 1) && near(s.influences.Fcl_MTH_Fun, 0), 'Happy 100%: approved open smile (Fcl_ALL_Joy)')
  await setRange(page, 'Smile opening', 0.5)
  await sleep(150)
  s = await state(page)
  ok(near(s.influences.Fcl_MTH_Joy, 0.5) && near(s.influences.Fcl_MTH_Fun, 0.5) && near(s.influences.Fcl_EYE_Joy, 1) && near(s.influences.Fcl_BRW_Joy, 1), 'Happy 50%: mouth crossfade, eyes and brows full')
  await setRange(page, 'Smile opening', 0)
  await sleep(150)
  s = await state(page)
  ok(near(s.influences.Fcl_MTH_Joy, 0) && near(s.influences.Fcl_MTH_Fun, 1) && near(s.influences.Fcl_EYE_Joy, 1), 'Happy 0%: mouth closed, smiling eyes remain')
  await setRange(page, 'Smile opening', 1)
  await setRange(page, 'Both eyes', 1)
  await sleep(150)
  s = await state(page)
  ok(near(s.influences.Fcl_EYE_Close, 1) && near(s.influences.Fcl_EYE_Joy_L, 0) && near(s.influences.Fcl_EYE_Joy, 0), 'manual blink over Happy closes the eyes')
  await setRange(page, 'Both eyes', 0)

  // Outfit switching while holding Relaxed.
  await click(page, '#cards [data-key=relaxed]')
  await setRange(page, 'Intensity', 0.8)
  await sleep(150)
  for (const name of ['Maid', 'Original', 'Sweet Poison']) {
    await wear(page, name)
    s = await state(page)
    ok(
      s.label === name && s.selected === 'relaxed' && near(s.influences.Fcl_ALL_Fun, 0.8) && s.canvases === 2 && s.loops === 1 && s.live === 1,
      `→ ${name}: Relaxed kept at 80% (Fcl_ALL_Fun=${s.influences.Fcl_ALL_Fun?.toFixed(3)}), canvases=${s.canvases}, loops=${s.loops}`,
    )
  }
  ok(new Set(vrms()).size === 3, 'each outfit fetched on demand')

  // Saved presets: save, persist across reload, export JSON.
  await page.evaluate(() => localStorage.removeItem('rosequartz.lab.v1.rose'))
  await click(page, '#save')
  await page.waitForSelector('#modal[open] input')
  await page.type('#modal input', 'E2E Relaxed')
  await click(page, '#modal button[type=submit]')
  await sleep(300)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('rosequartz.lab.v1.rose') || '[]'))
  ok(stored.length === 1 && stored[0].name === 'E2E Relaxed' && near(stored[0].weights.Fcl_ALL_Fun, 1) && near(stored[0].intensity, 0.8), 'preset saved to rosequartz.lab.v1.rose')
  await page.reload()
  await ready(page)
  await click(page, '#tabs [data-panel=saved]')
  await sleep(300)
  ok((await page.$$eval('#collection .item', (e) => e.length)) === 1, 'saved preset survives reload')
  const dl = mkdtempSync(join(tmpdir(), 'rq-e2e-'))
  const cdp = await page.createCDPSession()
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl })
  await click(page, '#export')
  for (let i = 0; i < 50 && !readdirSync(dl).includes('RoseQuartz-Presets.json'); i++) await sleep(100)
  const exported = JSON.parse(readFileSync(join(dl, 'RoseQuartz-Presets.json'), 'utf8'))
  ok(exported.format === 'rosequartz.expression-lab' && exported.version === 1 && exported.presets[0].name === 'E2E Relaxed', 'export JSON v1')
  await page.evaluate(() => localStorage.removeItem('rosequartz.lab.v1.rose'))

  if (args.includes('--offline')) {
    await click(page, '#help')
    await page.waitForSelector('#modal[open]')
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#modal button')].find((b) => b.textContent?.includes('Download offline HTML'))!.click())
    const file = join(dl, 'RoseQuartz-Playground-Smile.html')
    for (let i = 0; i < 600 && !(existsSync(file) && statSync(file).size > 1e7 && !readdirSync(dl).some((f) => f.endsWith('.crdownload'))); i++) await sleep(200)
    ok(existsSync(file) && statSync(file).size > 1e7, 'in-app offline HTML export downloaded')
    if (existsSync(file)) {
      const off = await open(browser, 'file://' + file)
      const offReq: string[] = []
      off.page.on('request', (r) => offReq.push(r.url()))
      await click(off.page, '#cards [data-key=happy]')
      ok((await off.page.$eval('#outfitLabel', (e) => e.textContent)) === 'Sweet Poison' && off.errors.length === 0, 'exported offline HTML opens from disk')
      await off.page.close()
    }
  }
  rmSync(dl, { recursive: true, force: true })

  const origin = new URL(base).origin
  const foreign = requests.filter((u) => !u.startsWith(origin) && !/^(data|blob):/.test(u))
  ok(foreign.length === 0, 'no network requests outside the local server' + (foreign.length ? ': ' + foreign.join(', ') : ''))
  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await page.close()

  // CPU fallback.
  const cpu = await open(browser, base + '?debug=1&renderer=cpu#/playground')
  s = await state(cpu.page)
  ok(s.cpu && s.canvases === 2 && s.label === 'Sweet Poison', 'CPU fallback renders without WebGL 2')
  await cpu.page.close()

  // Narrow layout: controls within the viewport.
  const narrow = await browser.newPage()
  await narrow.setViewport({ width: 390, height: 844 })
  await narrow.goto(base + '#/playground')
  await ready(narrow)
  const clipped = await narrow.evaluate(() =>
    ['#outfit', '#light', '#full', '.dock', '#compare', '#save', '#open', '#shot'].filter((sel) => {
      const r = document.querySelector(sel)!.getBoundingClientRect()
      return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight
    }),
  )
  ok(clipped.length === 0, 'narrow 390×844 layout: no clipped controls' + (clipped.length ? ' (' + clipped.join(', ') + ')' : ''))
  await narrow.close()
}

async function devChecks(browser: Browser, base: string) {
  console.log('Dev server (React Strict Mode): ' + base)
  const { page, errors } = await open(browser, base + '?debug=1#/playground')
  let s = await state(page)
  ok(s.canvases === 2 && s.live === 1 && s.loops === 1, `Strict Mode double mount leaves one viewer/loop (canvases=${s.canvases} live=${s.live} loops=${s.loops})`)
  await click(page, '#cards [data-key=relaxed]')
  await wear(page, 'Maid')
  await wear(page, 'Sweet Poison')
  s = await state(page)
  ok(s.canvases === 2 && s.loops === 1 && near(s.influences.Fcl_ALL_Fun, 1), 'switching in dev keeps one loop and the expression')
  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''))
  await page.close()
}

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--ignore-gpu-blocklist', '--allow-file-access-from-files'] })
const server = await preview({ root, configFile: join(root, 'vite.config.ts'), preview: { port: 4317, strictPort: false }, logLevel: 'warn' })
try {
  await productionChecks(browser, server.resolvedUrls!.local[0]!)
  if (!args.includes('--skip-dev')) {
    const dev = await createServer({ root, configFile: join(root, 'vite.config.ts'), server: { port: 5317, strictPort: false }, logLevel: 'warn' })
    await dev.listen()
    try {
      await devChecks(browser, dev.resolvedUrls!.local[0]!)
    } finally {
      await dev.close()
    }
  }
} finally {
  await server.close()
  await browser.close()
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll browser checks passed')
process.exit(failures ? 1 : 0)
