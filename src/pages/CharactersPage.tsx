// Characters: choose who goes on air and browse outfits. Airina is the only character today;
// the list and outfit grid are data-driven for more later.
import { useEffect, useState } from 'react'
import type { Frame, LoadedModel } from '../engine/types.ts'
import { Icon } from '../playground/Icon.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { CHARACTERS, characterById } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { navigate } from '../app/router.ts'
import { PageHeader, Section, Segmented, useToast } from '../ui/controls.tsx'

const mb = (bytes: number) => (bytes / 1048576).toFixed(1) + ' MB'

export function CharactersPage() {
  const rt = useRuntime()
  const { session, light } = useStudio()
  const [frame, setFrame] = useState<Frame>('body')
  const [model, setModel] = useState<LoadedModel | null>(null)
  const [toast, notify] = useToast()
  const character = characterById(session.characterId)

  useEffect(() => rt?.onModel(setModel), [rt])
  useEffect(() => rt?.reset(), [rt])
  useEffect(() => {
    rt?.stage({ outfit: session.outfitId, room: false, seated: false, frame, light, orbit: true }).catch((e: unknown) =>
      notify('Could not load the outfit. ' + (e instanceof Error ? e.message : String(e))),
    )
  }, [rt, session.outfitId, frame, light, notify])

  return (
    <div className="pageGrid withPanel">
      <section className="canvasColumn">
        <PageHeader title="Characters" subtitle="Choose who goes on air and how they are dressed." />
        <div className="stageWell">
          <RuntimeSlot />
          <LoadingVeil busy={false} />
        </div>
        <div className="stageBar">
          <Segmented<Frame>
            label="Camera"
            value={frame}
            onChange={setFrame}
            options={[
              { id: 'face', label: 'Face' },
              { id: 'bust', label: 'Bust' },
              { id: 'body', label: 'Full body' },
            ]}
          />
          <span className="hint">Drag to orbit · scroll to zoom</span>
          <button className="ghostBtn" onClick={() => rt?.viewer.reframe()}>
            <Icon name="reset" />
            Reset view
          </button>
        </div>
      </section>
      <aside className="sidePanel">
        <Section title="Character">
          <div className="choiceList">
            {CHARACTERS.map((c) => (
              <button key={c.id} className="choice" aria-pressed={session.characterId === c.id} onClick={() => studio.setSession({ characterId: c.id })}>
                <span className="avatarMark">
                  <Icon name="user" />
                </span>
                <span className="choiceText">
                  <b>{c.name}</b>
                  <small>{c.tagline}</small>
                </span>
                {session.characterId === c.id ? <Icon name="check" /> : null}
              </button>
            ))}
          </div>
          <p className="note">More characters will appear here as they are added to the studio.</p>
        </Section>

        <Section title="Outfit" aside={<span className="muted">{character.outfits.length} available</span>}>
          <div className="outfitGrid" role="radiogroup" aria-label="Outfit">
            {character.outfits.map((o) => (
              <button
                key={o.id}
                role="radio"
                aria-checked={session.outfitId === o.id}
                className="outfitTile"
                onClick={() => studio.setSession({ outfitId: o.id })}
              >
                <span className="tileArt">
                  <Icon name="shirt" />
                </span>
                <b>{o.label}</b>
                <small>{mb(o.bytes)}</small>
              </button>
            ))}
          </div>
          <p className="note">The selected outfit is used by Live Simulation and the Scenes preview.</p>
        </Section>

        <Section title="Details">
          <dl className="facts">
            <dt>Model</dt>
            <dd>{character.model}</dd>
            <dt>Height</dt>
            <dd>{character.heightM.toFixed(2)} m</dd>
            <dt>Expressions</dt>
            <dd>{model ? model.expressions.length + ' VRM · ' + model.names.length + ' morphs' : '—'}</dd>
            <dt>Gaze</dt>
            <dd>{model ? (model.hasLookAt ? 'Look-at supported' : 'No look-at') : '—'}</dd>
          </dl>
          <button className="ghostBtn wide" onClick={() => navigate('playground')}>
            <Icon name="flask" />
            Inspect in Playground
            <Icon name="arrowRight" />
          </button>
        </Section>
      </aside>
      {toast}
    </div>
  )
}
