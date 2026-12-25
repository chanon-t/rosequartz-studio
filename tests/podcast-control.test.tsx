// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '../src/api/client.ts'
import type { ShowState } from '../src/api/types.ts'
import { PodcastControl } from '../src/shows/PodcastSetup.tsx'
import { openStoryWindow } from '../src/shows/storyWindow.ts'
import { DEFAULT_SESSION } from '../src/studio/session.ts'

const show: ShowState = {
  template: 'podcast', title: 'An episode', layout: 'fullscreen', paused: true, revision: 0,
  completed: 0, index: 0, total: 3, finished: false,
}
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('waits for the room, starts on demand and distinguishes subsequent pauses', async () => {
  const control = vi.spyOn(api, 'showControl').mockResolvedValue({ ...show, revision: 1, paused: false })
  const base = { id: 'test', show, enabled: true, notify: vi.fn() }
  const view = render(<PodcastControl {...base} awaitingRoom />)
  fireEvent.click(view.getByText('Start narration'))
  expect(control).not.toHaveBeenCalled()
  view.rerender(<PodcastControl {...base} />)
  fireEvent.click(view.getByText('Start narration'))
  expect(control).toHaveBeenCalledExactlyOnceWith('test', 'resume')
  await waitFor(() => expect(view.getByRole('button').hasAttribute('disabled')).toBe(false))
  view.rerender(<PodcastControl {...base} show={{ ...show, revision: 1, paused: false }} />)
  expect(view.getByText('Pause after segment')).toBeTruthy()
  view.rerender(<PodcastControl {...base} show={{ ...show, revision: 2 }} />)
  expect(view.getByText('Resume narration')).toBeTruthy()
  view.rerender(<PodcastControl {...base} show={{ ...show, revision: 3, finished: true }} />)
  expect(view.queryByRole('button')).toBeNull()
})

it('reports a blocked recording pop-up without navigating the operator page', () => {
  const before = location.href
  vi.spyOn(window, 'open').mockReturnValue(null)
  expect(() => openStoryWindow(DEFAULT_SESSION)).toThrow(/Allow pop-ups/)
  expect(location.href).toBe(before)
})
