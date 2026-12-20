// Pre-live session setup. Reusable by Live Simulation and the future Live Studio: it edits a
// SessionConfig and knows nothing about event sources. The preview beside it is live.
import type { ReactNode } from 'react'
import { Icon } from '../../playground/Icon.tsx'
import { ASPECTS, CHARACTERS, characterById, effectivePose, SCENES, sceneById, type SessionConfig } from '../../studio/session.ts'
import { Section, Segmented } from '../../ui/controls.tsx'

export function SessionSetup(p: {
  config: SessionConfig
  onChange(patch: Partial<SessionConfig>): void
  /** WebGL unavailable: the room cannot be chosen. */
  cpu: boolean
  disabled?: boolean
  children?: ReactNode
}) {
  const c = p.config
  const character = characterById(c.characterId)
  const scene = sceneById(c.sceneId)
  return (
    <div className="sessionSetup">
      <Section title="Character">
        <div className="choiceList">
          {CHARACTERS.map((ch) => (
            <button key={ch.id} className="choice" aria-pressed={c.characterId === ch.id} disabled={p.disabled} onClick={() => p.onChange({ characterId: ch.id })}>
              <span className="avatarMark">
                <Icon name="user" />
              </span>
              <span className="choiceText">
                <b>{ch.name}</b>
                <small>{ch.tagline}</small>
              </span>
              {c.characterId === ch.id ? <Icon name="check" /> : null}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Outfit">
        <Segmented label="Outfit" value={c.outfitId} disabled={p.disabled} onChange={(outfitId) => p.onChange({ outfitId })} options={character.outfits.map((o) => ({ id: o.id, label: o.label }))} />
      </Section>
      <Section title="Scene">
        <div className="choiceList compact">
          {SCENES.map((s) => (
            <button key={s.id} className="choice" aria-pressed={c.sceneId === s.id} disabled={p.disabled || (s.gpu && p.cpu)} onClick={() => p.onChange({ sceneId: s.id })}>
              <span className={'sceneSwatch ' + s.id}>
                <Icon name={s.id === 'lavender' ? 'sofa' : 'sun'} />
              </span>
              <span className="choiceText">
                <b>{s.name}</b>
                <small>{s.gpu && p.cpu ? 'Needs WebGL 2' : s.detail}</small>
              </span>
              {c.sceneId === s.id ? <Icon name="check" /> : null}
            </button>
          ))}
        </div>
      </Section>
      <div className="setupRow">
        <Section title="Pose">
          <Segmented
            label="Pose"
            small
            value={effectivePose(c)}
            disabled={p.disabled || scene.seatedOnly}
            onChange={(pose) => p.onChange({ pose })}
            options={[
              { id: 'sitting', label: 'Sitting' },
              { id: 'standing', label: 'Standing', title: scene.seatedOnly ? 'Lavender Hour seats Airina at the desk' : undefined },
            ]}
          />
        </Section>
        <Section title="Output">
          <Segmented label="Output aspect ratio" small value={c.aspect} disabled={p.disabled} onChange={(aspect) => p.onChange({ aspect })} options={ASPECTS.map((a) => ({ id: a.id, label: a.id }))} />
        </Section>
      </div>
      <Section title="Camera">
        <Segmented label="Camera preset" value={c.camera} onChange={(camera) => p.onChange({ camera })} options={(['close', 'medium', 'wide'] as const).map((id) => ({ id, label: scene.cameras[id] }))} />
      </Section>
      {p.children}
    </div>
  )
}
