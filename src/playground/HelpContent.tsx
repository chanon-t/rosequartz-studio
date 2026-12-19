import { useState } from 'react'
import { isOfflineBuild } from '../engine/assets.ts'
import { portableBlob } from '../offline/browser.ts'
import { OFFLINE_FILENAME } from '../offline/portable.ts'
import { download } from './download.ts'

/** The offline packer needs the bundled production build (not the dev server). */
const canPack = () =>
  import.meta.env.PROD && !isOfflineBuild() && location.protocol !== 'file:' && !location.protocol.startsWith('blob')

export function HelpContent({ cpu, title, morphs, notify }: { cpu: boolean; title: string; morphs: number; notify(s: string): void }) {
  const rows: [string, string][] = [
    ['Camera', 'Drag to orbit, right-drag to pan, scroll or pinch to zoom. Use 1, 2 and 3 for Face, Bust and Full body.'],
    ['Expression Lab', 'Choose a preset, then open Morphs to fine-tune it. Split face converts a whole-face expression into brows, eyes and mouth. Double-click a slider to reset it.'],
    ['Happy', 'Choose Relaxed for a gentle closed smile. With Happy, lower Smile opening to close the mouth while keeping the smiling eyes.'],
    ['Compare', 'Hold Compare or Space for neutral. Press R to reset the mix.'],
    ['Gaze', 'Drag the target or use the arrow keys. Directions are relative to the front view.'],
    ['Motion Lab', 'Living Idle adds breathing, weight shifts, head, hand and eye motion with hair and clothing physics. It is off by default; manual gaze and Look at camera take priority over automatic glances.'],
    ['Local files', 'Open VRM reads a local model in this tab. Saved expressions stay in this browser. Use JSON for backup and transfer.'],
    ['Rendering', cpu ? 'CPU renderer · simplified lighting. Enable WebGL 2 for MToon shading and faster interaction.' : 'WebGL 2 · Three.js and Three-VRM.'],
    ['Character', title + ' · ' + morphs + ' morph targets.'],
  ]
  return (
    <>
      {rows.map(([a, b]) => (
        <p key={a}>
          <b>{a + '  '}</b>
          {b}
        </p>
      ))}
      {canPack() ? <OfflineButton notify={notify} /> : null}
    </>
  )
}

function OfflineButton({ notify }: { notify(s: string): void }) {
  const [label, setLabel] = useState('Download offline HTML')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      const file = await portableBlob((n, t) => setLabel('Packing assets ' + n + ' / ' + t))
      download(file, OFFLINE_FILENAME)
      setLabel('Download again')
    } catch (e) {
      setLabel('Retry offline download')
      notify(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className="btn white" disabled={busy} onClick={() => void run()}>
      {label === 'Download offline HTML' ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v13m-5-5 5 5 5-5M3 14v5q0 2 2 2h14q2 0 2-2v-5" />
        </svg>
      ) : null}
      {label}
    </button>
  )
}
