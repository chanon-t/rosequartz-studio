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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
describe('show composition', () => {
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
