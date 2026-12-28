# SNOW ME MASTI — System Architecture

> **Note:** For the complete advanced physics system (modular shared engine, `@react-three/rapier` 3D world, anti-cheat, dual snow trails, and `F3` debug visualizer), see [docs/PHYSICS.md](docs/PHYSICS.md).

This document describes the repository layout and legacy multiplayer room flow. The renderer has since been upgraded from Canvas 2D to Three.js / React Three Fiber + `@react-three/rapier`, and MongoDB Atlas account persistence is supported alongside in-memory live rooms.

## 1. High-level design

- **Frontend:** React 19 + Vite + React Router, Socket.IO client, Framer Motion, Lucide icons, and a top-down **Canvas 2D** race renderer. Styling is plain CSS (with Tailwind directives available in `frontend/src/styles.css` and feature stylesheets in `frontend/src/styles/`).
- **Backend:** Node.js + Express + Socket.IO. All live room state lives in memory in a `RoomManager` instance owned by the single backend process.
- **Shared package:** `@snow-me-masti/shared` supplies constants, trail/map geometry, pure skater physics, socket event names and Zod payload validators. Both the server simulation and browser prediction use the same `stepRacer` physics module so their movement rules stay in sync.
- **Transport:** Socket.IO with acknowledgement callbacks for commands and broadcasts for room state; REST is limited to health, map catalogue and room summary endpoints.

```mermaid
flowchart LR
  Browser["Browser\nReact UI + Canvas 2D"] -->|"Socket.IO events"| Gateway["Socket.IO gateway"]
  Browser -->|"GET /api/*"| API["Express API"]
  Gateway --> Manager["RoomManager\nrooms + sessions + timers"]
  Manager --> Game["race-game.js\n30 Hz simulation"]
  Game --> SharedPhys["@shared physics/maps"]
  Browser -->|"local prediction"| SharedPhys
  Manager -->|"room:state / room:closed"| Gateway
  API --> Manager
```

## 2. Repository layout

```text
shared/src/
  constants/index.js      RACE_CONFIG, ROOM_CODE_LENGTH, alphabet, SKATERS, SKATER_BY_ID
  maps/index.js           MAPS, spline sampling, pointAt, nearestTrackSample,
                          buildStartingGrid, getTrackGeometry
  physics/index.js        PHYSICS constants, normalizeInput, createRacerPhysicsState, stepRacer
  validation/index.js     Zod schemas for create/join/rejoin/ready/skater/settings/input
  events/index.js         SOCKET_EVENTS names
backend/src/
  app.js                  Express app + routes
  server.js               HTTP server + Socket.IO + graceful shutdown
  sockets/index.js        Event handlers, origin policy, ack wrapper, input rate limiting
  services/room-manager.js  Rooms, sessions, lifecycle, timers, simulation loop, snapshots
  game/race-game.js       Grid setup, race stepping, checkpoint validation, ranking, results
  game/room-code.js       Collision-free code generation
  config/env.js           Env validation (NODE_ENV, PORT, CLIENT_URL)
frontend/src/
  app/                    App shell + routes
  context/RoomProvider.jsx  Socket session, auto-rejoin, actions, server clock offset
  pages/LandingPage.jsx   Create / Join flows
  pages/RoomPage.jsx      Room topbar and lobby / race / results routing
  components/room/        LobbyView, RaceView, RaceCanvas, ResultsView
  game/mapRenderer.js     Static trail layer, boost pulses, obstacles, skater sprites
  components/             BrandLogo, SkaterAvatar, Snowfall, TrackPreview, ToastProvider
  utils/format.js         Code normalization, time/speed formatting, clipboard copy
scripts/dev.mjs           Launches backend + Vite with free-port selection
scripts/verify-maps.mjs   Trail geometry validation
```

## 3. Shared domain model

### Constants (`shared/src/constants/index.js`)

- `ROOM_CODE_LENGTH = 5`, alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no `I`, `O`, `0`, `1`).
- `RACE_CONFIG`: cap of 10 players, 30 Hz tick (`TICK_MS = 1000/30`), snapshot interval 50 ms, countdown 3.2 s, race limit 180 s, finished-room TTL 30 s, disconnect grace 45 s, empty-room TTL 60 s, idle room TTL 30 min, laps 1–5 (default 3), input rate limit 90/s.
- `SKATERS`: 10 racers, each with `kind` (for avatar art), colour palette, lore blurb and `stats` (`speed`, `accel`, `grip`).

### Trails (`shared/src/maps/index.js`)

Each map is a closed loop defined by an authored spline (`controlPoints`), width (`halfWidth`), theme, obstacles, boost pads, checkpoint count and default laps. `buildGeometry` samples the loop and caches geometry:

- `samples`, `sampleCount`, cumulative distances and `length`
- `pointAt(s, lateral)` for centreline/lateral positions and tangent heading
- `nearestTrackSample(geometry, x, z)` for on/off-track checks and lap geometry
- `buildStartingGrid(geometry, count)` places up to 10 racers in two-wide rows behind the start/finish line
- `wrap01`, `wrapAngle`

Trail geometry is deterministic and shared by the server and the client renderer. `scripts/verify-maps.mjs` asserts every loop is closed, wide enough and non-overlapping (`gap > 40`).

### Physics (`shared/src/physics/index.js`)

`stepRacer(state, input, skater, geometry, dt)` is a pure function used on both sides:

- Applies skater speed/acceleration/grip multipliers.
- Handles throttle, braking/reverse, steering with grip-dependent turn rate, drift (higher turn rate, lower top speed), drag and off-track slowdown.
- Boost pads trigger a temporary speed/acceleration boost with a cooldown.
- Keeps racers inside the arena bounds and resolves collisions with circular obstacles.

## 4. Backend architecture

### HTTP API (`backend/src/app.js`)

- `GET /api/health` — `{ status, service, activeRooms, racingRooms, players, timestamp }`
- `GET /api/maps` — map summaries, max players and code length
- `GET /api/rooms/:code` — room summary (`exists`, status, map, laps, player count) or 404

Security middleware: `helmet`, CORS restricted by `isOriginAllowed`, JSON body limit 32 KB, JSON 404/error handlers.

### Socket.IO gateway (`backend/src/sockets/index.js`)

- Origin allowlist: `CLIENT_URL`, plus localhost/127.0.0.1 origins in non-production.
- Every command handler is wrapped by `withAck(handler)`: success responds `{ ok: true, ... }`; failures respond `{ ok: false, error, code }`. Zod validation errors become `INVALID_INPUT`; domain `AppError`s keep their messages and codes.
- Socket session binding lives in `socket.data` (`sessionToken`, `playerId`, `roomCode`) and joins the Socket.IO channel `race-room:<CODE>`.
- `race:input` is high-frequency, unacknowledged and validated; per-socket rate limit is 90 events per second. Inputs for finished/disconnected racers or non-racing rooms are ignored.
- A connection may pass an existing `auth.sessionToken` to rebind on reconnect.

#### Socket events

| Direction | Event | Ack | Purpose |
|---|---|---|---|
| Client → server | `room:create` | Yes | `{ name }` → creates room, returns code/player/session/state |
| Client → server | `room:join` | Yes | `{ code, name }` → joins lobby, returns session/state |
| Client → server | `room:rejoin` | Yes | `{ sessionToken, code }` → restores seat, returns state |
| Client → server | `room:leave` | Yes | Leaves current room (removes racer, migrates host, cleans empty room) |
| Client → server | `player:ready` | Yes | `{ ready }` (host stays ready) |
| Client → server | `player:skater` | Yes | `{ skaterId }` — only in lobby, must be unclaimed |
| Client → server | `room:settings` | Yes | `{ mapId, laps }` — host only, lobby only |
| Client → server | `race:start` | Yes | Host only; requires lobby, connected racers, all ready |
| Client → server | `race:input` | No | `{ seq, throttle, steer, drift }` at up to 90/s |
| Server → client | `room:state` | — | Full room snapshot (20 Hz during race, on lobby/state changes) |
| Server → client | `room:closed` | — | `{ code, reason, message }` when a room is destroyed |
| Server → client | `error` | — | Legacy error event name (handlers use acks) |

Viewer-specific snapshots: `serializeRoom(room)` broadcasts without a viewer id; the browser injects its own `playerId` from the saved session into local state.

### RoomManager (`backend/src/services/room-manager.js`)

In-memory structures: `rooms: Map<code, room>` and `sessions: Map<sessionToken, { playerId, roomCode }>`. There is no database and no disk persistence.

**Player/room rules:**

- Capacity 10. Host is the creator (or the next connected racer after host departure) and is always ready.
- Skater selection rejects unknown ids and skaters already owned by another racer.
- Names are trimmed to 20 characters and de-duplicated per room with ` (2)`, ` (3)`, … suffixes.
- Seats are assigned the lowest free seat number.
- `attachSocket` restores a connected racer and clears any pending disconnect timers.
- `handleDisconnect` marks the racer disconnected, clears input, starts a 45-second grace timer, and triggers early finish if all connected racers are done. When grace expires the racer is removed and host migration runs.
- Explicit leave removes the session/racer immediately. If the room becomes empty it is destroyed immediately.

**Simulation loop:**

- One `setInterval` runs every `TICK_MS` (~33 ms) and processes all rooms.
- `countdown`: broadcasts `room:state` at 20 Hz; when `countdownEndsAt` passes, transitions to `racing`.
- `racing`: fixed-step `stepRace(room, TICK_DT)` runs as many whole ticks as elapsed time allows (capped at 6 catch-up steps per wake-up) using `advanceRaceStep`, then broadcasts snapshots at most every 50 ms.
- `finished`: results frozen; a 30-second cleanup timer destroys the room and emits `room:closed` with reason `completed`. A periodic sweep (60 s) also catches overdue finished rooms, rooms with nobody connected past the idle TTL (30 min), and abandons empty rooms.
- `dispose()` clears all intervals/timers and maps (used on shutdown and in tests).

**Race rules (`backend/src/game/race-game.js`):**

- `setupRaceGrid` places connected racers according to starting grid order behind the line, resets inputs/laps/checkpoints/finish state and records race start time.
- Each tick: `stepRacer` for every unfinished connected racer, obstacle collision resolution, boost pad pickup, checkpoint advancement, lap counting only after all ordered checkpoints are hit and the racer crosses the line, lap times, and finish detection.
- Anti-cut: crossing the finish line advances a lap only when the next required checkpoint matches; skipping checkpoints cannot complete a lap or race.
- Connected racers who have all finished trigger the finish; the 180-second race limit marks unfinished racers `dnf` and finishes the race.
- **Ranking:** finished racers ordered by finish time/order, then unfinished racers by progress (lap + track fraction) and position.
- **Results:** `{ playerId, name, skaterId, place, finishTime, bestLap, laps, finished, dnf, ... }` shapes consumed by the results view.

### Room cleanup summary

| Trigger | Rule | Timer source |
|---|---|---|
| Race finishes | Broadcast results, keep room 30 s for countdown, then destroy and emit `room:closed` (`completed`) | `finishedRoomTtlMs` / cleanup sweep |
| Last racer leaves | Destroy room immediately, delete room sessions, emit `room:closed` (`empty`) | `afterPlayerRemoval` |
| Disconnect with others still present | Keep seat 45 s; remove racer after grace; migrate host if needed | `disconnectGraceMs` |
| Everyone disconnected but room not finished | If still empty after 60 s, destroy room (`idle`) | `emptyTimer` |
| Nobody connected and idle too long | Sweep destroys room after 30 min (`idle`) | `roomIdleTtlMs` |
| Server shutdown | `dispose()` clears all timers and maps | `server.js` |

Full detail and mesh of edge cases are in [docs/ROOM-LIFECYCLE.md](docs/ROOM-LIFECYCLE.md).

## 5. Frontend architecture

### Routing

- `/` — `LandingPage`: hero, trail showcase, Create Room / Join Room forms. `?code=ABCDE` pre-fills the join code and shows a toast.
- `/room/:code` — `RoomPage`: loads/rejoins the session, renders the topbar (brand, code, status pill, live indicator, Leave), then `LobbyView`, `RaceView` or `ResultsView` based on `room.status` (`lobby`, `countdown`/`racing`, `finished`).

### RoomProvider (`frontend/src/context/RoomProvider.jsx`)

- One module-level Socket.IO client (`socket/client.js`). `emitWithAck` wraps `socket.timeout(ms).emit(..., ack)` and resolves `{ ok, ... }` or `{ ok: false, error, code }`.
- Session persistence: `sessionStorage["snowmasti:room-session:v1"]` holds `{ code, playerId, sessionToken, name }` per tab; racer name is remembered separately in `localStorage["snowmasti:racer-name"]`.
- On connect, a saved session triggers `room:rejoin`. On `connect_error`/reconnect the UI shows reconnecting states; `room:state` updates state and server clock offset.
- `room:closed` clears the local session, stores a closure notice, notifies via toast and routes back to `/`.
- Exposes actions: `createRoom`, `joinRoom`, `rejoinRoom`, `leaveRoom`, `toggleReady`, `selectSkater`, `updateSettings`, `startRace`, `sendInput` (volatile 20 Hz), and `getServerNow`.

### Race rendering and networking (`RaceCanvas.jsx`, `RaceView.jsx`, `game/mapRenderer.js`)

- Static trail layer is pre-rendered onto an offscreen canvas (`buildStaticLayer`) for the current map/theme; dynamic effects (boost pulses, particles, skaters) draw each animation frame.
- Local player: pure shared `stepRacer` prediction every frame from current input, with server reconciliation when snapshots arrive (dead-zoned correction to avoid jitter).
- Remote players: position/angle interpolation buffer toward the latest server snapshots.
- Input is read from keyboard (`KEY_MAP`) or touch controls and sent at ~20 Hz via `socket.volatile.emit("race:input", ...)`; a new input sequence number is assigned per send.
- HUD: place, lap, timer, trail name, minimap, speed/boost card, standings list, finished-waiting banner, countdown/GO overlay, keyboard hint, and touch controls (`◀`, `▶`, `DRIFT`, `BRAKE`, `GAS`) shown on touch/coarse-pointer devices or narrow screens.

### Lobby (`LobbyView.jsx`)

- Invite card with 5 code tiles, copy-code/copy-link buttons (clipboard helper with legacy fallback).
- Roster sorted by seat with host/ready/away badges, skater avatar and name.
- Skater picker uses `SkaterAvatar` and stat bars; taken skaters are disabled for other racers.
- Host-only trail list (SVG preview via `TrackPreview`, difficulty and distance) and lap selector; non-host sees locked controls and an **I'm Ready** toggle.
- Start button enabled only when there is at least one connected racer and all connected racers are ready.

### Results (`ResultsView.jsx`)

- Reads `room.results` and `room.resultsClosesAt`: winner headline, top-three podium (podium order 2nd/1st/3rd), full classification table with time/best lap/laps/DNF, and an animated cleanup countdown bar computed from server time.
- **Back to Home** leaves immediately; otherwise the server emits `room:closed` when the 30 s TTL expires and the provider routes home with the closure notice.

## 6. Security and abuse controls

- All socket payloads are validated with Zod schemas; unknown fields are rejected by strict schemas.
- The server never trusts client positions, lap counts, finish times or results — only validated, rate-limited inputs are accepted, and all placement/ranking is computed server-side.
- Origin allowlist for HTTP CORS and Socket.IO; `helmet` headers; 32 KB JSON limit.
- Room codes are generated with `crypto.randomInt` and checked against active rooms.
- Limits: 10 racers/room, 20-char names, input rate 90/s, 3-minute race timeout, capacity checks reject joins with clear error codes (`ROOM_FULL`, `ROOM_NOT_FOUND`, `GAME_IN_PROGRESS`, `SKATER_TAKEN`, `HOST_ONLY`, `NOT_ALL_READY`, `NOT_IN_LOBBY`, `INVALID_SKATER`, `SESSION_EXPIRED`, `NO_RACERS`, `PLAYER_NOT_FOUND`).
- There are no accounts or passwords. Anyone with a room code can attempt to join an open lobby; there is no anti-cheat beyond server-side simulation and rate limits.

## 7. Known limits and scaling

- **Single process, memory only:** rooms and sessions disappear on restart or crash; closing the backend process clears active races.
- **No horizontal scaling:** the simulation loop and timer ownership live inside one `RoomManager`. Running multiple backend instances would require sticky sessions plus shared room ownership/coordination (e.g. Redis), which is intentionally out of scope.
- **No persistence, match history or leaderboards.**
- **All connected racers must finish** (or the 3-minute limit expires) before results appear; a disconnected racer's seat is held for 45 seconds and their DNF/finish state is resolved by the grace-period rules.

## 8. Testing strategy

- `backend/test/race-game.test.js` / `room-manager.test.js` cover map geometry validity, code shape/uniqueness, skater catalogue, physics determinism/controls, ordered checkpoint anti-cut validation, full lobby-to-results lifecycle, capacity, host migration, disconnect grace, DNF timeout, sweep cleanup and `dispose()`.
- `backend/test/socket-flow.test.js` starts a real HTTP + Socket.IO server and drives two clients through create/join/rejoin/ready/start/input/finish/results/room-closed with fake or fast timers, plus verifies completed rooms are cleared from memory.
- `frontend/src/app/App.test.jsx` SSR-renders the landing route (including invite code prefill) and `frontend/src/utils/format.test.js` covers formatting helpers.
- `scripts/verify-maps.mjs` validates all six trail circuits; `npm run lint`, `npm test` and `npm run build` are the standard gates.
