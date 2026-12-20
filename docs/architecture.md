# Studio architecture (Phase 5.2: backend integration)

RoseQuartz Studio has three kinds of work in separate pages. **Studio** covers assets: Characters, Scenes and the
Playground workspace. **Broadcast** covers operation: Live Simulation (mock viewers) and Live Studio (real TikTok LIVE), plus the
broadcast output page for OBS. **Settings** holds the
backend connection, renderer information and local data. A hash router (`src/app/router.ts`) shows one page at a time.

The backend (`rosequartz-api`) is the single source of truth for characters, voice profiles, outfits, scenes, live
sessions, events and AI responses. Its `docs/api.md` and `docs/assets.md` define the contracts; `src/api/types.ts`
mirrors them. The Studio renders, stages, generates mock audience events and performs responses.

```
                    ┌──────────── rosequartz-api (VITE_API_BASE_URL) ─────────────┐
                    │ characters · visual profiles · voices · scenes · assets     │
                    │ sessions · event queue · decisions · replies · TTS          │
                    └──────▲───────────────▲──────────────────▲───────────────────┘
       catalog (GET)       │   events (POST)│   SSE snapshots  │ acks, audio, end
                           │               │                  │
 src/studio/catalog.ts ────┘   src/live/BackendLiveSession.ts ┘
 src/assets/registry.ts  ── signed URL → GCS bytes (SHA-256 verified, in-memory cache)
```

## API client (`src/api`)

- `client.ts` is the only module that talks to the backend. `API_BASE` comes from `VITE_API_BASE_URL` (default
  `http://localhost:8080`). Failures become `ApiError` with `disconnected`, `conflict` (409) and `unavailable` (503)
  flags; messages come from the backend's error body and never contain credentials.
- No provider keys, GCP credentials or service-account material exist in the frontend.
- **Operator sign-in** (`auth.ts`, `src/app/AuthGate.tsx`, `src/pages/LoginPage.tsx`). The access token from
  `POST /v1/auth/login` is kept in `sessionStorage` (per tab, copied into windows the tab opens, cleared when the
  browser closes) with an expiry timer. `withAuth`/`apiFetch` add `Authorization: Bearer` only to backend URLs
  (`API_BASE` or API-relative paths), never to signed GCS URLs. Any 401 from the backend clears the token. A
  `BroadcastChannel` carries sign-out to the other Studio windows.
- `AuthGate` wraps every Studio route (not the broadcast output, which uses a broadcast token; see below). On load it calls `GET /v1/auth/me`: 200 with
  `authEnabled: false` skips the login page; a 401 shows it. Nothing behind the gate is mounted while signed out:
  no avatar runtime, session client or playback owner. Signing in mounts the page once; token checks never remount
  it, so speech is never restarted and no second owner appears. When the backend is unreachable at start-up, a
  stored token is kept and pages show their usual disconnected states.
- **Session streams** use `AuthEventStream` (`sse.ts`), a fetch-based SSE reader with the same surface as
  `EventSource` (readyState, open/error callbacks, named events, automatic reconnection with backoff, plus a 15 s
  stall watchdog), because `EventSource` cannot send headers and tokens must not go in URLs. A 4xx ends the stream
  as `EventSource` would; `BackendLiveSession` then reconciles through `GET /state` as before, so response
  deduplication and the acknowledgement contract are unchanged.

## Catalog and selection (`src/studio`)

- `catalog.ts` loads health, characters and scenes once per tab (`useCatalog()`), and `refresh()` reloads them.
- `SessionConfig` (`session.ts`, persisted by `store.ts`) stores the operator's choices **by backend ID**: character,
  outfit, scene, pose, camera preset, aspect, voice profile and AI engine. Empty IDs mean "catalog default".
- `resolveSelection()` validates the config against the catalog and returns a `Selection` (character, outfit,
  profiles, voice, scene, runtime, compatible poses and cameras, problems). Nothing names a specific character: the
  default is the first active character, its visual profile's default outfit and the first usable scene.
- `profiles.ts` maps `expressionProfileId` and `motionProfileId` to existing engine behavior:
  `airina-smile` → RoseQuartz morph rules (`ModelSource.rose`), `airina-idle` → Airina's tuned Living Idle with seated
  staging. Unknown IDs fall back to `vrm-standard` (VRM expressions only) and `vrm-humanoid` (shipped calm idle,
  standing), so a new character never inherits Airina's face morphs or pose tuning.

## Assets (`src/assets/registry.ts`)

- `assetBytes(ref)` resolves `GET /v1/assets/:id/versions/:v/download` **on every fetch** (signed URLs are never
  stored), downloads the bytes, and checks size and SHA-256 against the registry. An expired or rejected signed URL
  (400/401/403) is resolved again once; a URL within 30 s of expiry is refreshed before use.
- Verified bytes stay in a small LRU (160 MB) keyed by `assetId@version`, so outfit switches and page changes
  reuse them. Versions are immutable, so the cache cannot serve stale bytes.
- `registryModel()` turns an outfit's VRM ref into a `ModelSource` (`key: asset:<id>@<version>`). The parser
  receives a copy of the cached bytes.

## Scenes (`src/studio/scenes.ts`)

Scenes are dispatched by their `runtime` type, never by ID:

| Runtime | Renders | Cameras framed |
| --- | --- | --- |
| `simple` | Plain gradient stage, background swatches | close (face) · medium (bust) · wide (body) |
| `lavender-v1` | Baked Lavender Hour room, seated at the desk | close · medium (Desk) · wide (Room) |
| `glb` | Not supported in this version (shown disabled) | — |

`lavender-v1` loads its baked JSON from the scene's registry asset (`registryRoom()`, format-checked). The
`Lavender` room accepts a `RoomSource`; the Viewer replaces a loaded room only when the source key differs. The
bundled `lavender.json` remains for the Playground and the offline export. Camera presets the runtime cannot frame
(the backend's `live` preset) are not offered. Seated-only runtimes require a motion profile with seated staging.
Adding a runtime is one entry in `RUNTIMES` plus its renderer.

## One avatar runtime for every page

```
RuntimeProvider (React)  ─ creates ─▶  AvatarRuntime (src/runtime, no React)
                                         ├─ Viewer (one WebGL context, one render loop, one VRM)
                                         ├─ load(source): reuses a model that is loaded or loading (by key)
                                         ├─ stage(look): model → room → pose → light → Living Idle → camera
                                         ├─ source: the loaded ModelSource (the Playground keeps it)
                                         ├─ reset(): neutral baseline before a page takes over
                                         └─ behaviorClips(): the Behavior Controller clips, loaded once
RuntimeSlot (React) ─ attach(host) ─▶ moves the Viewer's canvases into the current page
```

- A `StageLook` carries the model source, the room source (or null), seating, frame, light, orbit and the motion
  profile's idle configuration. `stage(look, { requireRoom })` rejects instead of falling back to the plain stage,
  which Live Simulation uses before starting a session.
- The Playground keeps whatever model the shared runtime already shows (often a registry outfit). Its wardrobe and
  local-file loading still use the bundled VRMs (`npm run setup`) and work offline.

## Live Simulation (`src/live`, framework independent)

```
ManualEventSource / AutoEventSource  (event generators only)
        │ LiveEventInput → toEventInput()
        ▼
BackendLiveSession ── POST /sessions/:id/events ─────────────▶ backend queue + decisions + reply + TTS
        ▲  SSE /stream snapshots (GET /state after errors)  ◀──── state.currentResponse
        │
ResponsePlayback ── intent + emotion + speak → BehaviorController (existing)
                 ── audio → AudioPlayer → LipSyncController (existing)
                 ── acks: playing → completed | failed
```

- **Start**: the selection's assets are staged first (`requireRoom`), then `POST /v1/sessions` with `mode: test`,
  the chosen `engine` (`mock` or `ai`) and `configuration.assetMode: registry`. The returned
  `characterSnapshot.visual` (model, profiles, scene and asset versions) is staged and used for the whole session,
  never the mutable character settings. If the snapshot cannot be staged, the session is ended.
- **No fallback**: Real AI requests that the backend refuses (503) are shown as "Provider unavailable"; the Studio
  never switches to mock. A 409 shows the active session with an **End it** action. Another active session is
  also detected when the page opens.
- **Snapshots**: `BackendLiveSession` follows the SSE state stream (`event: snapshot`). On stream errors it shows
  *Reconnecting* or *Disconnected*, reconciles with `GET /state`, and stops local playback as soon as the session
  is ended or failed (for example by an acknowledgement timeout). The event feed and response history are paged
  from `/events` and `/responses` after snapshots (coalesced).
- **Playback contract** (`ResponsePlayback`):
  - Only a `ready` response whose ID was never performed starts; IDs are remembered for the session, so duplicate
    snapshots, reconnects and React renders cannot replay audio. A response already `playing` elsewhere is never
    replayed.
  - Audio responses: fetch audio → `AudioPlayer.load` → `behavior.run({ intent, emotion, speak: true })`.
    `playing` is acknowledged when the browser actually plays; `completed` after the audio ends. Load failure
    (15 s) or audio that never starts (6 s) acknowledges `failed`.
  - Silent responses (mock text or reactions): `speak: false`; `playing` when the behavior starts, `completed`
    after the subtitle reading time or reaction (gestures may run up to 4 s longer).
  - Acknowledgements for one response are sent strictly in order; network or 5xx failures retry the same request,
    never the playback. Ending a session stops playback immediately and sends no acknowledgement.
  - Behavior is semantic only. The Behavior Controller keeps the active voice across its own speech transitions,
    and playback calls `run()` once per response, so audio is never reset mid-speech.
- The backend owns scheduling: there is no frontend response queue.

## Live Studio and the broadcast output

Live Studio uses the same pieces as Live Simulation (`BackendLiveSession`, `ResponsePlayback`, `createLiveRuntime`,
the session setup, event feed and inspector). Only the event source differs: a live session (`mode: live`,
`tiktokUsername`) receives real events from the backend's TikTok connector; the Studio sends none. Its snapshots add
`connector` (state, safe error code, retry, counters), shown independently of the response status, with the backend's
disconnect and reconnect routes.

**Broadcast access.** The output runs inside TikTok LIVE Studio, OBS or a separate browser, so it cannot use the
operator's sign-in. Live Studio's **Broadcast output** panel (`src/pages/live/BroadcastAccessPanel.tsx`) issues a
session-scoped broadcast token right after the live session starts (`POST /sessions/:id/broadcast-access`; also
regenerate and revoke) and builds `#/output?session=ID&token=rqb_…`. The full URL is kept in the operator tab's
`sessionStorage`, so it can be copied again without rotating; the backend stores only a hash. The panel polls the
access and playback-lease status (*Output connected*). Opening the output uses `noopener`, so it inherits nothing
from the operator tab.

`src/api/broadcast.ts` reads the token from the fragment once, keeps it in `sessionStorage` for reloads and strips it
from the address bar. Its client sends the token only as `Authorization: Bearer` and only to
`/v1/broadcast/sessions/<id>/…` (signed GCS URLs get no header; other API paths are refused locally). A 401/403 with
`reason` (`revoked`, `expired`, `session_ended`, `invalid`, `wrong_session`) shows a standby message; the output never
shows the operator login. `BackendLiveSession` takes a `LiveTransport` (operator API or broadcast client) and the asset
registry an `AssetSource`, so the output reuses the same session, playback and asset code.

**One playback owner, decided by the backend.** Separate apps and browsers cannot coordinate locally, so each session
has a server-side playback lease:

| Session | Owner (plays audio, drives lip sync, acknowledges) | Others |
| --- | --- | --- |
| Test (Live Simulation) | the Live Simulation tab (operator acknowledgements) | none |
| Live (Live Studio) | the broadcast output holding the session's lease | other outputs (silent mirrors); Live Studio (muted monitor) |

- Every output claims the lease on load and every 5 s (`POST …/playback/claim`). The holder renews it; the others
  mirror and take over only when it has expired (15 s) or was released (page closed, token rotated or revoked).
  Claims and releases of one page run in sequence, so a reload releases before it claims again.
- Only the holder acknowledges (`…/responses/:id/ack` with its `leaseId`); the backend rejects anyone else, and
  rejects operator acknowledgements for live sessions.
- A follower (`ResponsePlayback` with `role: 'follower'`) performs only a response the owner has already started
  (`playing`), with a muted copy of the audio for lip sync (volume is applied after the analyser), and never
  acknowledges. Opening, closing or reloading Live Studio therefore never duplicates or resets speech.
- A new owner (takeover, reload, rotation) acknowledges a response that is already `playing` but that it never started
  as `failed` (`playback_interrupted`) instead of replaying it; response IDs are deduplicated as before.
- The output follows exactly the session in its URL: it stages the session's visual snapshot (camera, pose, aspect
  ratio) before following its SSE stream, and shows “The live session has ended.” afterwards. Light and caption
  settings travel in the URL, since a streaming app's browser has its own storage.
- If a response stays `ready` for 8 s, Live Studio warns that no output is playing responses (the backend fails the
  session after two minutes without an acknowledgement).

## Voices (`src/pages/characters/VoiceSettings.tsx`)

Voice profiles are edited on the Characters page and saved with `PUT /v1/characters/:id` (the exact backend body:
`characterInput()`). Providers come from `GET /v1/tts/providers`; voices from `GET /v1/tts/voices` (search, Cartesia
language filter and `nextCursor` paging); manual provider voice IDs are always allowed; Gemini profiles carry a
voice instruction. **Audition** calls `POST /v1/tts/preview` (paid, needs `ALLOW_REAL_AI=true`) and plays the WAV/MP3
on its own audio element, never through a live session. The default voice changes only when the operator picks
another one.
