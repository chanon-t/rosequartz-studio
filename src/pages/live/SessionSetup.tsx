// Pre-live session setup, driven by the backend catalog: character, outfit, voice, scene,
// pose, output and camera, plus the AI engine. Shared by Live Simulation and Live Studio.
import type { ReactNode } from 'react'
import type { Character, Health, Scene, SessionEngine } from '../../api/types.ts'
import { Icon } from '../../playground/Icon.tsx'
import { sceneRuntime, sceneUnavailable } from '../../studio/scenes.ts'
import { ASPECTS, type Selection, type SessionConfig } from '../../studio/session.ts'
import { Section, Segmented } from '../../ui/controls.tsx'
import { PodcastSetup, type usePodcastSetup } from '../../shows/PodcastSetup.tsx'

export function SessionSetup(p: {
  podcast?: ReturnType<typeof usePodcastSetup>
  config: SessionConfig
  sel: Selection
  characters: readonly Character[]
  scenes: readonly Scene[]
  health: Health | null
  onChange(patch: Partial<SessionConfig>): void
  cpu: boolean
  disabled?: boolean
  /** Where viewers come from: mock events (Live Simulation) or real TikTok LIVE events. */
  audience?: 'mock' | 'tiktok'
  /** Rendered before the engine choice (e.g. the TikTok account). */
  header?: ReactNode
  children?: ReactNode
}) {
  const { sel } = p
  const characters = p.characters.filter((c) => c.status === 'active')
  const realAi = !!p.health?.realAiEnabled
  const tiktok = p.audience === 'tiktok'
  return (
    <div className="sessionSetup">
      {p.header}
      {p.podcast && <PodcastSetup config={p.config} data={p.podcast} disabled={!!p.disabled} onChange={p.onChange} />}
      <Section title="AI engine">
        <Segmented<SessionEngine>
          label="AI engine"
          value={p.config.engine}
          disabled={p.disabled}
          onChange={(engine) => p.onChange({ engine })}
          options={[
            { id: 'mock', label: 'Mock AI' },
            { id: 'ai', label: 'Real AI', title: realAi ? 'Jev decisions, Gemini replies and real TTS (paid)' : 'Real AI is disabled on the backend' },
          ]}
        />
        {p.config.engine === 'mock' ? (
          <p className="note">
            No-cost developer mode: deterministic backend decisions and text-only replies (see Inspector; no audio).{tiktok ? ' Viewer events are real.' : ''}
          </p>
        ) : realAi ? (
          <p className="note warn">
            <Icon name="bolt" /> Paid: real Jev decisions, Gemini replies and {sel.voice ? sel.voice.name + ' TTS' : 'TTS'} for every response.{tiktok ? ' Real viewers decide how many responses there are.' : ' Viewers are still mock events.'}
          </p>
        ) : (
          <p className="note warn">Real AI is disabled on the backend (ALLOW_REAL_AI=false). Starting will be refused; it never falls back to mock.</p>
        )}
      </Section>
      <Section title="Character">
        <div className="choiceList">
          {characters.map((ch) => (
            <button key={ch._id} className="choice" aria-pressed={sel.character._id === ch._id} disabled={p.disabled} onClick={() => p.onChange({ characterId: ch._id, outfitId: '', voiceId: '' })}>
              <span className="avatarMark">
                <Icon name="user" />
              </span>
              <span className="choiceText">
                <b>{ch.name}</b>
                <small>{ch.visualProfile ? `${ch.visualProfile.outfits.length} outfits · ${ch.voices.length} voices` : 'No visual profile'}</small>
              </span>
              {sel.character._id === ch._id ? <Icon name="check" /> : null}
            </button>
          ))}
        </div>
      </Section>
      {sel.character.visualProfile ? (
        <Section title="Outfit">
          <Segmented label="Outfit" value={sel.outfit?.id ?? ''} disabled={p.disabled} onChange={(outfitId) => p.onChange({ outfitId })} options={sel.character.visualProfile.outfits.map((o) => ({ id: o.id, label: o.name }))} />
        </Section>
      ) : null}
      <Section title="Voice">
        <label className="field">
          <select value={sel.voice?.id ?? ''} disabled={p.disabled} onChange={(e) => p.onChange({ voiceId: e.target.value })}>
            {sel.character.voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.provider}
                {v.id === sel.character.defaultVoiceId ? ' (default)' : ''}
              </option>
            ))}
          </select>
        </label>
        {p.config.engine === 'mock' ? <p className="note">Mock AI does not synthesize speech; the voice applies to Real AI.</p> : null}
      </Section>
      <Section title="Scene">
        <div className="choiceList compact">
          {p.scenes.map((s) => {
            const why = sceneUnavailable(s, { cpu: p.cpu, motion: sel.motion })
            return (
              <button key={s.id} className="choice" aria-pressed={sel.scene?.id === s.id} disabled={p.disabled || !!why || (!!p.podcast?.podcast && s.id !== 'simple')} onClick={() => p.onChange({ sceneId: s.id })}>
                <span className={'sceneSwatch ' + (s.runtime === 'lavender-v1' ? 'lavender' : 'simple')}>
                  <Icon name={sceneRuntime(s).backgrounds ? 'sun' : 'sofa'} />
                </span>
                <span className="choiceText">
                  <b>{s.name}</b>
                  <small>{why ?? s.description ?? sceneRuntime(s).detail}</small>
                </span>
                {sel.scene?.id === s.id ? <Icon name="check" /> : null}
              </button>
            )
          })}
        </div>
      </Section>
      <div className="setupRow">
        <Section title="Pose">
          <Segmented
            label="Pose"
            small
            value={sel.pose}
            disabled={p.disabled}
            onChange={(pose) => p.onChange({ pose })}
            options={(['sitting', 'standing'] as const).map((id) => ({ id, label: id === 'sitting' ? 'Sitting' : 'Standing', disabled: !sel.poses.includes(id) }))}
          />
        </Section>
        <Section title="Output">
          <Segmented label="Output aspect ratio" small value={p.config.aspect} disabled={p.disabled} onChange={(aspect) => p.onChange({ aspect })} options={ASPECTS.map((a) => ({ id: a.id, label: a.id }))} />
        </Section>
      </div>
      <Section title="Camera">
        <Segmented label="Camera preset" value={sel.camera?.id ?? ''} onChange={(camera) => p.onChange({ camera })} options={sel.cameras.map((c) => ({ id: c.id, label: c.label }))} />
      </Section>
      {p.children}
    </div>
  )
}
