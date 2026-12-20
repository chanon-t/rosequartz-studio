// Characters: the backend character catalog, outfits from each character's visual profile
// (registry VRM versions, downloaded through signed URLs) and voice profiles with audition.
import { useEffect, useState } from 'react'
import { navigate } from '../app/router.ts'
import { assetCached } from '../assets/registry.ts'
import type { Frame, LoadedModel } from '../engine/types.ts'
import { Icon } from '../playground/Icon.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { registryModel } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { useSelection } from '../studio/useSelection.ts'
import { BackendNotice } from '../ui/BackendNotice.tsx'
import { PageHeader, Section, Segmented, useToast } from '../ui/controls.tsx'
import { VoiceSettings } from './characters/VoiceSettings.tsx'

export function CharactersPage() {
  const rt = useRuntime()
  const { light } = useStudio()
  const { catalog, sel } = useSelection()
  const [frame, setFrame] = useState<Frame>('body')
  const [model, setModel] = useState<LoadedModel | null>(null)
  const [toast, notify] = useToast()
  const character = sel?.character ?? null
  const outfit = sel?.outfit ?? null
  const characters = catalog.characters.filter((c) => c.status === 'active')

  useEffect(() => rt?.onModel(setModel), [rt])
  useEffect(() => rt?.reset(), [rt])
  const modelKey = outfit ? outfit.model.assetId + '@' + outfit.model.version : ''
  useEffect(() => {
    if (!rt || !sel?.outfit) return
    const label = `${sel.character.name} · ${sel.outfit.name}`
    rt.stage({ model: registryModel(sel.outfit.model, label, sel.expression), room: null, seated: false, frame, light, orbit: true, idle: sel.motion.idle() }).catch((e: unknown) =>
      notify('Could not load the outfit. ' + (e instanceof Error ? e.message : String(e))),
    )
    // Re-stage only when the model, profile, framing or light changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rt, modelKey, sel?.expression.id, sel?.motion.id, frame, light, notify])

  return (
    <div className="pageGrid withPanel">
      <section className="canvasColumn">
        <PageHeader title="Characters" subtitle="Choose who goes on air, how they are dressed and how they sound." />
        <div className="stageWell">
          <RuntimeSlot />
          <LoadingVeil busy={!outfit} title={!outfit ? (catalog.status === 'error' ? 'Backend unavailable' : character ? 'No outfit in this visual profile' : 'Loading characters…') : undefined} />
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
        <BackendNotice state={catalog} />
        {character ? (
          <>
            <Section title="Character" aside={<span className="muted">{characters.length} active</span>}>
              <div className="choiceList">
                {characters.map((c) => (
                  <button key={c._id} className="choice" aria-pressed={character._id === c._id} onClick={() => studio.setSession({ characterId: c._id, outfitId: '', voiceId: '' })}>
                    <span className="avatarMark">
                      <Icon name="user" />
                    </span>
                    <span className="choiceText">
                      <b>{c.name}</b>
                      <small>{c.visualProfile ? `${c.visualProfile.outfits.length} outfit${c.visualProfile.outfits.length === 1 ? '' : 's'} · ${c.voices.length} voice${c.voices.length === 1 ? '' : 's'}` : 'No visual profile'}</small>
                    </span>
                    {character._id === c._id ? <Icon name="check" /> : null}
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Outfit" aside={<span className="muted">{character.visualProfile?.outfits.length ?? 0} available</span>}>
              {character.visualProfile ? (
                <div className="outfitGrid" role="radiogroup" aria-label="Outfit">
                  {character.visualProfile.outfits.map((o) => (
                    <button key={o.id} role="radio" aria-checked={outfit?.id === o.id} className="outfitTile" onClick={() => studio.setSession({ outfitId: o.id })}>
                      <span className="tileArt">
                        <Icon name="shirt" />
                      </span>
                      <b>{o.name}</b>
                      <small title={o.model.assetId}>
                        {o.model.version}
                        {o.id === character.visualProfile!.defaultOutfitId ? ' · default' : ''}
                        {assetCached(o.model) ? ' · ready' : ''}
                      </small>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="note">This character has no visual profile yet.</p>
              )}
              <p className="note">Models load from the asset registry. The selected outfit is used by Scenes and Live Simulation.</p>
            </Section>

            <Section title="Voice">
              <VoiceSettings character={character} notify={notify} />
            </Section>

            <Section title="Details">
              <dl className="facts">
                <dt>Model</dt>
                <dd>{outfit ? `${outfit.model.assetId} · ${outfit.model.version}` : '—'}</dd>
                <dt>Expressions</dt>
                <dd>
                  {sel!.expression.label}
                  {sel!.expression.known ? '' : ` (unknown profile "${sel!.expression.id}", using VRM standard)`}
                  {model ? ` · ${model.expressions.length} VRM · ${model.names.length} morphs` : ''}
                </dd>
                <dt>Motion</dt>
                <dd>
                  {sel!.motion.label}
                  {sel!.motion.known ? '' : ` (unknown profile "${sel!.motion.id}", using generic humanoid)`}
                </dd>
                <dt>Gaze</dt>
                <dd>{model ? (model.hasLookAt ? 'Look-at supported' : 'No look-at') : '—'}</dd>
              </dl>
              <button className="ghostBtn wide" onClick={() => navigate('playground')}>
                <Icon name="flask" />
                Inspect in Playground
                <Icon name="arrowRight" />
              </button>
            </Section>
          </>
        ) : catalog.status === 'ready' ? (
          <p className="note">No active characters in the backend catalog.</p>
        ) : null}
      </aside>
      {toast}
    </div>
  )
}
