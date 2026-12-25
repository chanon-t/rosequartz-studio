import type { PlayableResponse, PodcastLayout, PreparedEpisode, PreparedSegment, ShowState } from '../api/types.ts'
import { BEHAVIOR_PRESETS } from '../engine/behavior/BehaviorController.ts'
import type { LiveRuntime } from '../live/createLiveRuntime.ts'
import type { PlaybackStatus } from '../live/responsePlayback.ts'

export function storyFrame(episode: PreparedEpisode, layout: PodcastLayout, index: number): ShowState | undefined {
  const s = episode.segments[index]
  if (!s) return undefined
  return {
    template: 'podcast', layout, title: episode.title, topic: s.topic, imageRef: s.imageRef,
    imageDescription: s.imageDescription, nextImageRef: episode.segments[index + 1]?.imageRef,
    index, completed: index, total: episode.segments.length, revision: index, paused: false, finished: false,
  }
}

function clip(episode: PreparedEpisode, s: PreparedSegment): PlayableResponse {
  const intent = s.intent ?? 'talking'
  const emotion = s.emotion ?? BEHAVIOR_PRESETS[intent].emotion
  return {
    _id: s.id, sessionId: episode._id, purpose: 'narration', mode: 'speak', status: 'ready',
    text: s.text, audio: s.audio, intent, emotion, createdAt: new Date().toISOString(),
    behavior: { intent, emotion, speak: true, gesture: s.gesture },
  }
}

interface StoryPorts {
  audio(url: string, signal: AbortSignal): Promise<Blob>
  change(index: number, status: PlaybackStatus): void
  finish(): void
  fail(message: string): void
}

/** One recording take. The existing performer handles gestures, lip sync and the media clock.
 * All acknowledgements stay in this window. Only the current and next audio are buffered. */
export function storyTake(live: Pick<LiveRuntime, 'playback'>, episode: PreparedEpisode, from: number, ports: StoryPorts) {
  const abort = new AbortController()
  let index = from
  const buffer = (i: number) => {
    const url = episode.segments[i]?.audio?.url
    if (!url) return null
    // A speculative failure is retried on demand when this segment actually starts.
    return { url, data: ports.audio(url, abort.signal).catch(() => null) }
  }
  let ahead = buffer(index)
  const playback = live.playback({
    async fetchAudio(url, signal) {
      const cached = ahead?.url === url ? ahead.data : null
      ahead = buffer(index + 1)
      const data = await cached
      signal.throwIfAborted()
      return data ?? ports.audio(url, signal)
    },
    changed() {
      if (!abort.signal.aborted) ports.change(index, playback.status())
    },
    async ack(id, status, reason) {
      if (abort.signal.aborted || id !== episode.segments[index]?.id) return
      if (status === 'failed') {
        ports.fail(reason === 'playback_not_started' ? 'Enable audio to play the story.' : 'This segment could not play.')
      } else if (status === 'completed') {
        if (index + 1 === episode.segments.length) ports.finish()
        else {
          index++
          offer()
        }
      }
    },
  })
  function offer() {
    if (abort.signal.aborted) return
    const segment = episode.segments[index]
    if (!segment?.audio) return ports.fail('Missing prepared audio for this segment.')
    playback.offer(clip(episode, segment))
  }
  return {
    play: offer,
    dispose() {
      abort.abort()
      playback.dispose()
    },
  }
}
