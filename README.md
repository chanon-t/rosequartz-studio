# RoseQuartz Studio

An AI character livestream studio built with React, TypeScript and Three.js, featuring Airina
(the RoseQuartz **v1.1B Smile** models). It began as a port of the RoseQuartz Character
Playground and keeps that page intact as a technical workspace. Characters, voices, outfits,
scenes and live sessions come from the RoseQuartz backend
([rosequartz-api](https://github.com/chanon-t/rosequartz-api)); the Playground and the offline
export still run fully locally (no CDN, local Noto Sans Thai font).

| Page | Purpose |
| --- | --- |
| **Characters** (`#/characters`) | Backend character catalog, registry outfits, voice profiles and audition |
| **Scenes** (`#/scenes`) | Backend scene catalog (Lavender Hour, simple stage), compatible poses and cameras, output frame, lighting |
| **Playground** (`#/playground`) | The approved labs: expressions, morphs, gaze, motion, animation, lip sync, behavior, presets |
| **Live Simulation** (`#/live`, default) | Backend session with mock viewers: Mock AI (no cost) or Real AI |
| **Live Studio** (`#/studio`) | Real TikTok LIVE session: real audience events, Mock AI or Real AI, connector status and controls |
| **LIVE History** (`#/history`) | Review stored sessions, events, decisions, response latency, audio and export |
| **Broadcast output** (`#/output`) | Clean program for TikTok LIVE Studio or OBS via a session Broadcast URL: scene, avatar, camera, speech and optional portrait podcast captions |
| **Story player** (opened from Live Simulation) | Operator-only 9:16 recording window for prepared episodes |
| **Settings** (`#/settings`) | Backend connection, renderer information and local data |

All pages share one avatar runtime (one Viewer, one WebGL context, one render loop), so
switching pages never reloads Airina. See [docs/architecture.md](docs/architecture.md).

- Vite 8, React 19 (Strict Mode), TypeScript (strict)
- three **0.187.0** (r187) and @pixiv/three-vrm **3.6.1**, the same versions as the reference, deduped to one Three.js instance
- GLTFLoader + VRMLoaderPlugin + MToon, OrbitControls, plus the original CPU fallback renderer

## Quick start

```bash
npm install
cp .env.example .env   # VITE_API_BASE_URL=http://localhost:8080 (the rosequartz-api origin)
npm run dev            # http://localhost:5173
npm run setup          # optional: bundled VRMs for the Playground wardrobe and offline export
```

Characters, Scenes and Live Simulation need the backend running (`npm run start:dev` in
rosequartz-api) with its assets imported; models and the Lavender Hour scene are downloaded from
the asset registry through signed URLs and verified by SHA-256. The frontend holds no credentials.

## Sign-in

Every page, the broadcast output included, opens with a login page when the backend requires
authentication (`AUTH_ENABLED=true`, the default; see the backend's README for `AUTH_USERNAME`,
`AUTH_PASSWORD_HASH` and `AUTH_JWT_SECRET`). There is one operator account and no registration.

- The access token is kept in `sessionStorage`: it survives reloads of the same tab, but not new
  tabs or a restarted browser. It is never put in a URL.
- When the token expires (12 hours by default) or the backend answers 401, the Studio returns to
  the login page. **Sign out** is at the bottom of the navigation. A running live session and its
  broadcast output keep running; sign in again to rejoin it.
- The broadcast output does not use this sign-in: it uses the session's Broadcast URL (below).
- Requests to the backend carry `Authorization: Bearer …`; signed storage URLs never do. Session
  updates use a fetch-based SSE client because `EventSource` cannot send headers.
- With a backend running `AUTH_ENABLED=false` (local development only), the Studio skips the login
  page. The portable offline HTML never asks for a sign-in.
- Production (Vercel): set only `VITE_API_BASE_URL` to the Cloud Run URL, and add the Vercel origin
  to the backend's `CORS_ORIGINS`. Never put credentials in `VITE_*` variables: they are public.

## Commands

| Command | What it does |
| --- | --- |
| `npm run setup` | Extracts the approved VRMs from the private ZIP into `public/characters/rosequartz/` and checks their SHA-256 digests. Idempotent. |
| `npm run dev` | Dev server with React Strict Mode and hot reload |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Vitest unit and behaviour tests |
| `npm run build` | Typecheck, then production build into `dist/` |
| `npm run preview` | Serves `dist/` locally (http://localhost:4173) |
| `npm run test:e2e` | Playground browser checks (`#/playground`) in local Google Chrome against `vite preview` and the dev server (needs `npm run build` first; add `-- --offline` to also test the in-app offline export) |
| `npm run build:offline` | Builds the portable single-file HTML in `dist-offline/` |
| `npm run check` | typecheck + test + build |

## Model assets (private)

The VRM files are private and never committed (see `.gitignore`). The setup script looks for
`RoseQuartz-Smile-VRM.zip` in `reference/`, then the project root, then `../reference/`.
You can also pass a path:

```bash
npm run setup -- --zip /path/to/RoseQuartz-Smile-VRM.zip   # or ROSEQUARTZ_VRM_ZIP=/path npm run setup
npm run setup -- --force                                   # re-extract
```

It extracts **only** these three entries. It refuses unexpected names and unsafe paths, verifies
size and SHA-256, and writes each file atomically. The bytes are never modified.

| ID | Label | File | SHA-256 |
| --- | --- | --- | --- |
| `sweet` (default) | Sweet Poison | `RoseQuartz-SweetPoison-v1.1B-Smile.vrm` | `43ac4d11…b385c` |
| `maid` | Maid | `RoseQuartz-Maid-v1.1B-Smile.vrm` | `51c17fe2…afff6` |
| `base` | Original | `RoseQuartz-v1.1B-Smile.vrm` | `20a9ffd5…f3a71` |

The full digests are in `src/data/characters.ts`. Models are fetched on demand, through relative
URLs (`characters/rosequartz/<file>`), when an outfit is chosen. This works under `dev`,
`preview` and sub-folder hosting.

**After a fresh clone**, put the ZIP back in `reference/` (or anywhere, then pass `--zip`) and
run `npm install && npm run setup`.

## Portable offline HTML

```bash
npm run build:offline
open -a "Google Chrome" dist-offline/RoseQuartz-Playground-Smile.html
```

This builds the app from source and inlines the JS, CSS, fonts and icon. It also embeds the
three outfits in the reference's packed format: one shared bin of de-duplicated GLB
bufferViews, one bin per outfit, gzip and base64. Packing is self-checked: every outfit must
reassemble byte for byte. The output (~29 MiB) opens from disk with no server.

In a production build (`npm run preview`), **Help → Download offline HTML** produces the same
file inside the browser tab. The button is hidden in `npm run dev`, because the dev server
serves unbundled modules. The original HTML is only a reference and is never reused for the
export.

## Starting a podcast

Interactive podcasts in Live Simulation and Live Studio wait for **Start narration**.
Connect TikTok to open conversation in a real LIVE. Welcome viewers and answer comments
with the usual live instruction. The story starts after the current reply finishes.
Use **Pause after segment** and **Resume narration** to take a break.

To record an episode on its own, choose **Interactive podcast** and a prepared episode
in **Live Simulation**, then **Play story only**. Allow pop-ups. Capture the new
window's content and audio. The player requests a portrait window and always maintains
a 9:16 frame. It uses the selected presentation, character, outfit, camera and stored
audio. It makes no live session, audience, AI or speech generation requests.
Sign-in and network access to the episode library are still required.

The player gives you three seconds of clean lead-in after loading and holds the
final illustration. Click **Play story** if the browser blocks sound. Press **R** in
the player for a fresh take. Close it to return to the setup preview.
Recording is done by your screen recorder.

## Portrait podcast captions

In Live Simulation or Live Studio, select **Interactive podcast**, **Full-screen illustration** and **9:16**.
The presenter sits at the bottom of the frame. **One-line narration subtitles** is on by default.
Set it before starting the session and use the new broadcast URL. An existing URL containing
`captions=0` keeps captions off.

The player fits Thai phrases to the available width and estimates their timing from the
current clip’s playback position and duration. Pauses within a recording can shift the timing.
Existing prepared episodes work without generating new audio. Audience replies, other layouts
and other aspect ratios stay caption-free.

## Live Simulation (Phase 5.2: backend sessions)

1. Open **Live Simulation**. The side panel shows the session setup: **AI engine**, character,
   outfit, voice, scene, pose, output (9:16 or 16:9) and camera. The preview shows the output.
   - **Mock AI** is the no-cost developer mode: deterministic backend decisions and text-only
     replies in the operator panel.
   - **Real AI** uses real Jev decisions, Gemini replies and TTS (paid), still with mock viewers.
     It needs `ALLOW_REAL_AI=true` on the backend; a refused start is reported and never falls
     back to mock.
2. **Start simulation** loads the selected registry assets first, then creates the backend session
   (`assetMode: registry`) and stages its visual snapshot.
3. Send events with the quick actions or **Custom event**, or start the **Auto audience** (Calm,
   Lively, Rush). These only generate events; the backend queues and answers them.
4. The feed shows each event's backend status (Queued, Deciding, Answered, Ignored, Blocked…). The
   line under the preview shows the response being performed (intent, emotion, audio or subtitle).
   **Inspector** shows the session, backend counters and queue, recent responses and avatar state.
5. **End** stops playback immediately and ends the session. A session already active elsewhere is
   shown with an **End it** action.

Playback follows the backend acknowledgement contract (`playing` when playback really starts,
`completed` when it finishes, `failed` when it cannot). See [docs/architecture.md](docs/architecture.md).

## Live Studio and broadcast output (Phase 5.2: TikTok LIVE)

Needs the backend's read-only TikTok connector (`TIKTOK_LIVE_ENABLED=true`; see the backend's
`docs/tiktok.md`). Nothing here logs into TikTok, posts or streams video: start the LIVE in TikTok
(or OBS) yourself.

1. In **Live Studio**, enter the TikTok account username, choose the character, outfit, voice,
   scene, camera and engine, and press **Prepare LIVE**. This creates the session but does not
   connect to TikTok; you can do it before starting your actual LIVE.
2. **Attach the output.** The **Broadcast output** panel immediately creates a **Broadcast URL**.
   Copy it into TikTok LIVE Studio (*Add source → Link*, 1080 × 1920) or OBS (*Browser Source*,
   1080 × 1920, “Control audio via OBS”). Check the framing inside the streaming app.
   The output needs no sign-in, plays audio, drives lip sync and acknowledges each response;
   Live Studio remains a muted monitor. Avoid leaving **Open output** in a separate browser
   window when testing in TikTok: only one output owns audio. Wait for *Output connected*.
3. **Test speech** (Real AI only, one paid TTS call per click; no LLM): play a fixed Thai
   utterance using the session’s selected voice. Confirm the volume and lip sync in
   TikTok LIVE Studio. The test does not enter audience events, conversation history or live
   response counts. Mock AI allows a visual-only preview without paid calls. You can repeat
   the test after playback completes or fails.
4. When ready, start the actual LIVE in TikTok LIVE Studio, then click **Connect TikTok** in
   RoseQuartz and wait for *Connected*. The same session and Broadcast URL stay in use, without
   reloading the source. Connect waits for test speech to finish. If the connection fails, use
   **Reconnect** for the same room. The feed now shows real events and the inspector shows
   connector counters.
5. **End** ends the session and invalidates its Broadcast URL (the actual TikTok LIVE itself
   keeps running). Before connecting, **Cancel preview** does the same without starting intake.
   Leaving or reloading Live Studio detaches the monitor only; it rejoins the prepared/running
   session when you return. **Regenerate** replaces the URL, and **Revoke** ends access.
   Neither is needed during the preview-to-live transition.

**Broadcast URL security.** `#/output?session=…&token=rqb_…` carries a session-scoped broadcast
token, separate from the operator login. It lives in the URL fragment (never sent with the page
request), is moved to the output's `sessionStorage` and removed from the address bar, and is sent
only as an `Authorization` header to `/v1/broadcast/sessions/<id>/…`. It can read only that
session's rendering data, assets and audio, and acknowledge playback; it expires after 12 hours,
on **Revoke**/**Regenerate**, or when the session ends. Treat the URL like a password while it is
active: anyone with it can watch the output.

## LIVE History

Open **Broadcast → LIVE History** after a session ends. Only TikTok sessions with a recorded
room ID (successfully connected) appear; simulation, preview-only and never-connected sessions
are hidden. Review captured events and comment coverage, linked speech and reactions, timing
samples, errors, and the searchable timeline. Pre-LIVE test speech is excluded from the
timeline, metrics and JSON export. History reads the existing authenticated GET endpoints and
pages by record ID; it filters the latest 200 LIVE-mode sessions and loads up to 20,000
records per stream, with explicit partial-history warnings. Refresh snapshots active sessions.
Counts describe captured interactions, not official TikTok audience or earnings analytics.
Historical connector disconnect/reset events were not persisted, so the page cannot replay them.

Recorded response audio can be replayed locally (when still retained in storage) without
synthesizing speech or sending acknowledgements. **Export JSON** contains the review summary
and records with viewer identities replaced by local aliases; comment and reply text may
still contain personal details. Review it before sharing. No prompts, broadcast tokens or
audio URLs are included.

## Motion Lab: Living Idle (Phase 3.1)

The **Motion** tab adds a procedural idle: breathing, weight shifts, head movement, shoulder,
arm and finger motion, eye micro-saccades and glances, and VRM spring-bone physics for hair and
clothing.

- It is **off by default**, so the Expression Lab behaves exactly as before.
- It provides On/Off, Pause/Resume, Reset, Motion speed, Overall intensity and per-category
  intensities.
- Toggles cover Automatic gaze, Automatic blinking and Spring bone physics.
- There are three profiles (Calm, Friendly, Attentive), and settings can be exported or imported
  as `rosequartz.idle-motion` JSON.
- Settings persist under the `rosequartz.motion.v1` key in this browser.
- Expressions, blinks, vowels, gaze controls and saved presets all work while it runs.
- Outfit switches keep both the expression and the idle settings.

Architecture, the frame pipeline, gaze priority and a tuning guide for Astra are in
[docs/motion.md](docs/motion.md).

## Animation Lab

The **Animation** tab plays skeletal animations on the current outfit.

- Library list with search and category filter, then Play/Pause, Stop, Replay, Loop, Playback
  speed, a Timeline scrubber (current time / duration) and Reset pose.
- **Import VRMA** loads a local `.vrma` file, validates it, retargets it to the current VRM's
  normalized humanoid and previews it at once. Imported files are stored in this browser's
  IndexedDB (never in localStorage, never uploaded) and can be deleted from the list.
- Two sources: VRMA files, and keyframe or procedural clips written in code
  (`src/data/animations/clips/`). Permanent VRMA files go in `src/assets/animations/` and are
  committed to Git.
- **Sitting Idle** in the Animation tab seats Airina, selects Bust and turns on Living Idle.
  Choose **Talking → Play** to hold the hands together in front when standing or on the lap
  when seated. Leave Loop on between sentences. Enable Living Idle for breathing and gaze
  when standing. The hands settle once, even across loop boundaries.
- **Wave**, **Nod**, **Shake Head**, **Thinking**, **Thank You**, **Laugh** and **Surprised**
  are one-shots. **Explaining** is the former Talking Gesture, now a one-shot by default.
  If you saved Loop for that clip, switch Loop off to play it once.
  The two Diagnostic clips remain available for engine checks.
- **Stop** and **Reset pose** keep the seat. Switch Sitting Idle off to stand up again.
  A clip that animates the hips or legs switches back to standing. Sitting is available on
  Sweet Poison, Maid and Original. It is off on a fresh page load.
- Choose an expression separately (try Happy with Laugh). Talking moves the upper
  body only. You can play voice audio independently in the Lip Sync tab.
- Ownership: Living Idle owns the body when no animation plays. An animation takes over the
  bones it uses (with a short fade), idle keeps the rest, and idle takes over again when the
  animation ends. Facial expressions, blinking, gaze and vowels are independent.
- Playback continues across outfit switches. Loop and speed choices per animation persist
  under `rosequartz.animations.v1`.

The authoring guide (file locations, schema, keyframes, rotation conventions, previewing and
testing across outfits) is [docs/animation.md](docs/animation.md).

## Lip Sync

The **Lip Sync** tab plays a local audio file (WAV, MP3, M4A, or OGG where the browser
supports it). Play a voice recording, turn on Loop and switch between **V1 · Volume**
and **V2 · Vowels** without restarting playback. Both use the same loudness settings.

- **V1 · Volume** opens the A shape with the voice.
- **V2 · Vowels** is the default for new settings. It estimates a blend of A, E, I, O and U from the audio spectrum.
  Five bars show the weight sent to each mouth shape. Use clean speech for comparisons.
  Results vary with the voice, music and background noise.

- **Audio player**: Upload/Replace, Remove, Play/Pause, Stop, Replay, a timeline, Loop and
  Volume. Audio stays in the tab. It is never uploaded or saved, and it is gone after a reload.
- **Lip sync settings**: an on/off switch, so you can compare while the audio keeps playing,
  plus Sensitivity, Noise gate, Full opening level, Maximum mouth opening, Attack, Release
  and Reset to defaults. Tuning persists under `rosequartz.lipsync.v1`, and the defaults are
  in `src/data/lipsync.ts`.
- **Live monitor**: audio level (RMS) and mouth opening (0 to 100%) meters, updated at about
  12 Hz.
- Both modes apply speech on top of the selected expression. Happy
  talks with a closed smile and smiling eyes, Relaxed with a gentle smile, and Angry and Sad
  keep their brows and eyes. Silent gaps close the mouth.
- Stopping, pausing or removing the audio restores the exact expression. Presets, thumbnails
  and Compare are unaffected.
- It is independent of Living Idle and body animations (start Talking yourself), and it keeps
  playing across outfit switches.

Architecture, the signal path, tuning and future TTS hooks are in
[docs/lip-sync.md](docs/lip-sync.md).

## Behavior Lab (Phase 3.3 + 5)

Choose **Behavior**, optionally switch on Sitting, then try Greeting, Talking,
Listening, Thinking, Laugh, Thank you or Surprised. Each action selects an
expression and an existing clip. Load a voice in Lip Sync to test speech.
A new intent interrupts the current action, with a smooth pose transition.
Speech runs once, and a greeting or thank-you gesture flows into Talking if
the voice is still playing. Listening stays active until another action.
Stop returns to Idle. Leaving the tab releases behavior ownership.

See [docs/behavior.md](docs/behavior.md) for the intent contract and integration.

## Saved presets and data transfer

Presets use the same browser-local keys as the reference: `rosequartz.lab.v1.rose` for the
bundled outfits, and `rosequartz.lab.v1.<model title>` for local VRMs. Input is sanitised,
legacy smile saves are converted, and unreadable data is never deleted. Browser storage is tied
to an origin. Presets saved in the old HTML (`file://`) are not visible at
`http://localhost:5173`. To move them: **Saved → Export JSON** in the old app, then
**Import JSON** in the new one (`rosequartz.expression-lab` v1).

## Project layout and engine boundaries

```
src/engine/      framework-independent: no React imports
  Viewer.ts          scene, camera presets, VRM load/dispose, initial arm pose, lighting, gaze,
                     auto-blink, interpolation, thumbnails, snapshots, single render loop
  expressions.ts     raw mapping, split, lids (mouth/eyelid blending), scaling, frame evaluation
  SoftwareRenderer.ts  CPU fallback when WebGL 2 is unavailable
  background.ts, camera.ts, assets.ts (bundled/offline/local byte sources), types.ts
  motion/            MotionController, MotionLayer, IdleMotion (procedural idle), noise, types
  animation/         AnimationPlayer (playback, ownership, fades), clips (keyframe/procedural
                     samplers + validation), vrma (VRMA loader), types (schema)
  audio/             AudioPlayer (local file, single Web Audio graph), AudioAnalyzer (RMS and spectrum),
                     LipSyncController, vowels (shape estimation), mouth (expression blending)
src/data/        characters (approved outfits), expression catalogue, preset storage/import/export
  lipsync.ts         lip sync tuning defaults, ranges, expression mouth table, storage
  motions/idle.ts    Living Idle profiles and tuning values (Calm, Friendly, Attentive), JSON I/O
  animations/        library registry (auto-discovers clips/ and src/assets/animations/),
                     clips/ (code-authored animations), imported.ts (IndexedDB VRMA store, prefs)
src/assets/animations/  permanent project VRMA files (+ optional JSON sidecars)
src/runtime/     AvatarRuntime (the shared Viewer, model reuse, staging) + React provider/slot
src/api/         typed backend client (VITE_API_BASE_URL) and contract types
src/assets/      registry.ts: signed-URL asset downloads, SHA-256 checks, in-memory cache
src/live/        framework-independent live client: mock event sources, BackendLiveSession
                 (SSE, events, acks), ResponsePlayback (owner/follower), createLiveRuntime,
                 output (broadcast output URL), connector (TikTok status wording)
src/studio/      backend catalog, SessionConfig + selection, scene runtimes, runtime profiles,
                 persisted studio store
src/app/         studio shell (navigation) and hash router
src/pages/       Characters (+ characters/VoiceSettings), Scenes, Playground,
                 Live Simulation (+ live/ components), Live Studio, BroadcastOutput, Settings
src/data/live/   mock audience (names, comments, gifts)
src/playground/  React UI: Playground (state + commands), Stage (viewport, wardrobe, scene, dock),
                 panels (Presets, Morphs, Gaze, Saved), MotionPanel (Motion Lab),
                 AnimationPanel (Animation Lab), LipSyncPanel (Lip Sync), labState
src/offline/     GLB packer + portable HTML assembler (Node script and in-browser)
scripts/         setup-assets, build-offline, e2e
tests/           Vitest suites
public/licenses/ three.js, three-vrm and Noto Sans Thai (OFL) license texts
```

- **React owns UI state and commands.** The pure reducer in `labState.ts` holds weights,
  intensity, gaze, opening, tracking and transition. Commands send targets to the viewer with
  `viewer.target(weights, gaze, ms)`. Per-frame values (interpolation, blinking, tracking) stay
  inside the viewer and never go through React state.
- **One viewer, one canvas pair, one loop.** The studio creates one `Viewer` through
  `AvatarRuntime`, and pages borrow its canvases through `RuntimeSlot`. The `Viewer` creates its
  own background and 3D canvases inside a host element. `dispose()` cancels the animation frame, disconnects the
  ResizeObserver, removes listeners, disposes OrbitControls, the VRM and the renderer, and
  removes the canvases. That makes Strict Mode double mounts, hot reload and remounts safe.
  Model loads carry a token, so a superseded or post-dispose load is discarded
  (`StaleLoadError`).
- **Bundled versus third-party models.** RoseQuartz outfits drive the raw `Fcl_*` morphs with
  the reference lid and mouth rules and leave the VRM preset bindings unused, so nothing is
  applied twice. Local VRMs use VRM expressions (`@happy`, …) and their own framing height.
- **Motion.** `viewer.motion` (a `MotionController`) applies motion layers relative to the
  captured reference pose. React only sends commands: `configureIdle()`, `setIdleEnabled()`,
  `setIdlePaused()` and `resetIdle()`. New layers implement `MotionLayer`. See
  [docs/motion.md](docs/motion.md).
- **Animation.** `viewer.playAnimation(id, clip, options)`, `stopAnimation()`,
  `setAnimationPaused()`, `seekAnimation()`, `setAnimationSpeed()`, `setAnimationLoop()`,
  `resetPose()` and `onAnimationState(fn)` (about 10 Hz progress, not per frame). Playback
  runs inside the same render loop as idle. Definitions live in `src/data/animations/`, so
  adding an animation never touches the viewer or React. See
  [docs/animation.md](docs/animation.md).
- **Lip sync.** `viewer.setMouthLayer(layer)` attaches a runtime mouth layer (a
  `LipSyncController`). The viewer calls it once per frame in its own loop and applies its
  mouth to the expression for that frame only. Audio objects live outside React, and the
  panel polls meters at about 12 Hz. See [docs/lip-sync.md](docs/lip-sync.md).

Debug and test hooks: `?debug=1` exposes `window.__rosequartz` (viewer and runtime diagnostics), and
`?renderer=cpu` forces the CPU fallback.

## License notices

three.js (MIT), three-vrm (MIT) and Noto Sans Thai (SIL OFL 1.1) notices are in `public/licenses/` and
are copied into every build. Legal comments are kept in the JS bundle, and the offline HTML
carries the notices in a trailing comment, as the reference does.


## Director console

Live Studio and Live Simulation support optional per-session **Live instruction** during
setup, editable after creation. Save an empty instruction to clear it. Updates apply to
the next decision and never alter the character profile or speech already in flight.
The **Director command** control sends a private one-time request to the backend queue.
In LIVE it is enabled after TikTok connects; simulation allows a no-cost Mock AI rehearsal.
Commands wait for the current response and then run ahead of audience events, without
interrupting sound. Mock AI acknowledges text-only; Real AI generates/moderates/synthesizes
speech normally. The operator feed shows command status; LIVE History shows actual connected
broadcasts, private commands, linked replies and instruction revisions. Audience counts
exclude the director. JSON export includes private session instructions and command text;
review before sharing. Neither the command nor the instruction is rendered on the broadcast.

### Audience guardrails

Live Simulation and Live Studio display the backend's per-viewer comment moderation reasons (repeat, flood, disruptive behavior, temporary reply cooldown, injection and safety). LIVE History has a Guardrail filter and breakdown, and includes server-derived prior-comment counts and cooldown deadlines in the timeline and JSON review. Cooldowns are only within the active session and do not issue TikTok moderation commands. Use Mock AI to rehearse duplicate/flood handling without provider calls; use Real AI to manually verify the tone of friendly banter and intentional-disruption classification.
