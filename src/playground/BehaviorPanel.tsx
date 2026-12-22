import { useEffect, useState } from 'react'
import type { BehaviorController, BehaviorIntent, BehaviorRequest, BehaviorState } from '../engine/behavior/BehaviorController.ts'
import { STORY_GESTURES, storyGesture } from '../engine/behavior/storyGestures.ts'
import type { AudioPlayer } from '../engine/audio/AudioPlayer.ts'

const actions: { id: BehaviorIntent; label: string }[] = [
  { id: 'idle', label: 'Idle' }, { id: 'greeting', label: 'Greeting' },
  { id: 'talking', label: 'Talking' }, { id: 'listening', label: 'Listening' },
  { id: 'thinking', label: 'Thinking' }, { id: 'laugh', label: 'Laugh' },
  { id: 'thankYou', label: 'Thank you' }, { id: 'surprised', label: 'Surprised' },
]

export function BehaviorPanel(p: {
  hidden: boolean; controller: BehaviorController | null; player: AudioPlayer | null
  seated: boolean; canSit: boolean; onSeat(on: boolean): void
  run(request: BehaviorRequest): void; onAudio(): void
}) {
  const [state, setState] = useState<BehaviorState>({ intent: 'idle', phase: 'idle', speaking: false })
  const [audio, setAudio] = useState(p.player?.state())
  const [speak, setSpeak] = useState(true)
  useEffect(() => p.controller?.subscribe(setState), [p.controller])
  useEffect(() => p.player?.onChange(setAudio), [p.player])
  return (
    <section id="behavior" hidden={p.hidden}>
      <div className="row"><h2>Behavior Lab</h2><span className="muted">{p.controller ? 'Ready' : 'Preparing…'}</span></div>
      <p className="helpText">Try a live reaction. Click another behavior to interrupt it smoothly.</p>
      {p.canSit && <label className="toggle"><span>Sitting</span><input type="checkbox" checked={p.seated} onChange={e => p.onSeat(e.target.checked)} /><i /></label>}
      <div className="behaviorStatus" role="status">
        <strong>{storyGesture(state.gesture)?.label ?? actions.find(a => a.id === state.intent)?.label}</strong>
        <span>{state.speaking ? 'Speaking' : state.phase === 'hold' ? 'Settling' : state.phase}</span>
      </div>
      <div className="behaviorGrid">
        {actions.map(a => <button key={a.id} className={'btn white' + (!state.gesture && state.intent === a.id ? ' behaviorActive' : '')} aria-pressed={!state.gesture && state.intent === a.id} disabled={!p.controller} onClick={() => p.run({ intent: a.id, speak })}>{a.label}</button>)}
      </div>
      <div className="row lipHead"><h2>Storytelling</h2></div>
      <p className="helpText">One gesture, then back to Talking while the voice continues.</p>
      <div className="behaviorGrid">
        {STORY_GESTURES.map(({ id, label, emotion }) => (
          <button key={id} className={'btn white' + (state.gesture === id ? ' behaviorActive' : '')}
            aria-pressed={state.gesture === id} disabled={!p.controller}
            onClick={() => p.run({ intent: 'talking', gesture: id, emotion, narration: true, speak })}>
            {label}
          </button>
        ))}
      </div>
      <div className="row lipHead"><h2>Voice</h2></div>
      <label className="toggle"><span>Play loaded voice with speech</span><input type="checkbox" checked={speak} onChange={e => setSpeak(e.target.checked)} /><i /></label>
      <p className="helpText">{audio?.loaded ? audio.name : 'Upload a voice in Lip Sync first, or try the gestures silently.'}</p>
      <div className="fileActions"><button className="btn white" onClick={p.onAudio}>Open Lip Sync</button></div>
      <div className="fileActions"><button className="btn white" disabled={!p.controller} onClick={() => p.run({ intent: 'idle' })}>Stop · Return to idle</button></div>
      <p className="helpText behaviorHint">Storytelling, Greeting, Talking and Thank you share the current voice during playback. Other actions or disabling voice for the next action interrupt speech. Listening stays active until another action. Leaving this tab returns control to the manual labs.</p>
    </section>
  )
}
