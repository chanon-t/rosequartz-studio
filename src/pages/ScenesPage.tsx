// Scenes: the backend scene catalog rendered by its runtime type (simple stage or the baked
// Lavender Hour room loaded from the asset registry), with the poses and camera presets each
// scene supports, the output frame and the avatar light.
import { useEffect } from 'react'
import { backgrounds } from '../data/expressions.ts'
import { BACKGROUNDS } from '../engine/background.ts'
import { DEFAULT_LIGHT } from '../engine/types.ts'
import { Icon } from '../playground/Icon.tsx'
import { Range } from '../playground/Range.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { sceneRuntime, sceneUnavailable } from '../studio/scenes.ts'
import { ASPECTS, lookFor } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { useSelection } from '../studio/useSelection.ts'
import { BackendNotice } from '../ui/BackendNotice.tsx'
import { PageHeader, ProgramFrame, Section, Segmented, useToast } from '../ui/controls.tsx'

export function ScenesPage() {
  const rt = useRuntime()
  const { light } = useStudio()
  const { catalog, config, sel, cpu } = useSelection()
  const [toast, notify] = useToast()
  const scene = sel?.scene ?? null
  const runtime = sel?.runtime ?? null
  const look = sel ? lookFor(sel, light, true) : null
  const lookKey = look ? JSON.stringify([look.model.key, look.room?.key ?? null, look.seated, look.frame, light]) : ''

  useEffect(() => rt?.reset(), [rt])
  useEffect(() => {
    if (!rt || !look) return
    rt.stage(look).catch((e: unknown) => notify('Could not stage the scene. ' + (e instanceof Error ? e.message : String(e))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rt, lookKey, notify])

  return (
    <div className="pageGrid withPanel">
      <section className="canvasColumn">
        <PageHeader title="Scenes" subtitle="Environments, camera presets and lighting. The output frame shows what viewers will see." />
        <div className="stageWell dark">
          <ProgramFrame aspect={config.aspect}>
            <RuntimeSlot />
            <LoadingVeil busy={!look} title={!look ? (catalog.status === 'error' ? 'Backend unavailable' : sel?.problems[0] ?? 'Loading scenes…') : undefined} />
          </ProgramFrame>
        </div>
        <div className="stageBar">
          <Segmented
            label="Camera preset"
            value={sel?.camera?.id ?? ''}
            onChange={(camera: string) => studio.setSession({ camera })}
            options={(sel?.cameras ?? []).map((c) => ({ id: c.id, label: c.label }))}
          />
          <span className="hint">Drag to orbit for a closer look · presets reset the view</span>
          <button className="ghostBtn" onClick={() => rt?.viewer.reframe()}>
            <Icon name="reset" />
            Reset view
          </button>
        </div>
      </section>
      <aside className="sidePanel">
        <BackendNotice state={catalog} />
        {sel ? (
          <>
            <Section title="Environment" aside={<span className="muted">{catalog.scenes.length} in catalog</span>}>
              <div className="choiceList">
                {catalog.scenes.map((s) => {
                  const why = sceneUnavailable(s, { cpu, motion: sel.motion })
                  const rtm = sceneRuntime(s)
                  return (
                    <button key={s.id} className="choice tall" aria-pressed={scene?.id === s.id} disabled={!!why} onClick={() => studio.setSession({ sceneId: s.id })}>
                      <span className={'sceneSwatch ' + (s.runtime === 'lavender-v1' ? 'lavender' : 'simple')}>
                        <Icon name={rtm.backgrounds ? 'sun' : 'sofa'} />
                      </span>
                      <span className="choiceText">
                        <b>{s.name}</b>
                        <small>{why ?? s.description ?? `${rtm.detail} · ${s.poses.join(' or ')}`}</small>
                      </span>
                      {scene?.id === s.id ? <Icon name="check" /> : null}
                    </button>
                  )
                })}
              </div>
            </Section>

            <Section title="Pose">
              <Segmented
                label="Pose"
                value={sel.pose}
                onChange={(pose) => studio.setSession({ pose })}
                options={(['sitting', 'standing'] as const).map((id) => ({
                  id,
                  label: id === 'sitting' ? 'Sitting' : 'Standing',
                  disabled: !sel.poses.includes(id),
                  title: sel.poses.includes(id) ? undefined : `${scene?.name ?? 'This scene'} does not support ${id} for ${sel.character.name}`,
                }))}
              />
              {runtime?.seatedOnly ? <p className="note">{scene?.name} seats the character at the desk.</p> : null}
            </Section>

            <Section title="Output frame">
              <Segmented label="Output aspect ratio" value={config.aspect} onChange={(aspect) => studio.setSession({ aspect })} options={ASPECTS} />
            </Section>

            <Section
              title="Lighting"
              aside={
                <button className="iconBtn small" title="Reset lighting" onClick={() => studio.setLight({ ...DEFAULT_LIGHT })}>
                  <Icon name="undo" />
                </button>
              }
            >
              {runtime?.backgrounds ? (
                <>
                  <div className="fieldLabel">Background</div>
                  <div className="swatchRow">
                    {BACKGROUNDS.map(([a, b], i) => (
                      <button
                        key={i}
                        className={light.theme === i ? 'on' : ''}
                        title={backgrounds[i]}
                        aria-label={backgrounds[i]}
                        style={{ background: `linear-gradient(135deg,${a},${b})` }}
                        onClick={() => studio.setLight({ theme: i })}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <p className="note">Room lighting is baked into {scene?.name ?? 'the room'}. These controls light the character.</p>
              )}
              <Range name="Brightness" value={light.brightness} onChange={(v) => studio.setLight({ brightness: v })} min={30} max={160} step={1} reset={100} fmt={(x) => x + '%'} />
              <Range name="Light angle" value={light.angle} onChange={(v) => studio.setLight({ angle: v })} min={-140} max={140} step={1} reset={-30} fmt={(x) => x + '°'} />
            </Section>
          </>
        ) : null}
      </aside>
      {toast}
    </div>
  )
}
