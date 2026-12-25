import { describe, expect, it, vi } from 'vitest'
import type { PreparedEpisode } from '../src/api/types.ts'
import type { LiveRuntime } from '../src/live/createLiveRuntime.ts'
import { ResponsePlayback } from '../src/live/responsePlayback.ts'
import { storyFrame, storyTake } from '../src/shows/storyPlayback.ts'

const episode: PreparedEpisode = {
  _id: 'ep', storyId: 'story', characterId: 'host', fingerprint: 'voice', title: 'Before sunrise', ready: true, total: 2,
  voice: { id: 'voice', name: 'Voice', provider: 'gemini', model: 'sample', voiceId: 'voice' },
  segments: [
    { id: 'a', text: 'Intro', topic: 'Dawn', intent: 'greeting', gesture: 'gentleLean',
      imageRef: { assetId: 'dawn', version: 'v1' }, audio: { url: '/one', mimeType: 'audio/wav', bytes: 10 } },
    { id: 'b', text: 'End', topic: 'Day', emotion: 'sad',
      imageRef: { assetId: 'day', version: 'v1' }, audio: { url: '/two', mimeType: 'audio/wav', bytes: 10 } },
  ],
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

function setup(from = 0) {
  const player = {
    playing: false, ended: false, time: 0, duration: 1,
    async load() { this.ended = false; this.playing = true },
    stop() { this.playing = false }, setLoop() {},
  }
  const run = vi.fn()
  const audio = vi.fn(async (_: string, _signal: AbortSignal) => new Blob(['data']))
  const finish = vi.fn()
  const fail = vi.fn()
  let tick = () => {}
  const live: Pick<LiveRuntime, 'playback'> = {
    playback(ports) {
      const playback = new ResponsePlayback({
        ...ports, player, behavior: { run, subscribe: () => () => {} }, clock: () => 0, error: () => {},
      }, { tickMs: 0 })
      tick = () => playback.tick()
      return playback
    },
  }
  const take = storyTake(live, episode, from, { audio, finish, fail, change: () => {} })
  take.play()
  return { player, run, audio, finish, fail, tick: () => tick(), dispose: take.dispose }
}

describe('story-only playback', () => {
  it('presents the matching topic and prefetches the next illustration', () => {
    expect(storyFrame(episode, 'fullscreen', 0)).toMatchObject({
      topic: 'Dawn', imageRef: episode.segments[0]?.imageRef, nextImageRef: episode.segments[1]?.imageRef,
    })
    expect(storyFrame(episode, 'framed', 1)?.nextImageRef).toBeUndefined()
  })
  it('plays cues once, advances only on natural end and keeps the last frame', async () => {
    const h = setup()
    await flush()
    expect(h.audio.mock.calls.map(([url]) => url)).toEqual(['/one', '/two'])
    expect(h.run).toHaveBeenCalledWith({ narration: true, speak: true, intent: 'greeting', emotion: 'happy', gesture: 'gentleLean' })
    h.tick()
    expect(h.run).toHaveBeenCalledTimes(1)
    h.player.ended = true
    h.tick()
    await flush()
    expect(h.run).toHaveBeenLastCalledWith(expect.objectContaining({ intent: 'talking', emotion: 'sad' }))
    expect(h.finish).not.toHaveBeenCalled()
    h.player.ended = true
    h.tick()
    await flush()
    expect(h.finish).toHaveBeenCalledOnce()
    expect(h.audio).toHaveBeenCalledTimes(2)
    h.dispose()
  })
  it('stops on interrupted audio and can restart at a specific segment', async () => {
    const h = setup()
    await flush()
    h.tick()
    h.player.playing = false
    h.tick()
    await flush()
    expect(h.fail).toHaveBeenCalledOnce()
    expect(h.finish).not.toHaveBeenCalled()
    expect(h.run).not.toHaveBeenCalledWith(expect.objectContaining({ emotion: 'sad' }))
    h.dispose()
    const retry = setup(1)
    await flush()
    expect(retry.audio.mock.calls.map(([url]) => url)).toEqual(['/two'])
    retry.dispose()
  })
  it('aborts prefetch and cancels pending completion when the window closes', async () => {
    const h = setup(1)
    await flush()
    h.player.ended = true
    h.tick()
    h.dispose()
    await flush()
    expect(h.audio.mock.calls[0]?.[1].aborted).toBe(true)
    expect(h.finish).not.toHaveBeenCalled()
  })
})
