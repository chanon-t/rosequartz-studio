# Living Idle: motion architecture and tuning guide

Phase 3.1 adds a procedural idle prototype and the motion infrastructure that later
animation layers will use. The character assets are untouched. All motion is applied at
runtime to the normalised VRM humanoid bones.

Skeletal animation clips (Phase 3.2) run through the same `MotionController`. The
active clip overwrites only the bones it owns, on top of the idle pose. See
[animation.md](animation.md).

## Files

| File | Role |
| --- | --- |
| `src/engine/motion/types.ts` | `IdleConfig` schema (units and meaning of every parameter) |
| `src/engine/motion/MotionLayer.ts` | `MotionLayer` interface and `MotionFrame` (per-bone offsets, gaze, blink requests) |
| `src/engine/motion/IdleMotion.ts` | The procedural idle layer: breathing, sway, head, arms, hands, eyes |
| `src/engine/motion/MotionController.ts` | Reference pose capture, layer update, pose application, enable/pause/reset/restore |
| `src/engine/motion/noise.ts` | Seeded PRNG, smooth value noise, critically damped smoothing |
| `src/data/motions/idle.ts` | **Tuning values**: Calm / Friendly / Attentive, JSON import/export, local persistence |
| `src/playground/MotionPanel.tsx` | Motion Lab UI |

The engine has no RoseQuartz-specific numbers. Every value lives in `src/data/motions/idle.ts`.

## How motion is applied

1. After a model loads, the viewer sets the relaxed arm pose. `MotionController.attach()` then
   captures each normalised bone's local rotation and position as the **reference pose**.
2. Each frame, the layers write small Euler offsets into a `MotionFrame`. The controller sets
   `bone = reference × offset`. Nothing accumulates, so there is no drift over time.
3. Disabling restores the captured reference exactly and resets the spring bones. Reset restarts
   the layers from time 0 with the configured seed.
4. Optional bones that a model lacks are skipped.
5. Switching outfits re-captures the reference on the new model. The idle settings and the
   current expression are kept.

Layers are summed, which is valid for the small angles of procedural motion. A real blending
engine (weights, masks, clips) can replace this later behind the same `MotionLayer` interface.

## Frame pipeline (Viewer)

There is still one `requestAnimationFrame` loop. While Living Idle is **off**, the original
static pipeline runs unchanged: it renders on change and calls `vrm.update(0)`.

While it is **on**, the viewer renders every frame with `dt = min(elapsed, 1/30 s)`. Time
resets after a hidden tab, so there is no jump.

1. Body and head motion (`MotionController.update`, time scaled by Motion speed, 0 while paused)
2. Blink timing: seeded intervals, an optional double blink, and a possible blink when a glance starts
3. Expression interpolation (unchanged)
4. Gaze composition (priority below) and eye counter-rotation for head movement
5. Expression manager values and lookAt yaw/pitch
6. `humanoid.update` → `lookAt.update` → `expressionManager.update` → node constraints →
   **spring bones once, with dt** → materials. This is the same order as `VRM.update()` in
   three-vrm 3.6.1.
7. Raw RoseQuartz `Fcl_*` morphs are written last, so VRM expressions cannot overwrite them.
8. Render

Thumbnails use the reference pose and never step physics or motion time. Snapshots only render
the current frame. Note: in three-vrm, a spring update with `delta = 0` still applies inertia,
so the extra `vrm.update(0)` calls are avoided while idle runs.

### Gaze priority

1. **Compare** (hold): neutral face, eyes centred, no automatic eye motion.
2. **Look at camera**: eyes track the camera, plus micro-saccades.
3. **Manual gaze** (pad, sliders, or a preset with a gaze, any non-zero value): the manual
   direction, plus micro-saccades.
4. **Automatic gaze** (gaze centred, Automatic gaze on): occasional glances, partly followed by
   the head, plus micro-saccades.

In every mode except Compare, the eyes counter the idle head rotation. A target therefore stays
put while the head moves (approximation: yaw and pitch only).

### Blinking

**Automatic blinking** is one shared setting, toggled from either the Gaze panel or Motion Lab.
With idle off, it uses the original timing (2.8–6.65 s). With idle on, it uses
`blink.interval` and `blink.doubleChance`. Manual blink and wink sliders and the lid rules for
Happy and Relaxed are unchanged.

## Tuning guide for Astra

The fastest loop is this:

1. Open **Motion**, choose a profile, and adjust the live sliders.
2. Click **Export JSON**, then edit the numbers in the file.
3. Click **Import JSON** to try the edited file.
4. When a profile is approved, copy its values into `src/data/motions/idle.ts`.

The sliders change only the category `intensity` multipliers, plus speed and overall intensity.
Every detailed amplitude and timing is in the JSON (`rosequartz.idle-motion` v1).

Conventions:

- Angles are radians: 0.01 rad ≈ 0.6°. Times are seconds. `breathing.rate` is breaths per
  minute.
- Intervals are `[min, max]`. Each event picks a random time in that range, which is why motion
  does not look rhythmic.
- The same `seed` and settings replay the same event sequence. Change `seed` for another
  variation.
- Imported numbers are clamped to 0–100, and unknown keys are ignored.

Useful starting points:

| Want | Change |
| --- | --- |
| Calmer breathing | `breathing.rate` ↓, `breathing.chest` ↓ |
| Breathing moves the head | `breathing.neckCompensation` → 0.9–1 |
| More or less weight shifting | `sway.hipsRoll`, `sway.shiftInterval` |
| Head looks restless | `head.tiltInterval` longer, `head.drift` ↓, `head.smoothing` ↑ |
| Friendlier head tilts | `head.tiltRoll` ↑ |
| Hands too open or too closed | `hands.curl`, `hands.curlSpread` |
| Eyes glance away too often | `gaze.glanceInterval` longer, `gaze.glanceX` ↓ |

Feet stay planted because the hips only rotate (they are never translated) and the upper legs
counter-rotate. Keep `sway.hipsRoll` and `sway.hipsYaw` small (below about 0.03), or the feet
start to move visibly.

## Known limitations

- Prototype values: none of the motion has been artistically approved yet.
- The thumb axes are a best guess for the normalised rig. If the thumb bends the wrong way,
  check `ThumbProximal` and `ThumbDistal` in `IdleMotion.ts` (signs only).
- Eye counter-rotation ignores head roll and the VRM lookAt range curves.
- Layer offsets are summed Euler angles. That is fine for idle, but not a general blending
  solution.
- The CPU fallback renders at half resolution while idle runs and is much slower. It is meant
  for visual checks only.
- Spring physics runs only while Living Idle is on, so the static Expression Lab baseline is
  unchanged.
