import { useEffect, useState } from 'react'
import type { AudioPlayer } from '../engine/audio/AudioPlayer.ts'
import { subtitleAt, subtitleCues } from './subtitles.ts'

export type NarrationClock = Pick<AudioPlayer, 'playing' | 'time' | 'duration'>

// The same 1080-unit typography and line breaks at all preview and output sizes.
const WIDTH = 1080
const SIZE = 68
const STROKE = 10
const FAMILY = '"Noto Sans Thai", sans-serif'
const FONT = '700 ' + SIZE + 'px ' + FAMILY
const MAX_WIDTH = WIDTH * 0.82 - STROKE - 8

export function NarrationSubtitle({ text, player }: { text: string; player: NarrationClock }) {
  const [line, setLine] = useState('')
  useEffect(() => {
    let disposed = false
    let timer: number | undefined
    const start = () => {
      if (disposed) return
      const ctx = document.createElement('canvas').getContext('2d')
      if (!ctx) return
      ctx.font = FONT
      const cues = subtitleCues(text, (s) => ctx.measureText(s).width, MAX_WIDTH)
      // Read the actual media clock. SSE and the operator's UI update too
      // infrequently for phrases, and elapsed wall time drifts on buffering.
      const update = () => setLine(player.playing ? subtitleAt(cues, player.time, player.duration) : '')
      update()
      timer = window.setInterval(update, 75)
    }
    if (document.fonts) void document.fonts.load(FONT, text).then(start, start)
    else start()
    return () => {
      disposed = true
      window.clearInterval(timer)
    }
  }, [text, player])

  if (!line) return null
  return (
    <svg className="narrationSubtitle" viewBox="0 0 1080 132" lang="th">
      <text x="540" y="89" textAnchor="middle" fontFamily={FAMILY} fontWeight="700" fontSize={SIZE}
        fill="white" stroke="#38234F" strokeWidth={STROKE} strokeLinejoin="round" paintOrder="stroke fill">
        {line}
      </text>
    </svg>
  )
}
