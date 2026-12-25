// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api, ApiError } from '../src/api/client.ts'
import type { PreparedEpisode, Story } from '../src/api/types.ts'
import { EpisodesPage } from '../src/pages/EpisodesPage.tsx'
import { studio } from '../src/studio/store.ts'

vi.mock('../src/studio/useSelection.ts', () => ({
  useSelection: () => ({ catalog: { characters: [] }, sel: null }),
}))

const story: Story = {
  _id: 'story', title: 'Old title', language: 'th',
  segments: [{ id: 'first', topic: 'Intro', text: 'สวัสดีค่ะ' }],
  createdAt: '2026-12-25T00:00:00Z', updatedAt: '2026-12-25T00:00:00Z',
}
const next: Story = { ...story, _id: 'next', title: 'Other story' }
const version: PreparedEpisode = {
  _id: 'version', storyId: story._id, title: story.title, characterId: 'host',
  fingerprint: 'voice', total: 1, ready: true,
  voice: { id: 'voice', name: 'Cookie', provider: 'paxa', model: 'flash', voiceId: 'voice' },
  segments: [{ ...story.segments[0]!, audio: { url: '/audio', mimeType: 'audio/wav', bytes: 100 } }],
}
const alternate = { ...version, _id: 'alternate', voice: { ...version.voice, name: 'Leda' } }

beforeEach(() => {
  vi.spyOn(api, 'stories').mockResolvedValue([story, next])
  vi.spyOn(api, 'episodes').mockResolvedValue([version, alternate])
  studio.setSession({ show: { template: 'podcast', layout: 'fullscreen', episodeId: version._id } })
})
afterEach(() => { cleanup(); studio.reset(); vi.restoreAllMocks() })

async function open() {
  const view = render(<EpisodesPage />)
  await view.findByRole('heading', { name: story.title })
  fireEvent.change(view.getByLabelText('Prepared versions'), { target: { value: version._id } })
  return view
}

it('edits the title in place, validates blanks and keeps the selected prepared audio', async () => {
  const rename = vi.spyOn(api, 'renameStory').mockResolvedValue({ ...story, title: 'ชื่อเรื่องใหม่' })
  const generate = vi.spyOn(api, 'generateSegment')
  const view = await open()
  fireEvent.click(view.getByRole('button', { name: 'Edit title' }))
  const input = view.getByLabelText('Episode title')
  fireEvent.change(input, { target: { value: '   ' } })
  expect(view.getByRole('button', { name: 'Save title' })).toHaveProperty('disabled', true)
  fireEvent.change(input, { target: { value: '  ชื่อเรื่องใหม่  ' } })
  fireEvent.click(view.getByRole('button', { name: 'Save title' }))
  await view.findByRole('heading', { name: 'ชื่อเรื่องใหม่' })
  expect(rename).toHaveBeenCalledExactlyOnceWith(story._id, 'ชื่อเรื่องใหม่')
  expect(generate).not.toHaveBeenCalled()
  expect(view.getByRole('button', { name: 'Rehearse episode' })).toHaveProperty('disabled', false)
  expect(view.getByText('1 / 1 prepared')).toBeTruthy()
  expect(view.getByLabelText('Prepared versions')).toHaveProperty('value', version._id)
  expect(studio.get().session.show?.episodeId).toBe(version._id)
})

it('cancels deletion, then removes the story and all its versions when confirmed', async () => {
  const remove = vi.spyOn(api, 'deleteStory').mockResolvedValue()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const view = await open()
  fireEvent.click(view.getByRole('button', { name: 'Delete episode' }))
  expect(remove).not.toHaveBeenCalled()
  confirm.mockReturnValue(true)
  fireEvent.click(view.getByRole('button', { name: 'Delete episode' }))
  await view.findByRole('heading', { name: next.title })
  expect(remove).toHaveBeenCalledExactlyOnceWith(story._id)
  expect(view.queryByRole('button', { name: /Old title/ })).toBeNull()
  expect(view.queryByLabelText('Prepared versions')).toBeNull()
  expect(studio.get().session.show?.episodeId).toBe('')
})

it('deletes a single prepared version without removing the story or other versions', async () => {
  const remove = vi.spyOn(api, 'deleteEpisode').mockResolvedValue()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const view = await open()
  fireEvent.click(view.getByRole('button', { name: 'Delete prepared version' }))
  await waitFor(() => expect(view.queryByRole('option', { name: /Cookie/ })).toBeNull())
  expect(remove).toHaveBeenCalledExactlyOnceWith(version._id)
  expect(view.getByRole('heading', { name: story.title })).toBeTruthy()
  expect(view.getByRole('option', { name: /Leda/ })).toBeTruthy()
  expect(studio.get().session.show?.episodeId).toBe('')
  expect(view.getByRole('button', { name: 'Rehearse episode' })).toHaveProperty('disabled', true)
})

it('keeps the story and version selected when an active podcast blocks deletion', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(api, 'deleteStory').mockRejectedValue(new ApiError('http', 409, 'End the active podcast session before deleting its story'))
  const view = await open()
  fireEvent.click(view.getByRole('button', { name: 'Delete episode' }))
  await view.findByRole('alert')
  expect(view.getByRole('alert').textContent).toContain('End the active podcast session')
  expect(view.getByRole('heading', { name: story.title })).toBeTruthy()
  expect(view.getByLabelText('Prepared versions')).toHaveProperty('value', version._id)
  expect(studio.get().session.show?.episodeId).toBe(version._id)
})
