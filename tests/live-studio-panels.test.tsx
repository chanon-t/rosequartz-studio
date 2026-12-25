// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { BroadcastAccessStatus, Session } from '../src/api/types.ts'
import type { LiveSnapshot } from '../src/live/BackendLiveSession.ts'
import { LiveStudioPage } from '../src/pages/LiveStudioPage.tsx'

// Exercise the actual Live Studio page and both real operator panels without opening
// a WebGL viewer, real TikTok connection, or paid API. Snapshots represent SSE updates.
const mock = vi.hoisted(() => {
  const startedAt = new Date().toISOString()
  const session: Session = {
    _id: 'prepared-session', characterId: 'airina', mode: 'live', engine: 'mock', eventSource: 'tiktok',
    broadcastPhase: 'preview', status: 'active', tiktokUsername: 'example', startedAt,
    configuration: { assetMode: 'registry', outfitId: 'outfit', sceneId: 'scene', cameraPreset: 'medium', aspectRatio: '9:16', pose: 'sitting' },
    characterSnapshot: {
      name: 'มะปราง', avatarId: 'airina', model: 'mock', routerModel: 'mock',
      voice: { id: 'voice', name: 'Cookie', provider: 'paxa', model: 'mock', voiceId: 'voice' },
      visual: {
        outfitId: 'outfit', model: { assetId: 'model', version: 'v1' },
        expressionProfileId: 'airina-smile', motionProfileId: 'airina-idle', animations: [],
        scene: { id: 'scene', name: 'Room', runtime: 'simple', poses: ['sitting'], cameras: ['medium'] },
      },
    },
  }
  const snapshot: LiveSnapshot = {
    session,
    state: { session, currentResponse: null, statistics: { events: {}, responses: {} } },
    connection: 'live', events: [], responses: [], origins: new Map(),
    playback: { responseId: null, stage: 'idle', mode: null, intent: null, emotion: null, subtitle: null, audio: { playing: false, time: 0, duration: 0 }, performed: 0, role: 'follower' },
    tallies: { sent: 0, viewers: 0, likes: 0, coins: 0 },
    audience: { events: 0, viewers: 0, comments: 0, likes: 0, gifts: 0, follows: 0 },
  }
  const access: BroadcastAccessStatus = {
    sessionId: session._id,
    access: { active: true, createdAt: startedAt, expiresAt: null, lastUsedAt: null },
    playback: { connected: false, since: null, renewedAt: null, expiresAt: null },
  }
  return {
    session, snapshot, access,
    subscriber: null as null | ((s: LiveSnapshot) => void),
    createSession: vi.fn(async () => session),
    sessions: vi.fn(async () => []),
    broadcastAccess: vi.fn(async () => access),
    sendDirectorCommand: vi.fn(),
    stage: vi.fn(async () => true),
    runtime: { player: { prime: vi.fn() }, dispose: vi.fn() },
    look: { model: { key: 'model' }, room: null, seated: true, frame: {} },
    light: { theme: 0, brightness: 100, angle: 0 },
    selection: {
      catalog: { status: 'ready', health: { liveEnabled: true }, characters: [], scenes: [] },
      config: { aspect: '9:16', engine: 'mock', camera: 'medium' },
      sel: { character: { _id: 'airina' }, voice: { id: 'voice' }, outfit: { id: 'outfit' }, scene: { id: 'scene' }, camera: { id: 'medium' }, pose: 'sitting', problems: [] },
      cpu: false,
    },
  }
})

vi.mock('../src/api/client.ts', () => ({
  api: { createSession: mock.createSession, sessions: mock.sessions, broadcastAccess: mock.broadcastAccess, sendDirectorCommand: mock.sendDirectorCommand },
  ApiError: class extends Error {},
  API_BASE: 'http://localhost:8080',
  errorMessage: String,
}))
vi.mock('../src/live/BackendLiveSession.ts', () => ({
  operatorTransport: {},
  BackendLiveSession: class {
    connect() {}
    dispose() {}
    subscribe(fn: (s: LiveSnapshot) => void) {
      mock.subscriber = fn
      fn(mock.snapshot)
      return () => { if (mock.subscriber === fn) mock.subscriber = null }
    }
  },
}))
vi.mock('../src/runtime/RuntimeContext.tsx', () => {
  const rt = { reset: vi.fn(), stage: mock.stage, viewer: { setFrame: vi.fn() } }
  return { useRuntime: () => rt, RuntimeSlot: () => null, LoadingVeil: () => null }
})
vi.mock('../src/live/createLiveRuntime.ts', () => ({ createLiveRuntime: async () => mock.runtime }))
vi.mock('../src/studio/useSelection.ts', () => ({ useSelection: () => mock.selection }))
vi.mock('../src/studio/store.ts', () => ({
  useStudio: () => ({ light: mock.light, tiktokUsername: 'example' }),
  studio: { setSession: vi.fn(), update: vi.fn() },
}))
vi.mock('../src/studio/catalog.ts', () => ({ catalog: { refresh: vi.fn() } }))
vi.mock('../src/studio/session.ts', () => ({
  describeSelection: () => 'Airina',
  lookFor: () => mock.look,
  lookForSnapshot: () => mock.look,
}))
vi.mock('../src/studio/scenes.ts', () => ({ sceneCameras: () => [{ id: 'medium', label: 'Medium' }] }))
vi.mock('../src/pages/live/SessionSetup.tsx', () => ({ SessionSetup: () => null }))
vi.mock('../src/pages/live/Inspector.tsx', () => ({ Inspector: () => null }))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('Prepare LIVE retains one director and broadcast panel across repeated snapshots', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { container } = render(<LiveStudioPage />)
  const prepare = screen.getByRole('button', { name: 'Prepare LIVE' }) as HTMLButtonElement
  await waitFor(() => expect(prepare.disabled).toBe(false))
  fireEvent.click(prepare)
  await screen.findByText('Pre-LIVE preview')
  expect(mock.createSession).toHaveBeenCalledTimes(1)

  const director = container.querySelector('.directorPanel')
  const broadcast = container.querySelector('.outputPanel')
  expect(director).not.toBeNull()
  expect(broadcast).not.toBeNull()
  const instruction = screen.getByPlaceholderText('Theme, tone, or behavior for this live…') as HTMLTextAreaElement
  fireEvent.change(instruction, { target: { value: 'Keep my unsaved draft' } })
  const command = screen.getByPlaceholderText('Ask มะปราง to share a story, announce a break…') as HTMLTextAreaElement
  expect(command.disabled).toBe(true)

  // Clock ticks also rerender the page, but explicit SSE snapshots make it deterministic.
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      mock.subscriber?.({ ...mock.snapshot, session: { ...mock.session } })
    })
    expect(container.querySelectorAll('.directorPanel')).toHaveLength(1)
    expect(container.querySelectorAll('.outputPanel')).toHaveLength(1)
    expect(container.querySelector('.directorPanel')).toBe(director)
    expect(container.querySelector('.outputPanel')).toBe(broadcast)
    expect(instruction.value).toBe('Keep my unsaved draft')
  }
  expect(errors.mock.calls.flat().join(' ')).not.toContain('same key')
  expect(mock.sendDirectorCommand).not.toHaveBeenCalled()

  // Connecting changes only preview controls, not ownership of the two panels.
  const live: Session = { ...mock.session, broadcastPhase: 'live', tiktokRoomId: 'room-1' }
  await act(async () => {
    mock.subscriber?.({ ...mock.snapshot, session: live, state: { session: live, currentResponse: null, statistics: { events: {}, responses: {} } } })
  })
  expect(container.querySelectorAll('.directorPanel')).toHaveLength(1)
  expect(container.querySelector('.directorPanel')).toBe(director)
  expect(container.querySelector('.outputPanel')).toBe(broadcast)
  expect(screen.queryByText('Pre-LIVE checks')).toBeNull()
  expect(instruction.value).toBe('Keep my unsaved draft')
  expect(command.disabled).toBe(false)
  expect(mock.sendDirectorCommand).not.toHaveBeenCalled()
})
