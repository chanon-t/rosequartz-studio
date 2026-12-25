import { describe, expect, it } from 'vitest'
import { subtitleAt, subtitleCues } from '../src/shows/subtitles.ts'
import { sanitizeSession } from '../src/studio/session.ts'

const measure = (s: string) => s.replace(/\p{M}/gu, '').length

describe('single-line narration cues', () => {
  it('prefers Thai phrases and measures the full line including punctuation', () => {
    const phrases = ['สิบปีก่อน', 'มะลิอายุสิบแปด', 'อยากไปเรียนวาดภาพ', 'ที่กรุงเทพฯ']
    const cues = subtitleCues(phrases.join(' '), measure, 17)
    expect(cues.map((c) => c.text)).toEqual(phrases)
    expect(cues.every((c) => measure(c.text) <= 17)).toBe(true)
    expect(cues.at(-1)?.until).toBe(1)
  })

  it('finishes a greeting before wrapping the longer Thai phrase that follows', () => {
    const cues = subtitleCues('สวัสดีค่ะ ถ้าจดหมายฉบับหนึ่งมาถึงคุณช้าไปสิบปี...', measure, 22)
    expect(cues.map((c) => c.text)).toEqual(['สวัสดีค่ะ', 'ถ้าจดหมายฉบับหนึ่ง', 'มาถึงคุณช้าไปสิบปี...'])
  })

  it('balances unspaced Thai, respects word boundaries and keeps closing marks attached', () => {
    const text = 'จดหมายที่มาช้าไปสิบปี วันนี้เขาเปิดร้านเล็ก ๆ แล้วค่ะ!'
    const cues = subtitleCues(text, measure, 12)
    const lines = cues.map((c) => c.text)
    expect(lines.join('').replaceAll(' ', '')).toBe(text.replaceAll(' ', ''))
    expect(lines.some((line) => line.includes('จดหมาย'))).toBe(true)
    expect(lines.some((line) => line.includes('เล็ก ๆ'))).toBe(true)
    expect(lines.every((line) => measure(line) <= 12 && !/^[ๆฯ!]/u.test(line))).toBe(true)
  })

  it('wraps an oversized token at graphemes without dropping vowels or combining marks', () => {
    const text = 'a\u0301'.repeat(13)
    const cues = subtitleCues(text, measure, 5)
    expect(cues.map((c) => c.text).join('')).toBe(text)
    expect(cues.every((c) => /^(a\u0301){1,5}$/u.test(c.text))).toBe(true)
  })

  it('uses relative timing for each clip, including seeks and pauses in speech', () => {
    const cues = subtitleCues('รอก่อน... เปิดจดหมายกันไหมคะ?', measure, 50)
    expect(cues).toHaveLength(2)
    const boundary = cues[0]!.until
    expect(boundary).toBeLessThan(0.5)
    expect(subtitleAt(cues, boundary * 10, 10)).toBe(cues[1]!.text)
    expect(subtitleAt(cues, 0, 10)).toBe(cues[0]!.text)
    expect(subtitleAt(cues, 0, NaN)).toBe('')
    expect(subtitleAt(cues, 1, 0)).toBe('')
    expect(subtitleAt(cues, 10, 10)).toBe('')
    expect(subtitleCues('  ', measure, 20)).toEqual([])
    expect(subtitleCues('เสียง', measure, 0)).toEqual([])
  })

  it('enables captions on older saved setups and remembers an explicit opt-out', () => {
    expect(sanitizeSession({}).podcastCaptions).toBe(true)
    expect(sanitizeSession({ podcastCaptions: false }).podcastCaptions).toBe(false)
  })
})
