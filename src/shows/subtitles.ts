// Cues are fractions of one prepared segment. Reusing the episode or seeking
// the audio doesn't require a new timeline, word timestamps or a backend change.
export interface SubtitleCue {
  text: string
  until: number
}

// Some older embedded browsers lack Intl.Segmenter. Keep combining marks
// with their base even when we can't use the Thai word dictionary.
const words = Intl.Segmenter && new Intl.Segmenter('th', { granularity: 'word' })
const graphemes = Intl.Segmenter && new Intl.Segmenter('th', { granularity: 'grapheme' })
function split(text: string, segmenter: Intl.Segmenter | undefined): string[] {
  if (!segmenter) return text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? []
  return Array.from(segmenter.segment(text), (part) => part.segment)
}

const stop = /[.!?…。！？]["'”’)]*$/u
const closing = /^[\s.,;:!?…ๆฯ。！？、”’%)\]}]/u
const opening = /[“‘([{]$/u

/** Keep whitespace and punctuation attached. Only split inside a word if the
 * entire word can't fit on an empty line (e.g. a long URL). */
function tokens(text: string, fits: (s: string) => boolean): string[] {
  const units: string[] = []
  for (const segment of split(text.trim().replace(/\s+/gu, ' '), words)) {
    const last = units.at(-1)
    if (last && (closing.test(segment) || opening.test(last))) units[units.length - 1] += segment
    else units.push(segment)
  }
  return units.flatMap((unit) => fits(unit.trimEnd())
    ? [unit]
    : split(unit, graphemes))
}

// Estimate speaking time from readable characters and pauses, not UTF-16 length.
// A Thai character with a tone mark should not take twice as long to say.
function weight(text: string): number {
  let total = 0
  for (const segment of split(text.replace(/\.{2,}/gu, '…'), graphemes)) {
    total += stop.test(segment) ? 4 : /[,;:]/u.test(segment) ? 2 : segment === ' ' ? 0.65 : 1
  }
  return Math.max(4, total)
}

/** Balance the whole segment so a greedy break won't strand one short word
 * at the end. Prefer Thai phrase spaces and punctuation over mid-phrase cuts. */
export function subtitleCues(text: string, measure: (s: string) => number, maxWidth: number): SubtitleCue[] {
  if (!text.trim() || !Number.isFinite(maxWidth) || maxWidth <= 0) return []
  const units = tokens(text, (s) => measure(s) <= maxWidth)
  const n = units.length
  const costs = new Float64Array(n + 1)
  const next = new Uint32Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let line = ''
    let crossedPhrase = false
    costs[i] = Infinity
    next[i] = i + 1
    for (let j = i; j < n; j++) {
      line += units[j]!
      const label = line.trimEnd()
      const fill = measure(label) / maxWidth
      if (fill > 1 && j > i) break
      const end = j === n - 1 || stop.test(label)
      const phrase = /[,;:]$/u.test(label) || (line.endsWith(' ') && /\p{Script=Thai}/u.test(label))
      const penalty = end || phrase ? 0 : crossedPhrase ? 2 : 1
      const cost = 0.35 + 2.8 * (fill - 0.68) ** 2 + penalty + costs[j + 1]!
      if (cost < costs[i]!) {
        costs[i] = cost
        next[i] = j + 1
      }
      if (end) break
      // If this line already holds a readable phrase, avoid borrowing just
      // the first few words of the next one to fill the remaining space.
      if (phrase && fill >= 0.25) crossedPhrase = true
    }
  }

  const cues: SubtitleCue[] = []
  let total = 0
  for (let i = 0; i < n; i = next[i]!) {
    const line = units.slice(i, next[i]).join('').trim()
    if (!line) continue
    total += weight(line)
    cues.push({ text: line, until: total })
  }
  for (const cue of cues) cue.until /= total
  return cues
}

export function subtitleAt(cues: readonly SubtitleCue[], time: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0 || time < 0 || time >= duration) return ''
  return cues.find((cue) => time < cue.until * duration)?.text ?? ''
}
