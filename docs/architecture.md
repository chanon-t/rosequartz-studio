# Studio architecture (Phase 5.0 + 5.1)

RoseQuartz Studio has three kinds of work in separate pages. **Studio** covers assets: Characters, Scenes and the
Playground workspace. **Broadcast** covers operation: Live Simulation now, Live Studio later. **Settings** holds the
renderer information and local data. A hash router (`src/app/router.ts`) shows one page at a time.

## One avatar runtime for every page

```
RuntimeProvider (React)  ─ creates ─▶  AvatarRuntime (src/runtime, no React)
                                         ├─ Viewer (one WebGL context, one render loop, one VRM)
                                         ├─ load(): reuses an outfit that is loaded or loading
                                         ├─ stage(look): outfit → room → pose → light → Living Idle → camera
                                         ├─ reset(): neutral baseline before a page takes over
                                         └─ behaviorClips(): the Behavior Controller clips, loaded once
RuntimeSlot (React) ─ attach(host) ─▶ moves the Viewer's canvases into the current page
```

- The Viewer's canvases are moved into the page that is showing (`RuntimeSlot`). They are never recreated, so
  switching pages does not parse a VRM again or open a second WebGL context. On pages without a 3D view the
  canvases are detached, and the Viewer skips its frame work (`!canvas.isConnected`).
- Each page describes a `StageLook` and calls `runtime.stage(look)`. Characters uses a plain stage, standing, with
  orbit. Scenes and Live Simulation use the session's scene, pose and camera. Live Simulation turns orbit off,
  because the preview is program output.
- Page-owned avatar services (audio player, lip sync layer, Behavior Controller) are created when the page mounts
  and disposed when it unmounts, so only one audio track ever exists. The Playground keeps its own, unchanged.
- The approved engine (`src/engine`) gained two neutral hooks only: the detached-canvas skip and
  `AudioPlayer.prime()`, which creates the audio graph inside the Start click. No expression, motion, animation,
  room or model code changed.

## Session configuration

`SessionConfig` (`src/studio/session.ts`) describes what goes on air: character, outfit, scene, pose, camera preset
and output aspect. The default is Airina, Sweet Poison, Lavender Hour, sitting, Desk camera, 9:16. It does not
mention event sources. The persisted studio store (`src/studio/store.ts`) holds the session and the avatar light,
so Characters, Scenes and Live Simulation always agree. `SessionSetup` (`src/pages/live/SessionSetup.tsx`) only
edits a `SessionConfig`, so Live Studio can reuse it.

## Live pipeline (`src/live`, framework independent)

```
ManualEventSource ─┐
AutoEventSource ───┼─ emit(LiveEventInput) ─▶ LiveSessionController.ingest()
(TikTok source) ···┘                              │  DecisionProvider.decide(event, context)
                                                  │     ignore · merge into a waiting plan · respond
                                                  ▼
                                   queue: priority, per-kind caps, expiry
                                                  │  one plan at a time, 450 ms gap
                                                  ▼
                                   AvatarPerformer (BehaviorPerformer)
                                     ├─ BehaviorController.run({ intent, emotion, intensity, speak })
                                     ├─ AudioPlayer: paired audio for fixed lines (single track)
                                     └─ subtitle text and timing
                                                  ▼
                               Viewer loop: expression, animation, Living Idle, lip sync
```

| Module | Role |
| --- | --- |
| `events.ts` | `LiveEventInput` (join, comment, like, gift, follow), `LiveEvent` (adds id, origin, source, arrival time), and the `LiveEventSource` interface |
| `mockSources.ts` | `ManualEventSource` (operator controls) and `AutoEventSource` (seeded generator with Calm, Lively and Rush paces; `stop()` clears its timer at once) |
| `decisions.ts` | `ResponsePlan`, the `DecisionProvider` interface and the rule-based `MockDecisionProvider` |
| `speech.ts` | `SpeechLibrary`: Thai lines by category, templates and optional paired audio |
| `performer.ts` | `AvatarPerformer` interface and `BehaviorPerformer` |
| `LiveSessionController.ts` | Session lifecycle, ingestion, scheduling, statistics, event status trail and snapshots |
| `createLiveRuntime.ts` | Connects the pipeline to the shared `AvatarRuntime` |

A future TikTok adapter implements `LiveEventSource`, and a future LLM provider implements `DecisionProvider`. A
TTS speech source would replace the paired-audio branch of the performer. The controller, queue and performer
stay the same.

### Scheduling rules

- **Speech is never interrupted.** A plan runs to completion. Events that arrive meanwhile are decided and
  queued. Only non-speech reactions, such as a nod, can be cut short by a more important plan.
- **Priority:** big gift 60, gift 50, follow 40, operator line 35, like milestone 30, comment with a topic 20,
  welcome 15, chat 10, nod 5, like reaction 3. Equal priorities run in arrival order.
- **Merging:** joins merge into a waiting welcome ("Mochi, Yuki และอีก 2 คน"). Follows merge the same way.
  Repeated gifts of the same kind from one viewer become one combo thank-you.
- **Throttling:** at most 3 waiting comments (the oldest is dropped), 1 welcome, 1 follow thanks, 1 like
  reaction, and 10 plans in total. Waiting plans expire: chat after about 12–25 s, welcomes after 15 s, gifts
  after 90 s.
- **Likes:** counted silently. Every 40 likes Airina gives a quiet smile and nod, with a 20 s cooldown, and only
  when she is free. Every 300 likes she thanks everyone aloud.
- **Welcomes:** each viewer is welcomed once per session, with a 12 s cooldown between welcome greetings.
- **Comments:** keywords select a topic (hello, how are you, name, compliment, question). Ordinary chat gets a
  spoken reply only when Airina is free and has not talked in the last 8 s. Otherwise she gives a listening nod,
  or reads the comment without answering when she is busy.
- **Idle:** when nothing is waiting, a held pose returns to natural Living Idle after 0.9 s.

### Event status trail

Every event is shown as received, then one of: **ignored** (with the reason), **queued** (also when merged), then
**responding**, **done** or **dropped** (queue cap, expiry or session end). The Runtime Inspector shows the counters,
the queue with priorities and deadlines, the avatar's behavior, expression, animation and speech, and the last
decisions.

### Speech and subtitles

- No TTS or network calls are made. A response is subtitle-only unless its library line has paired audio.
- Audio can be paired only with a line whose text contains no placeholders. The line is locked while it has
  audio. When the audio plays, the subtitle shows that exact line.
- Paired audio uses the page's single `AudioPlayer`. It loads only when nothing is playing, and the Behavior
  Controller plays it with `speak: true`. Subtitle-only responses always use `speak: false`, so audio that is
  already loaded is never replayed with the wrong text.
- Speech in Thai always calls the character Airina.
- Airina's voice pack (`npm run voice`, `scripts/generate-voice.ts`) is rendered offline, once per fixed line,
  with the `[น่ารักสดใส]` style prefix (sent to the TTS only). `src/live/voicePack.ts` loads
  `voice/airina/manifest.json` and pairs files with library lines by exact text. `SpeechLibrary.next()` prefers voiced
  lines in a category when any exist.
