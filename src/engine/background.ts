// Background gradients drawn into the 2D canvas behind the transparent 3D canvas.
export const BACKGROUNDS: readonly (readonly [string, string, string])[] = [
  ['#c2baeb', '#ebdbf8', '#fff3fc'],
  ['#a6c4e7', '#d8e8ff', '#f8ffff'],
  ['#ecb6cc', '#fbe2e9', '#fffbef'],
  ['#b9bdc9', '#dddfe8', '#ffffff'],
  ['#26263c', '#35344e', '#69657e'],
  ['#00b140', '#00b140', '#00b140'],
]

const SPARKLES: readonly (readonly [number, number, number, number])[] = [
  [0.156, 0.339, 11, 0.85], [0.176, 0.306, 4, 0.9], [0.805, 0.243, 16, 0.8], [0.841, 0.274, 5, 0.93],
  [0.767, 0.7, 8, 0.86], [0.203, 0.769, 6, 0.67], [0.23, 0.732, 3, 0.9], [0.92, 0.5, 4, 0.6], [0.064, 0.604, 3, 0.85],
]

export function drawBackground(c: HTMLCanvasElement, theme: number): void {
  const ctx = c.getContext('2d')
  if (!ctx) return
  const w = c.width, h = c.height
  const cs = BACKGROUNDS[theme] ?? BACKGROUNDS[0]!
  const grad = ctx.createLinearGradient(0.25 * w, 0, 0.79 * w, h)
  grad.addColorStop(0, cs[0])
  grad.addColorStop(1, cs[1])
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  if (theme === 5) return
  const d = Math.max(w, h)
  const halo = ctx.createRadialGradient(0.47 * w, 0.49 * h, 0, 0.47 * w, 0.49 * h, d * 0.65)
  halo.addColorStop(0, cs[2] + 'ed')
  halo.addColorStop(1, cs[2] + '00')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, w, h)
  if (theme !== 0) return
  ctx.save()
  for (const [x, y, r, o] of SPARKLES) {
    ctx.save()
    ctx.translate(w * x, h * y)
    const a = (Math.min(w, h) / 760) * r
    ctx.scale(a * 0.76, a)
    ctx.fillStyle = 'rgba(255,255,255,' + o + ')'
    ctx.beginPath()
    ctx.moveTo(0, -1)
    for (let j = 0; j < 4; j++) {
      ctx.quadraticCurveTo(0.06, -0.07, 1, 0)
      ctx.rotate(Math.PI / 2)
    }
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}
