# Animation authoring guide

This guide is for whoever creates and refines RoseQuartz animations (Astra). You can add
animations without touching `Viewer.ts`, the engine or any React component. The engine plays
whatever the library registers.

## 1. Where animations live

| What | Where | In Git | Notes |
| --- | --- | --- | --- |
| Keyframe or procedural clips written in code | `src/data/animations/clips/*.ts` | yes | one file per animation, `export default` |
| Permanent VRMA files | `src/assets/animations/*.vrma` (+ optional `*.json` sidecar) | yes | bundled by Vite and loaded when first played |
| VRMA files imported in the browser | IndexedDB `rosequartz-studio` → `animations` | no | per browser origin; use for previews and experiments |
| Per-animation Loop/Speed choices and the selection | localStorage `rosequartz.animations.v1` | no | small JSON only, never animation data |

The registry is [src/data/animations/index.ts](../src/data/animations/index.ts). It picks up
new files automatically through `import.meta.glob`, so there's no list to edit. After adding a
file, the dev server reloads and the animation appears in the **Animation** tab.

Animation data is kept apart from the character assets. Nothing here reads or writes the VRM
files.

## 2. Registering an animation

### Keyframes (most gestures)

See `gesture-wave.ts` for a complete gesture. Copy it under a new filename, use a new
stable ID, and tune the poses and times. The example below illustrates the raw schema.

```ts
import type { KeyframeAnimation } from '../../../engine/animation/types.ts'

const clip: KeyframeAnimation = {
  id: 'gesture.wave',          // stable, unique; used for saved prefs; never rename once shipped
  name: 'Wave',
  description: 'Friendly hand wave with the right hand.',
  category: 'Gesture',         // drives the category filter
  duration: 2.4,               // seconds
  source: 'keyframes',
  loop: false,                 // default Loop toggle
  speed: 1,                    // default playback speed
  tags: ['greeting', 'hand'],  // searchable
  status: 'ready',             // 'template' = listed but not playable, 'diagnostic' = engine test
  fade: 0.25,                  // optional fade in/out in seconds (default 0.25)
  space: 'offset',             // 'offset' (default) or 'absolute', see §3
  interpolation: 'smooth',     // default easing between keys: 'smooth' | 'linear' | 'step'
  tracks: {
    rightUpperArm: [
      { t: 0,   rot: [0, 0, 0] },
      { t: 0.5, rot: [0, 0, -70] },
      { t: 1.9, rot: [0, 0, -70] },
      { t: 2.4, rot: [0, 0, 0] },
    ],
    rightLowerArm: [
      { t: 0.5, rot: [0, 40, 0] },
      { t: 0.8, rot: [0, 60, 0], ease: 'linear' },
      { t: 1.1, rot: [0, 40, 0] },
    ],
  },
}
export default clip
```

Keyframe rules (checked at load time; a broken clip shows as **Invalid** in the list with the
reason, and a console warning):

- `t` is in **seconds**, inside `0 … duration`, strictly increasing.
- Bone names are VRM 1.0 humanoid names: `hips`, `spine`, `chest`, `upperChest`, `neck`,
  `head`, `leftShoulder`, `leftUpperArm`, `leftLowerArm`, `leftHand`, finger bones such as
  `leftIndexProximal`, legs, and so on. Missing optional bones (for example `upperChest`) are
  skipped quietly.
- `rot` is `[x, y, z]` in **degrees**. `pos` is `[x, y, z]` in **metres**, and only on `hips`.
- Before the first key a bone holds its first value. After the last key it holds the last
  value.
- `ease` on a key sets the easing of the segment that **ends** at that key. Without it, the
  clip's `interpolation` applies. Rotations always use quaternion slerp, so there's no gimbal
  flipping between keys.

### Procedural (code-driven, for loops and noise)

```ts
import type { ProceduralAnimation } from '../../../engine/animation/types.ts'

const clip: ProceduralAnimation = {
  id: 'example.gesture', name: 'Example gesture', description: '…', category: 'Talking',
  duration: 3, source: 'procedural', loop: true, speed: 1, tags: [], status: 'ready',
  bones: ['rightUpperArm', 'rightLowerArm'],   // bones this clip owns
  evaluate(t, pose) {                           // t in seconds, 0 … duration
    pose.rotate('rightLowerArm', 0, 30 + 8 * Math.sin(t * 2.1), 0)  // degrees, offset space
  },
}
export default clip
```

`evaluate` must be a pure function of `t`, because seeking and replaying call it with any time.
Bones listed in `bones` but not written in a frame return to the reference pose for that frame.

### VRMA files

1. Export the animation as **VRM Animation (.vrma)**, for example from VRoid Studio, Blender
   with the VRM add-on, or UniVRM.
2. To try it out, open the **Animation** tab and choose **Import VRMA**. It plays straight away
   and is stored in this browser.
3. To make it permanent, copy the file into `src/assets/animations/` and, if you like, add a
   sidecar JSON with the same name (see the README in that folder) for the id, name,
   category, loop, speed and tags. Without a sidecar the id is `project.<filename>`.

Only rotation and hips translation tracks of humanoid bones are played. Expression and lookAt
tracks in a VRMA are ignored on purpose (the face stays with the Expression Lab), and the
import message lists what was ignored.

## 3. Rotation and coordinate conventions

All animation data targets the **normalized humanoid** of three-vrm. That's the same for every
outfit and for VRM 0.x/1.0 models, which is why one clip plays on Sweet Poison, Maid and
Original without changes.

- **Axes (character space):** +Y is up, the character faces **+Z** (towards the default
  camera), and her **left** is **+X**.
- **Euler order:** `XYZ` (three.js default), angles in degrees, applied as a local rotation of
  the bone.
- **Right-hand rule** on each axis, which gives:
  - `+X` pitches forward/down (head nod down, spine bend forward);
  - `+Y` yaws towards her left (head turns to her left, which is the viewer's right);
  - `+Z` rolls towards her right side for the head and spine. For the arms, raising the
    **left** arm sideways is `+Z` and raising the **right** arm sideways is `−Z`.
- **Mirroring left↔right:** `(x, y, z) → (x, −y, −z)`. For example, the left elbow bends with
  `−Y` on `leftLowerArm` and the right elbow with `+Y` on `rightLowerArm`.
- **Space:**
  - `offset` (default for keyframes and procedural clips): the rotation is applied **on top of
    the relaxed reference pose** captured after loading, which has the arms down rather than
    in a T-pose. `[0, 0, 0]` means "stay in the relaxed pose". This is the easiest space to
    author in.
  - `absolute`: the rotation **replaces** the bone's normalized rotation. `[0, 0, 0]` means
    the T-pose rest. VRMA files are always absolute.
- **Hips position:** metres. In `offset` space it's added to the reference hips position. VRMA
  hips motion is scaled by the model's hips height relative to the animation's rest hips
  height.

### Airina's seated gestures

The shared [acting helpers](../src/data/animations/acting.ts) convert arm directions and
finger shapes to ordinary normalized keyframes once, when the library loads. Author the
right arm in chest coordinates with +Y up, +Z toward the camera and +X to the viewer's
right. The left arm mirrors these directions. Each beat sets shoulder-to-elbow, elbow-to-wrist
and wrist-to-fingertip directions plus the palm normal and a finger shape. Use `lap` at
the ends of a clip and `lift` as a waypoint. For a loop, match the first and last poses.
Keep the head, finger, hand and torso beats slightly staggered.

[Talking](../src/data/animations/clips/talking.ts) (`talking.rest`) loops continuously.
Start it once for a conversation and drive expressions and vowels independently. Its hands
move with the chest. To preserve contact, both shoulders and arms stay at full weight
after the entry fade. Only the chest and head have repeating keys.

- `fadeWeight(bone, progress)` shapes the handover independently of clip time. Progress
  runs from 0 to 1 on entry and back to 0 on stop. The supporting hand settles first.
- `poseOverride(outfit, seated)` can supply precomputed local rotations for a subset of
  the owned bones. They replace the sampled rotations before blending, including while
  paused. Standing Talking adjusts the right thumb for Sweet Poison and the right arm
  for Original’s wide cuffs. Seated Talking raises both forearms over the Maid apron.
  Returning `undefined` keeps the original tracks.

For a hand that should come to rest between phrases, see [Explaining](../src/data/animations/clips/talking-gesture.ts)
and [Wave](../src/data/animations/clips/gesture-wave.ts). Wrap the clip in
[`phraseArms`](../src/data/animations/phrasing.ts) and give each arm its own ordered,
non-overlapping phrases. Each phrase has a list of beats in clip seconds and a `rise`
and `fall` duration in seconds. Leave room for both ramps and at least 0.12 s between
beats for the fingers to follow. The wrist and fingers follow the elbow both during
the gesture and as the arm blends back to the current standing or seated pose.

The optional third argument to `phraseArms` controls the resting arm. For each side,
supply ordered `[time, weight]` pairs starting at `[0, 0]` and ending at
`[clip.duration, 0]`. A weight of 0 leaves the arm in its current posture. A weight
around 0.4 adds a slight bend toward `loose`. Use `loose` at the ends of the active
phrases too when the resting weight is nonzero. The active gesture takes precedence
at full strength. Omit the side to return fully to the base pose between phrases.

To keep breathing visible, set `clip.rotationWeight` for the chest and shoulders
before calling `phraseArms`. The helper handles the arm, wrist and finger weights
and opts the whole clip into continuous rotation curves. Other clips keep their
original easing.

The [seated pose](../src/data/motions/seated.ts) is a persistent base beneath the clip
player. Hips and legs stay planted. Breathing, gaze and head motion continue, with less
idle movement on the arms. The Animation tab temporarily enables Living Idle and switches
to Bust. Leaving the seat restores the previous idle switches unless the user changed them
in Motion. Loading a local VRM or playing an animation with hip or leg tracks leaves the seat.
Enabling the seat stops an incompatible clip. The switch is session-only.

The stool and [lap drape](../src/engine/motion/seatPreview.ts) are viewer-only. For the three
bundled outfits we clone the affected garment geometry, shape the lower panels over the
thighs and bind those vertices to the pelvis. Leaving the seat restores the original
geometry and disposes the preview objects. This fit assumes the bundled rig, fixed knees
and a front-facing live camera. There is no general cloth simulation or hand IK.
Check the cuffs, apron and hands when tuning large movements or changing the outfits.

## 4. Previewing

1. `npm run dev` and open the **Animation** tab.
2. Select the animation. Use **Play / Pause**, **Stop**, **Replay**, the **Loop** toggle, the
   **Playback speed** slider and the **Timeline** scrubber. Dragging the timeline while nothing
   plays starts a paused preview at that time, which is handy for checking a single key.
3. **Reset pose** stops playback and resets idle in the selected sitting or standing pose.
4. Use the Face, Bust and Full body camera buttons and orbit to check from several angles. Arm
   and hand work is easiest to judge in Full body.
5. Edits to a clip file hot-reload. Press **Replay** to see the new version.

The two **Diagnostic** entries (bone check, procedural sway) only exist to show that playback
works. Delete or ignore them once there are real animations.

## 5. How playback interacts with Living Idle and the face

A simple ownership model, applied once per frame in `MotionController`:

1. The selected sitting or standing pose is restored and Living Idle adds its offsets if enabled.
2. The active animation then **overwrites the bones it owns** (`tracks` keys, `bones` for
   procedural clips, or the tracks present in a VRMA). It blends from the idle pose with a
   fade weight (default 0.25 s in and out).
3. Bones the animation doesn't own keep the idle motion. For example, breathing and sway
   continue in the spine during a wave if the wave only owns the right arm.
4. When a one-shot animation ends, it holds its last frame, fades out and gives control back
   to idle. Loops run until **Stop**.
5. Facial expressions, blinking, winks, vowels, gaze and saved presets are separate and work
   during any animation. The eyes compensate idle head movement only, not head motion from an
   animation.
6. Starting another animation **crossfades** from the last displayed skeletal pose over the incoming fade duration. Outgoing-only bones return to the current idle pose, incoming-only bones fade in, shared bones interpolate with quaternion slerp. Rapid interruption snapshots the composed pose. A fade of zero still cuts. The outgoing pose is held during the transition while the incoming clip advances.
7. Spring bones (hair, skirt) are simulated while idle or an animation is active. The
   **Spring bone physics** switch in the Motion tab applies to both.
8. With Sitting Idle and Living Idle off and no animation playing, the viewer goes back to the original static
   Expression Lab path.

To affect fewer bones, own fewer bones. Keep `bones` and `tracks` to what the gesture really
needs, so idle stays alive everywhere else.

## 6. Testing across the three outfits

1. Play the animation in Sweet Poison (Face and Full body).
2. Open the outfit menu and switch to **Maid**, then **Original**, while it plays (turn Loop
   on). Playback continues on the new model from the same time, with the current expression
   and idle settings.
3. Check for clipping against hair and clothing. Each outfit has different sleeves, skirt and
   hair physics. Animations don't change the models, so fix clipping in the animation (smaller
   angles), never in the VRM.
4. Repeat with Living Idle on (Motion tab) and with a strong expression such as Happy, to
   check the combined look.
5. If you use local VRMs (**Open VRM**), the same clip also plays on third-party models.

## 7. Engine API (for future phases)

`Viewer`: `playAnimation(id, clip, { loop, speed, fade, at, paused })`, `stopAnimation(fade)`,
`setAnimationPaused`, `seekAnimation`, `setAnimationSpeed`, `setAnimationLoop`,
`animationState()`, `resetPose()`, `onAnimationState(fn)` (state changes plus about 10 Hz
progress, never per frame).

Clips are `ClipData` objects (`src/engine/animation/types.ts`) that sample a pose at time `t`.
Phase 3.3 implements crossfades between clips with existing bone ownership. See
[behavior.md](behavior.md) for intent-level playback. Arbitrary additive clip stacks and IK remain future work.
