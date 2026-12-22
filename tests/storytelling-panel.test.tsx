// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BehaviorPanel } from '../src/playground/BehaviorPanel.tsx'
import { BehaviorController, type BehaviorRequest } from '../src/engine/behavior/BehaviorController.ts'
import { IDLE_STATE } from '../src/engine/animation/types.ts'
import { STORY_GESTURES } from '../src/engine/behavior/storyGestures.ts'

afterEach(cleanup)

it('lets the operator audition each story gesture, switch to silent mode and return to idle', () => {
  const playClip = vi.fn()
  const controller = new BehaviorController({
    expression: vi.fn(), playClip, stopClip: vi.fn(), animation: () => IDLE_STATE,
    voiceLoaded: () => false, voicePlaying: () => false,
    playVoice: async () => {}, stopVoice: vi.fn(), error: vi.fn(),
  })
  const run = vi.fn((request: BehaviorRequest) => controller.run(request))
  render(<BehaviorPanel controller={controller} run={run} hidden={false} seated canSit
    player={null} onAudio={vi.fn()} onSeat={vi.fn()} />)
  const button = (name: string) => screen.getByRole('button', { name })
  for (const { id, label, emotion } of STORY_GESTURES) {
    fireEvent.click(button(label))
    expect(run).toHaveBeenLastCalledWith({ intent: 'talking', gesture: id, narration: true, emotion, speak: true })
    expect(playClip).toHaveBeenLastCalledWith('story.' + id, false)
    expect(button(label).getAttribute('aria-pressed')).toBe('true')
    expect(button('Talking').getAttribute('aria-pressed')).toBe('false')
  }
  fireEvent.click(screen.getByLabelText('Play loaded voice with speech'))
  fireEvent.click(button('Gentle lean'))
  expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ speak: false }))
  fireEvent.click(button('Stop · Return to idle'))
  expect(button('Idle').getAttribute('aria-pressed')).toBe('true')
})
