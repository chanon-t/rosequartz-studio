// Wires live response playback onto the shared avatar runtime. Framework independent.
// Owns one AudioPlayer + LipSyncController (the only audio track of the page that created it:
// Live Simulation, Live Studio or the broadcast output) and one BehaviorController driven by the
// Viewer's existing frame loop. Backend responses are performed through ResponsePlayback;
// nothing here queues or decides.
import type { AckStatus } from '../api/types.ts'
import { EXPRESSION_MOUTH, loadLipSync } from '../data/lipsync.ts'
import type { AnimationState } from '../engine/animation/types.ts'
import { AudioPlayer } from '../engine/audio/AudioPlayer.ts'
import { LipSyncController } from '../engine/audio/LipSyncController.ts'
import { BehaviorController, type BehaviorState } from '../engine/behavior/BehaviorController.ts'
import { keyFor, scaled } from '../engine/expressions.ts'
import type { AvatarRuntime } from '../runtime/AvatarRuntime.ts'
import { ResponsePlayback, type PlaybackOptions } from './responsePlayback.ts'

/** Expression transition used by behavior changes (same as the Expression Lab default). */
const EXPRESSION_FADE_MS = 350

export interface AvatarStatus {
  behavior: BehaviorState
  expression: string
  animation: AnimationState
}

export interface PlaybackSessionPorts {
  ack(responseId: string, status: AckStatus, reason?: string): Promise<void>
  fetchAudio(url: string, signal: AbortSignal): Promise<Blob>
  changed(): void
}

export interface LiveRuntimeOptions {
  /**
   * Silent speakers (a monitor of what another view plays). Lip sync still follows the audio:
   * the volume is applied after the analyser.
   */
  muted?: boolean
}

export interface LiveRuntime {
  player: AudioPlayer
  /** A playback controller for one session (dispose it with the session). */
  playback(ports: PlaybackSessionPorts, options?: Omit<PlaybackOptions, 'tickMs'>): ResponsePlayback
  avatar(): AvatarStatus
  dispose(): void
}

export async function createLiveRuntime(rt: AvatarRuntime, onError: (msg: string) => void, { muted = false }: LiveRuntimeOptions = {}): Promise<LiveRuntime> {
  const clips = await rt.behaviorClips()
  const viewer = rt.viewer
  const player = new AudioPlayer()
  if (muted) player.setVolume(0)
  const lipSync = new LipSyncController(player, loadLipSync(), EXPRESSION_MOUTH)
  let expression = 'relaxed 22%'
  let behaviorState: BehaviorState = { intent: 'idle', phase: 'idle', speaking: false }

  const behavior = new BehaviorController({
    expression: (emotion, intensity, gaze, track) => {
      // keyFor() follows the loaded model's expression profile (RoseQuartz morphs or VRM presets).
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
  const unsub = behavior.subscribe((s) => { behaviorState = s })

  viewer.setMouthLayer(lipSync)
  viewer.setBehaviorUpdate((dt) => behavior.update(dt))
  // Preview the character exactly as on air: natural Living Idle, eyes to camera.
  behavior.run({ intent: 'idle' })

  return {
    player,
    playback: (ports, options) =>
      new ResponsePlayback(
        {
          behavior,
          player,
          fetchAudio: ports.fetchAudio,
          ack: ports.ack,
          clock: () => performance.now(),
          error: onError,
          changed: ports.changed,
        },
        options,
      ),
    avatar: () => ({ behavior: behaviorState, expression, animation: viewer.animationState() }),
    dispose() {
      unsub()
      behavior.release()
      viewer.setBehaviorUpdate(null)
      viewer.setMouthLayer(null)
      player.dispose()
    },
  }
}
