// Scenes: preview environments, camera presets, output framing and the avatar light.
// Reuses the existing Lavender Hour room and plain gradient stage.
import { useEffect } from 'react'
import { backgrounds } from '../data/expressions.ts'
import { BACKGROUNDS } from '../engine/background.ts'
import { DEFAULT_LIGHT } from '../engine/types.ts'
import { Icon } from '../playground/Icon.tsx'
import { Range } from '../playground/Range.tsx'
import { LoadingVeil, RuntimeSlot, useRuntime } from '../runtime/RuntimeContext.tsx'
import { ASPECTS, effectivePose, lookFor, SCENES, sceneById, type CameraPreset } from '../studio/session.ts'
import { studio, useStudio } from '../studio/store.ts'
import { PageHeader, ProgramFrame, Section, Segmented, useToast } from '../ui/controls.tsx'

export function ScenesPage() {
  const rt = useRuntime()
  const { session, light } = useStudio()
  const [toast, notify] = useToast()
  const scene = sceneById(session.sceneId)
  const cpu = !!rt?.viewer.cpu
  const pose = effectivePose(session)

  useEffect(() => rt?.reset(), [rt])
  useEffect(() => {
    rt?.stage(lookFor(session, light, true)).catch((e: unknown) => notify('Could not stage the scene. ' + (e instanceof Error ? e.message : String(e))))
  }, [rt, session, light, notify])

  return (
    <div className="pageGrid withPanel">
      <section className="canvasColumn">
        <PageHeader title="Scenes" subtitle="Environments, camera presets and lighting. The output frame shows what viewers will see." />
        <div className="stageWell dark">
          <ProgramFrame aspect={session.aspect}>
            <RuntimeSlot />
            <LoadingVeil busy={false} />
          </ProgramFrame>
        </div>
        <div className="stageBar">
          <Segmented
            label="Camera preset"
            value={session.camera}
            onChange={(camera: CameraPreset) => studio.setSession({ camera })}
            options={(['close', 'medium', 'wide'] as const).map((id) => ({ id, label: scene.cameras[id] }))}
          />
          <span className="hint">Drag to orbit for a closer look · presets reset the view</span>
          <button className="ghostBtn" onClick={() => rt?.viewer.reframe()}>
            <Icon name="reset" />
            Reset view
          </button>
        </div>
      </section>
      <aside className="sidePanel">
        <Section title="Environment">
          <div className="choiceList">
            {SCENES.map((s) => {
              const unavailable = s.gpu && cpu
              return (
                <button key={s.id} className="choice tall" aria-pressed={session.sceneId === s.id} disabled={unavailable} onClick={() => studio.setSession({ sceneId: s.id })}>
                  <span className={'sceneSwatch ' + s.id}>
                    <Icon name={s.id === 'lavender' ? 'sofa' : 'sun'} />
                  </span>
                  <span className="choiceText">
                    <b>{s.name}</b>
                    <small>{unavailable ? 'Needs WebGL 2 (CPU renderer active)' : s.detail}</small>
                  </span>
                  {session.sceneId === s.id ? <Icon name="check" /> : null}
                </button>
              )
            })}
          </div>
        </Section>

        <Section title="Pose">
          <Segmented
            label="Pose"
            value={pose}
            disabled={scene.seatedOnly}
            onChange={(p) => studio.setSession({ pose: p })}
            options={[
              { id: 'sitting', label: 'Sitting' },
              { id: 'standing', label: 'Standing' },
            ]}
          />
          {scene.seatedOnly ? <p className="note">Lavender Hour seats Airina at the desk.</p> : null}
        </Section>

        <Section title="Output frame">
          <Segmented label="Output aspect ratio" value={session.aspect} onChange={(aspect) => studio.setSession({ aspect })} options={ASPECTS} />
        </Section>

        <Section
          title="Lighting"
          aside={
            <button className="iconBtn small" title="Reset lighting" onClick={() => studio.setLight({ ...DEFAULT_LIGHT })}>
              <Icon name="undo" />
            </button>
          }
        >
          {scene.backgrounds ? (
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
            <p className="note">Room lighting is baked into Lavender Hour. These controls light Airina.</p>
          )}
          <Range name="Brightness" value={light.brightness} onChange={(v) => studio.setLight({ brightness: v })} min={30} max={160} step={1} reset={100} fmt={(x) => x + '%'} />
          <Range name="Light angle" value={light.angle} onChange={(v) => studio.setLight({ angle: v })} min={-140} max={140} step={1} reset={-30} fmt={(x) => x + '°'} />
        </Section>
      </aside>
      {toast}
    </div>
  )
}
