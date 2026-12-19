# Audio lip sync

Play a local voice file in the **Lip Sync** tab. Switch modes during playback or
use **Replay** to compare the same line. V1 uses the A mouth shape. V2 divides the
same mouth weight among A, E, I, O and U based on the sound of the voice. The five
bars under the mode selector show the individual speech weights before the model
applies expression overrides. Both modes run locally.

## Architecture

```
src/engine/audio/            framework-independent, no React
  AudioPlayer.ts             one <audio> element + one Web Audio graph per player
  AudioAnalyzer.ts           AnalyserNode → RMS and optional spectrum on demand
  vowels.ts                  spectrum → normalized vowel mix
  LipSyncController.ts       RMS → mouth weight (gate, mapping, smoothing, clamp); MouthLayer
  mouth.ts                   speakingWeights(): mouth weight → expression weights
  types.ts                   AmplitudeSource, LipSyncConfig, ExpressionMouth, MouthLayer
src/data/lipsync.ts          default tuning, slider ranges, expression mouth table, storage
src/playground/LipSyncPanel.tsx   Lip Sync tab (player, settings, live monitor)
```

Audio graph (created on the first Play, which is a user gesture, so autoplay rules are met):

```
<audio src=blob:…> → MediaElementSource ─┬→ AnalyserNode   (lip sync input, before volume)
                                         └→ GainNode (Volume) → speakers
```

- Each player has one element and one graph, so playback is never duplicated. Replacing the
  file reuses both.
- The analyser taps the signal **before** the volume gain. Speaker volume, including 0%,
  doesn't change the lip sync.
- Files play from an object URL. It is revoked on replace, remove and unmount. Nothing is
  uploaded or stored, and the audio is gone after a reload.
- A format the browser can't decode is rejected when loaded, with a toast.

### Frame pipeline

The Viewer owns one generic hook, `viewer.setMouthLayer(layer)`, and calls it from its
existing render loop. There's no extra `requestAnimationFrame`:

1. The viewer calls `layer.update(dt)` to read RMS and update the opening and vowel mix.
2. Body motion and skeletal animation advance on a separate timeline.
3. Blink timing and expression interpolation (unchanged).
4. While `layer.active`, the current expression weights pass through `layer.apply()`. The
   result is used for this frame only and never stored, so presets, the lab state and
   thumbnails are unaffected. Compare mode skips the layer and stays neutral.
5. The approved RoseQuartz rules (`lids()` in `expressions.ts`) run as before, then the VRM
   update and raw morphs are written last.

While the layer is active, the viewer renders every frame, even with Living Idle and
animations off. When it becomes inactive (pause, stop, end, lip sync off, audio removed),
one more frame restores the exact expression. The layer is kept across model loads, so
switching outfits keeps talking. The CPU fallback works too, at its lower frame rate.

### Signal path

```
waveform → RMS (1024-sample window ≈ 21 ms)
  → noise gate:      max(0, rms − gate)
  → mapping:         ÷ (fullOpen − gate) × sensitivity, clamped to 0…1
  → smoothing:       env += (target − env) × (1 − e^(−dt/τ)),  τ = attack if opening, else release
  → maximum clamp:   min(env, maxOpen)
  → mouth weight 0…1
```

The smoothing is exponential on real `dt`, so it behaves the same at 30, 60 or 120 fps.
Opening (attack) is faster than closing (release), which hides syllable-level jitter
without lagging behind speech onsets.

### V2 vowel estimation

`vowels.ts` reads a 1024-sample FFT from the existing analyser only when V2 is
enabled and the signal clears the gate. Bin widths follow the AudioContext sample
rate. Six bands from 120 to 3250 Hz provide relative energy measurements. Higher
resonances favour E and I, lower ones favour O and U, and A retains the remaining
weight. The overlap allows intermediate shapes. Thresholds are animation heuristics
tuned with Thai speech from the Cookie voice. They do not identify exact phonemes
or predict lip closures for consonants.

The controller smooths the mix with a 38 ms time constant. Weak or hissy frames
hold the previous shape. During a pause the loudness envelope decays, then the
mix resets to A at rest. Seeking or replacing the file clears previous analysis.
The viewer caps its frame step at 1/30 second, so slow rendering can delay release.

The preset order is `aa`, `ee`, `ih`, `oh`, `ou`. On RoseQuartz these drive
`Fcl_MTH_A`, `Fcl_MTH_E`, `Fcl_MTH_I`, `Fcl_MTH_O`, `Fcl_MTH_U`. The sum of
the speech weights equals the capped envelope. Aperture still varies by vowel.

### Expression blending (`mouth.ts`)

While speaking (RoseQuartz models):

- **Manual mouth shapes** (A, I, U, E, O, Close) give way to the current speech mix. They come back when lip sync stops.
- **Happy**: the smile opening is forced to 0, which gives the approved closed smile with
  smiling eyes and brows. The existing `lids()` rule then makes room for speech, scaling
  the smile mouth so smile + vowel ≤ 1. Silent gaps show the closed smile.
- **Relaxed**: handled the same way by `lids()`. It stays a gentle smile that talks.
- **Angry / Sad**: the whole-face morph is split into brow, eye and mouth (the existing
  `split()`). Brows and eyes stay, and the closed emotional mouth gives room to speech
  by the same rule.
- **Surprised**: its open mouth is replaced during speech (`EXPRESSION_MOUTH` value 0), so
  silent gaps close the mouth instead of hanging open.
- **Neutral**: plain talking.
- Expression intensity, manual morphs other than mouth shapes, blinking, winks and gaze are
  untouched.

Third-party VRMs use their available vowel presets. Try V1 if only `aa` is available.
Their expression `overrideMouth` settings still apply: some models block the mouth while
`happy` is on.

## Tuning parameters

Defaults are in [src/data/lipsync.ts](../src/data/lipsync.ts). Changes made in the panel are
saved under `rosequartz.lipsync.v1` (`{ version: 1, config }`), and **Reset to defaults**
returns to the file values. Older settings without a mode open in V2. An explicitly stored mode is preserved.

| Parameter | Default | Effect |
| --- | --- | --- |
| Mode | V2 · Vowels | Select V1 · Volume for the single-shape version. |
| Sensitivity | 1.0× | Gain after the gate. Raise it for quiet recordings. |
| Noise gate | 0.015 RMS | Below this is silence. Raise it if breaths or background noise move the mouth. |
| Full opening at | 0.18 RMS | RMS that reaches a fully open mouth (before the clamp). Lower it for a livelier mouth. |
| Maximum mouth opening | 70% | Hard upper limit. Keeps loud speech from looking shouted. |
| Attack | 45 ms | How fast the mouth opens. |
| Release | 100 ms | How fast it closes. Longer is softer, but can look like mumbling. |

`EXPRESSION_MOUTH` in the same file sets how much of each emotion's own mouth stays while
speaking.

The **Live monitor** shows the input RMS (scale 0 to 0.3) with markers for the gate and for
the level that reaches full opening after sensitivity, plus the resulting mouth opening (0 to
100%) with the maximum marker. A good setting has the level bar crossing the gate on every
syllable and rarely pinning the mouth at the maximum.

## Future TTS integration

- `LipSyncController` only needs an `AmplitudeSource` (`playing`, `rms()`).
  `controller.setSource(src)` swaps it without touching the Viewer.
- TTS that returns a file or blob: `player.load(blob, 'tts')` and `player.play()`. Everything
  else stays the same.
- Streamed TTS: create an `AudioAnalyzer` on the same `AudioContext`, connect the stream
  node to it before its gain, and wrap it as an `AmplitudeSource`. Provide `spectrum()` for V2. Sources
  that only report RMS fall back to A.
- Phoneme or viseme lip sync later: implement `MouthLayer` with per-vowel weights. The
  viewer hook and the expression rules stay the same.
- Body animation is deliberately not triggered by audio. A future behaviour controller can
  start Talking clips through `viewer.playAnimation()` independently.
