// Settings: renderer information and local data. Everything stays in this browser.
import { LIP_SYNC_KEY } from '../data/lipsync.ts'
import { speechLibrary } from '../live/speech.ts'
import { Icon } from '../playground/Icon.tsx'
import { FORCE_CPU, useRuntime } from '../runtime/RuntimeContext.tsx'
import { studio } from '../studio/store.ts'
import { PageHeader, useToast } from '../ui/controls.tsx'

const IDLE_KEY = 'rosequartz.motion.v1'

export function SettingsPage() {
  const rt = useRuntime()
  const [toast, notify] = useToast()
  const ask = (msg: string, fn: () => void, done: string) => {
    if (!confirm(msg)) return
    fn()
    notify(done)
  }
  const forget = (key: string) => {
    try {
      localStorage.removeItem(key)
    } catch {
      /* unavailable */
    }
  }
  return (
    <div className="pageScroll">
      <div className="readable">
        <PageHeader title="Settings" subtitle="Rendering and data stored in this browser. RoseQuartz Studio runs locally and uses no network services." />

        <h2 className="sectionTitle">Rendering</h2>
        <dl className="facts wide">
          <dt>Renderer</dt>
          <dd>{rt ? (rt.viewer.cpu ? 'CPU fallback (no WebGL 2) · the 3D room is unavailable' : 'WebGL 2') : 'Starting…'}</dd>
          <dt>Options</dt>
          <dd>
            Add <code>?renderer=cpu</code> to the address to force the CPU renderer{FORCE_CPU ? ' (active)' : ''}, or <code>?debug</code> to expose the runtime as <code>window.__rosequartz</code>.
          </dd>
        </dl>

        <h2 className="sectionTitle">Local data</h2>
        <div className="settingRows">
          <div className="settingRow">
            <div>
              <b>Session and scene</b>
              <p>Character, outfit, scene, camera, output frame and lighting.</p>
            </div>
            <button className="ghostBtn" onClick={() => ask('Reset the session and scene settings to defaults?', () => studio.reset(), 'Session and scene reset')}>
              <Icon name="undo" />
              Reset
            </button>
          </div>
          <div className="settingRow">
            <div>
              <b>Mock speech library</b>
              <p>Restores the sample Thai lines. Paired audio in this tab is removed.</p>
            </div>
            <button className="ghostBtn" onClick={() => ask('Restore the sample speech lines?', () => speechLibrary().resetToSamples(), 'Speech library restored')}>
              <Icon name="undo" />
              Restore
            </button>
          </div>
          <div className="settingRow">
            <div>
              <b>Living Idle tuning</b>
              <p>Motion profile and sliders from the Playground. Used by every page.</p>
            </div>
            <button className="ghostBtn" onClick={() => ask('Reset Living Idle tuning? Reload the page to apply everywhere.', () => forget(IDLE_KEY), 'Living Idle tuning reset · reload to apply')}>
              <Icon name="undo" />
              Reset
            </button>
          </div>
          <div className="settingRow">
            <div>
              <b>Lip sync settings</b>
              <p>Mode and sliders from the Playground Lip Sync tab.</p>
            </div>
            <button className="ghostBtn" onClick={() => ask('Reset lip sync settings? Reload the page to apply everywhere.', () => forget(LIP_SYNC_KEY), 'Lip sync settings reset · reload to apply')}>
              <Icon name="undo" />
              Reset
            </button>
          </div>
        </div>
        <p className="note">Saved expression presets and imported animations are managed in the Playground (Saved and Animation tabs), with export and import.</p>
      </div>
      {toast}
    </div>
  )
}
