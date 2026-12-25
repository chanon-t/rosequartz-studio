// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { viewerNamed, type LiveEventInput } from '../src/live/events.ts'
import { AutoEventSource, ManualEventSource } from '../src/live/mockSources.ts'
import { InjectPanel } from '../src/pages/live/InjectPanel.tsx'

afterEach(cleanup)

it('addresses the active host on quick events and never rewrites custom messages', () => {
  const manual = new ManualEventSource()
  const auto = new AutoEventSource(1)
  const sent: LiveEventInput[] = []
  const send = (event: LiveEventInput) => sent.push(event)
  manual.start(send, 'ไอรินะ')
  render(<InjectPanel manual={manual} auto={auto} autoRunning={false} onAuto={() => {}} />)
  const greet = () => fireEvent.click(screen.getByRole('button', { name: 'Says hello' }))
  greet()
  expect(sent.at(-1)).toMatchObject({ text: 'สวัสดี ไอรินะ' })
  manual.stop()
  manual.start(send, 'มะปราง')
  greet()
  expect(sent.at(-1)).toMatchObject({ text: 'สวัสดี มะปราง' })
  manual.send({ type: 'comment', viewer: viewerNamed('Mint'), text: 'รู้จักไอรินะไหม' })
  expect(sent.at(-1)).toMatchObject({ text: 'รู้จักไอรินะไหม' })
  expect(manual.comments.random.join(' ')).not.toMatch(/airina|ไอรินะ|ไอจัง/i)
  manual.stop()
})

it('binds automatic audience comments to each new session, even when reusing the source', () => {
  const auto = new AutoEventSource(12)
  function chatFor(host: string) {
    auto.start(() => {}, host)
    try {
      const events = Array.from({ length: 300 }, () => auto.next())
      return events.flatMap(event => event.type === 'comment' ? [event.text] : []).join(' ')
    } finally {
      auto.stop()
    }
  }
  expect(chatFor('ไอรินะ')).toContain('ไอรินะ')
  const next = chatFor('มะปราง')
  expect(next).toContain('มะปราง')
  expect(next).not.toMatch(/airina|ไอรินะ|ไอจัง/i)
})
