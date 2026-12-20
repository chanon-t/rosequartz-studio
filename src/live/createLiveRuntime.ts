// Wires the live pipeline onto the shared avatar runtime. Framework independent.
// Owns one AudioPlayer + LipSyncController (the only audio track while a session page is
// open) and one BehaviorController driven by the Viewer's existing frame loop.
import { EXPRESSION_MOUTH, loadLipSync } from '../data/lipsync.ts'
import { AudioPlayer } from '../engine/audio/AudioPlayer.ts'
import { LipSyncController } from '../engine/audio/LipSyncController.ts'
import { BehaviorController } from '../engine/behavior/BehaviorController.ts'
import { keyFor, scaled } from '../engine/expressions.ts'
import type { AvatarRuntime } from '../runtime/AvatarRuntime.ts'
import { MockDecisionProvider } from './decisions.ts'
import { LiveSessionController } from './LiveSessionController.ts'
import { AutoEventSource, ManualEventSource } from './mockSources.ts'
import { BehaviorPerformer } from './performer.ts'
import type { SpeechLibrary } from './speech.ts'

/** Expression transition used by behavior changes (same as the Expression Lab default). */
const EXPRESSION_FADE_MS = 350

export interface LiveRuntime {
  session: LiveSessionController
  manual: ManualEventSource
  auto: AutoEventSource
  player: AudioPlayer
  dispose(): void
}

export async function createLiveRuntime(rt: AvatarRuntime, library: SpeechLibrary, onError: (msg: string) => void): Promise<LiveRuntime> {
  const clips = await rt.behaviorClips()
  const viewer = rt.viewer
  const player = new AudioPlayer()
  const lipSync = new LipSyncController(player, loadLipSync(), EXPRESSION_MOUTH)
  let expression = 'relaxed 22%'

  const behavior = new BehaviorController({
    expression: (emotion, intensity, gaze, track) => {
      const key = keyFor(emotion, viewer.rose)
      const has = key.startsWith('@') ? viewer.hasExpression(key.slice(1)) : viewer.names.includes(key)
      viewer.opening = emotion === 'happy' ? 0 : 1
      viewer.track = track
      viewer.target(emotion === 'neutral' || !has ? {} : scaled({ [key]: 1 }, intensity), gaze, EXPRESSION_FADE_MS)
      expression = `${emotion} ${Math.round(intensity * 100)}%`
    },
    playClip: (id, loop) => {
      const item = clips.get(id)
      if (item) viewer.playAnimation(id, item.clip, { loop, fade: item.fade ?? 0.3 })
    },
    stopClip: () => viewer.stopAnimation(),
    animation: () => viewer.animationState(),
    voiceLoaded: () => player.loaded,
    playVoice: () => {
      player.setLoop(false)
      return player.replay()
    },
    stopVoice: () => player.stop(),
    voicePlaying: () => player.playing,
    error: onError,
  })

  const performer = new BehaviorPerformer({
    behavior,
    player,
    audioFor: (id) => library.audioFor(id),
    audioName: (id) => library.get(id)?.audio?.name ?? 'speech audio',
    animation: () => viewer.animationState(),
    expressionLabel: () => expression,
    clock: () => performance.now(),
    error: onError,
  })

  const session = new LiveSessionController({ provider: new MockDecisionProvider(library), performer })
  const manual = new ManualEventSource()
  const auto = new AutoEventSource()
  session.addSource(manual)
  session.addSource(auto)

  viewer.setMouthLayer(lipSync)
  viewer.setBehaviorUpdate((dt) => behavior.update(dt))
  // Preview Airina exactly as she will appear on air: natural Living Idle, eyes to camera.
  behavior.run({ intent: 'idle' })

  return {
    session,
    manual,
    auto,
    player,
    dispose() {
      session.dispose()
      performer.dispose()
      behavior.release()
      viewer.setBehaviorUpdate(null)
      viewer.setMouthLayer(null)
      player.dispose()
    },
  }
}
