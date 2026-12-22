# Behavior Lab V1

The live behavior controller consumes an intent and coordinates the existing
animation player, Expression Lab, Living Idle and the shared audio player.
No backend, streaming platform, LLM, TTS calls or asset modifications are
included. The default voice mode is V2 for new settings.

## Preview workflow

1. In Lip Sync, upload a voice file. Leave lip sync enabled. The audio stays local.
2. Open Behavior. Choose Sitting for a seated preview, if desired.
3. Click Greeting, then Talking or Thank you during playback. The voice and lip
   sync continue without seeking or restarting. Try Laugh or Surprised mid-speech
   to interrupt. Turn off the voice checkbox for silent tests.
4. Listening gives an acknowledgment nod and remains attentive until another
   intent. Stop returns to idle. The controller enables Living Idle and auto blink.
5. Leave the tab to release behavior control. Manual labs remain independent.

## Contract and ownership

`src/engine/behavior/BehaviorController.ts` is independent of React and VRM.
`run({ intent: 'greeting', emotion: 'happy', intensity: 0.7, speak: true })`
is an example request. The caller may omit emotion and intensity to use defaults.
The host supplies the currently loaded voice through the existing audio player.
All clips used by the controller are preloaded before the controls are enabled.
No bone commands are exposed in the intent contract.

| Intent | Action | Completion |
| --- | --- | --- |
| idle | Relaxed, mild smile and Living Idle | Persistent |
| greeting | Happy and Wave | Talking rest if speech remains, then idle |
| talking | Relaxed and approved hands-together clip | Audio completes, or three-second silent demo |
| listening | Gentle smile and Nod | Listening until interrupted |
| thinking | Neutral, gaze offset and Thinking | Idle after a short hold |
| laugh | Happy and Laugh | Idle after a short hold |
| thankYou | Happy and Thank You | Talking rest if speech remains, then idle |
| surprised | Surprised and reaction clip | Idle after a short hold |

The latest intent wins for animation and expression. With voice enabled,
switching among Greeting, Talking and Thank You preserves an active or pending
behavior-owned utterance. The same audio element and lip sync envelope continue
without seeking, stopping or replaying. A speech request after playback ends
starts a new utterance from the beginning. Non-speech intents, silent requests,
Stop and releasing the lab still interrupt the voice. Manual audio playback is
stopped when an intent takes ownership. Speech clips play once even if the
audio lab had Loop enabled. Speech may begin alongside a gesture. The
controller observes actual audio playback and animation state, then returns
to Idle after a 0.45 s hold. The viewer calls update inside its existing loop.
No additional timers advance skeletal animation.

Crossfades use a snapshot of the last composed skeletal pose, including
interruptions during a previous crossfade. The outgoing pose holds while
the incoming clip advances. This avoids a cut for disjoint bone sets and
preserves the existing idle contribution on unaffected bones. Switching
models discards the transition snapshot and rebinds the current clip to the
new model. This version has no physical collision solver, continuous
outgoing clip playback during a crossfade, or layered additive clip stack.
The artistic quality of transitions across all outfits still needs review.

## Storytelling

Try the six single gestures under Playground → Behavior → Storytelling.
With voice enabled, selecting another storytelling gesture keeps the current
utterance playing. The Animation tab exposes the motion tracks for scrubbing. Delighted also
contains authored facial and gaze cues, layered over the selected expression.
The Behavior tab adds the episode expression and the return to Talking.

An episode segment can set an optional `gesture` in addition to its `intent`
and `emotion`. It replaces the opening movement once. The rest of the
recording uses the same talking pose and lip sync. Ordinary viewer responses
ignore these cues. With no gesture selected, playback is unchanged.

| Gesture | Movement |
| --- | --- |
| `gentleLean` | Lean towards the listener to share a detail. |
| `reflective` | Look down briefly, then reconnect as the head comes up. |
| `empathetic` | Tilt and soften into a single nod. |
| `softChuckle` | Two light pulses of diminishing size. Pair with happy for a short closed-eye smile. |
| `curious` | Tip the head and lift the chin for a question. |
| `delighted` | Brief full-body joy with hand IK and closed-eye smile; use once at a genuine joyful reveal. |

Select just a few moments in an episode. Cues start with the audio segment,
so place an important line at the start of its own segment for closer timing.
