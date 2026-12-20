// Broadcast output: the clean program view for OBS (Browser Source) at #/output.
//
// The output is the playback owner of live sessions: what goes on air must carry the speech and
// its lip sync in the same page, and OBS captures a Browser Source's audio directly. The Live
// Studio page is then a muted monitor. Output settings travel in the URL (an OBS source has its
// own storage), so the operator copies the URL from Live Studio once.
import { DEFAULT_LIGHT, type LightSettings } from '../engine/types.ts'
import type { OutputAspect } from '../studio/session.ts'

export interface OutputParams {
  light: LightSettings
  captions: boolean
  /** Frame used before a session supplies its own aspect ratio. */
  aspect: OutputAspect
}

/** Held by the window that owns playback; other output windows in this browser only mirror. */
export const OUTPUT_LOCK = 'rosequartz.output.playback-owner'

/** How often the output looks for an active live session while on standby. */
export const OUTPUT_POLL_MS = 2500

/** A ready response not picked up by any output within this time is reported in Live Studio. */
export const OUTPUT_STALL_MS = 8000

const num = (v: string | undefined, min: number, max: number, d: number): number => {
  const n = Number(v)
  return v !== undefined && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d
}

export function parseOutputParams(hash: string = globalThis.location?.hash ?? ''): OutputParams {
  const q = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '')
  const [theme, brightness, angle] = (q.get('light') ?? '').split(',')
  return {
    light: {
      theme: Math.round(num(theme, 0, 5, DEFAULT_LIGHT.theme)),
      brightness: num(brightness, 30, 160, DEFAULT_LIGHT.brightness),
      angle: num(angle, -140, 140, DEFAULT_LIGHT.angle),
    },
    captions: q.get('captions') !== '0',
    aspect: q.get('aspect') === '16:9' ? '16:9' : '9:16',
  }
}

/** Absolute URL of the output page for these settings (this Studio's origin and path). */
export function outputUrl(p: OutputParams, base: string = globalThis.location?.href ?? ''): string {
  const q = new URLSearchParams()
  q.set('light', [p.light.theme, Math.round(p.light.brightness), Math.round(p.light.angle)].join(','))
  if (!p.captions) q.set('captions', '0')
  if (p.aspect !== '9:16') q.set('aspect', p.aspect)
  return base.replace(/#.*$/, '') + '#/output?' + q.toString()
}

/** Normalize a TikTok username like the backend; returns an operator-facing problem or the name. */
export function checkTikTokUsername(input: string): { username: string; problem: string } {
  const raw = input.trim()
  if (!raw) return { username: '', problem: 'Enter the TikTok username of the account that is live' }
  if (/[/:\s]/.test(raw)) return { username: '', problem: 'Enter the username only, not a link or display name' }
  const username = raw.replace(/^@/, '').toLowerCase()
  if (username.length > 24 || !/^[a-z0-9_](?:[a-z0-9_.]*[a-z0-9_])?$/.test(username))
    return { username: '', problem: 'Usernames use letters, numbers, underscores and dots (up to 24)' }
  return { username, problem: '' }
}
