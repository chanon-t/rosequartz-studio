// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShowState } from '../src/api/types.ts'
import { ShowComposition } from '../src/shows/ShowComposition.tsx'
import { assetBytes } from '../src/assets/registry.ts'

vi.mock('../src/runtime/RuntimeContext.tsx', () => ({
  RuntimeSlot: ({ placement }: { placement: unknown }) => <div data-placement={JSON.stringify(placement)} />,
}))
vi.mock('../src/assets/registry.ts', () => ({
  assetKey: (r: { assetId: string; version: string }) => r.assetId + '@' + r.version,
  assetBytes: vi.fn(async () => new Uint8Array([0x89, 0x50]).buffer),
}))
const show: ShowState = {
  template: 'podcast', layout: 'framed', title: 'จดหมายที่มาช้าไปสิบปี', topic: 'บทที่หนึ่ง',
  imageRef: { assetId: 'letter', version: '1' }, imageDescription: 'A letter', total: 2,
  index: 0, completed: 0, revision: 1, paused: false, finished: false,
}
let urlCount = 0
const create = vi.fn(() => 'blob:test-' + ++urlCount)
const revoke = vi.fn()
beforeEach(() => {
  urlCount = 0
  create.mockClear()
  revoke.mockClear()
  vi.mocked(assetBytes).mockClear()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }))
  vi.stubGlobal('Image', class { src = ''; decode = async () => {} })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
describe('show composition', () => {
  it('promotes the episode name above a separate format label in portrait output', () => {
    const story = { ...show, layout: 'fullscreen' as const, imageRef: undefined, title: show.title + ' · Storytelling' }
    const { container, rerender } = render(<ShowComposition show={story} aspect="9:16" />)
    expect(container.querySelector('.showTopic strong')?.textContent).toBe(show.title)
    expect(container.querySelector('.storyFormat')?.textContent).toBe('Storytelling')
    rerender(<ShowComposition show={{ ...story, title: show.title }} aspect="9:16" />)
    expect(container.querySelector('.storyFormat')).toBeNull()
    expect(container.querySelector('.showTopic strong')?.textContent).toBe(show.title)
  })
  it('uses one illustration URL for both layers and a non-clipping avatar slot', async () => {
    const { container, getAllByText, queryByText, unmount } = render(<ShowComposition show={show} aspect="9:16" />)
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(2))
    expect(create).toHaveBeenCalledTimes(1)
    expect(assetBytes).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.showBackdrop img')?.getAttribute('src')).toBe(container.querySelector('.showImage img')?.getAttribute('src'))
    expect(container.querySelector('.showAvatar')?.getAttribute('style')).toBeNull()
    expect(getAllByText(show.title)).toHaveLength(1)
    expect(queryByText(show.topic!)).toBeNull()
    unmount()
    expect(revoke).toHaveBeenCalledWith('blob:test-1')
  })
  it('keeps the last image until the next asset is loaded, then releases it after the transition', async () => {
    const { container, rerender } = render(<ShowComposition show={show} aspect="9:16" />)
    await waitFor(() => expect(container.querySelectorAll('.showImage img')).toHaveLength(1))
    let finish!: (value: ArrayBuffer) => void
    vi.mocked(assetBytes).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    rerender(<ShowComposition show={{ ...show, imageRef: { assetId: 'next', version: '1' } }} aspect="9:16" />)
    expect(container.querySelector('.showImage img')?.getAttribute('src')).toBe('blob:test-1')
    await act(async () => finish(new Uint8Array([0x89, 0x50]).buffer))
    expect(container.querySelectorAll('.showImage img')).toHaveLength(2)
    expect(revoke).not.toHaveBeenCalledWith('blob:test-1')
    await waitFor(() => expect(container.querySelectorAll('.showImage img')).toHaveLength(1))
    expect(container.querySelector('.showImage img')?.getAttribute('src')).toBe('blob:test-2')
    expect(revoke).toHaveBeenCalledWith('blob:test-1')
  })
  it('removes the backdrop in full-screen mode and clears the gate for classic', async () => {
    const { container, rerender } = render(<ShowComposition show={{ ...show, layout: 'fullscreen' }} aspect="16:9" />)
    await waitFor(() => expect(container.querySelectorAll('img')).toHaveLength(1))
    expect(container.querySelector('.showBackdrop')).toBeNull()
    rerender(<ShowComposition aspect="16:9" />)
    expect(container.querySelector('[data-placement]')?.getAttribute('data-placement')).toBe('null')
    expect(container.querySelector('.showTopic')).toBeNull()
  })
})

describe('portrait podcast captions', () => {
  const portrait = { ...show, imageRef: undefined, layout: 'fullscreen' as const }
  const narration = {
    purpose: 'narration', responseId: 'first', subtitle: 'สิบปีก่อน... วันนี้เป็นไงบ้างคะ?',
    stage: 'playing', mode: 'audio', intent: 'talking', emotion: 'happy', role: 'owner', performed: 1,
    audio: { playing: true, time: 0, duration: 8 },
  } as const

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      measureText: (s: string) => ({ width: s.length * 30 }),
    } as CanvasRenderingContext2D)
  })

  it('only moves with local audio, clears at end and stops polling on unmount', () => {
    const player = { ...narration.audio, time: 0, playing: true }
    const { container, unmount } = render(
      <ShowComposition aspect="9:16" show={portrait} playback={narration} player={player} />,
    )
    const lines = () => Array.from(container.querySelectorAll('.narrationSubtitle text'), (n) => n.textContent)
    expect(lines()).toEqual(['สิบปีก่อน...'])
    act(() => vi.advanceTimersByTime(7000))
    expect(lines()).toEqual(['สิบปีก่อน...'])
    player.time = 7
    act(() => vi.advanceTimersByTime(100))
    expect(lines()).toEqual(['วันนี้เป็นไงบ้างคะ?'])
    player.playing = false
    act(() => vi.advanceTimersByTime(100))
    expect(lines()).toEqual([])
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('excludes classic, framed, landscape, replies, loading audio and disabled subtitles', () => {
    const props = { show: portrait, aspect: '9:16', playback: narration, player: narration.audio } as const
    const { container, rerender } = render(<ShowComposition {...props} />)
    expect(container.querySelector('.narrationSubtitle')).not.toBeNull()
    for (const override of [
      { show: undefined }, { show: { ...show, imageRef: undefined } }, { aspect: '16:9' },
      { playback: { ...narration, purpose: undefined } }, { playback: { ...narration, stage: 'loading' } },
      { playback: undefined },
    ] as const) {
      rerender(<ShowComposition {...props} {...override} />)
      expect(container.querySelector('.narrationSubtitle')).toBeNull()
    }
  })
})
