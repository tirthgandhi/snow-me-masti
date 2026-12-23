# SNOW ME MASTI — System Architecture

> **Status:** Proposed design  
> **Scope:** Architecture and development planning only. This document does not claim that the described features are implemented.

## 1. Repository assessment

The repository currently contains a `README.md` describing the product, requested technology stack, and a suggested directory structure. No application source files were present in the initial repository inspection. This document records the proposed architecture without replacing or modifying the README.

## 2. Product and architecture goals

SNOW ME MASTI is a browser-based, real-time 3D sled racing game. Registered players can create public or private rooms; the creator becomes the initial host. Rooms support 2–10 players, with customization, route/weather selection, live racing, results, statistics, and leaderboards.

The initial architecture should:

- Keep race movement and results server-authoritative.
- Separate durable account/race data from frequently changing runtime state.
- Isolate each room's runtime state.
- Start with a modular monolith while leaving clear scaling boundaries.
- Keep route content, physics rules, and network contracts versioned.
- Treat the client as a rendering and input device, not a trusted authority.

## 3. High-level architecture

```mermaid
flowchart LR
  Browser["Browser"]
  UI["React UI\nRouter / Zustand"]
  Game["R3F / Three.js\nRapier prediction"]
  REST["Axios / REST"]
  WS["Socket.IO client"]
  Edge["HTTPS load balancer\nCDN"]
  Server["Node.js modular backend\nExpress + Socket.IO"]
  Rooms["Authoritative room simulation"]
  Mongo["MongoDB Atlas\nDurable data"]
  Redis["Redis\nAdapter / coordination"]
  Assets["Object storage + CDN\nGLB / textures / audio"]

  Browser --> UI
  UI --> Game
  UI --> REST
  Game --> WS
  REST --> Edge
  WS --> Edge
  Edge --> Server
  Server --> Rooms
  Server <--> Mongo
  Server <--> Redis
  Rooms <--> Redis
  Game --> Assets
```

The browser renders the scene and sends player input. Express handles durable REST operations; Socket.IO handles lobby and race events. The backend authenticates and authorizes users, owns room state, validates movement and race progress, and persists lifecycle records. MongoDB stores durable data. Redis may support cross-instance Socket.IO delivery and coordination, but its Socket.IO adapter alone does **not** distribute authoritative simulation state.

## 4. System boundaries and communication

| Concern | Owner | Communication |
|---|---|---|
| Pages, forms, menus, HUD | React frontend | React state and feature components |
| Profile, customization, route catalog | Express domain modules | Versioned REST APIs |
| Lobby membership and ready state | Room/lobby services | REST for initial queries; Socket.IO for live updates |
| Race inputs and snapshots | Room simulation | Authenticated Socket.IO events |
| Physics and race validation | Authoritative simulation | Validated input commands in; state/events out |
| Durable accounts and results | MongoDB/Mongoose repositories | Backend services only |
| Cross-instance socket broadcasts | Redis Socket.IO adapter | Socket.IO adapter protocol |
| Static game assets | Object storage/CDN | HTTPS asset URLs/manifests |

Business rules should live in domain services, not be duplicated between REST controllers and socket handlers. Socket handlers and REST routes validate their transport payloads and call the same relevant services.

## 5. Frontend architecture

Suggested feature-oriented layout:

```text
frontend/src/
  app/                 # App shell, providers, router
  features/
    auth/
    profile/
    customization/
    rooms/
    lobby/
    race/
    results/
    leaderboard/
  game/
    scene/             # R3F scene, terrain, camera, effects
    physics/           # Rapier world and local prediction
    network/           # Inputs, snapshots, reconciliation
    hud/
    audio/
  components/          # Shared UI
  services/            # Axios API client and REST functions
  socket/              # Socket.IO connection and event handlers
  store/               # Zustand stores
  routes/              # Route manifests and route metadata
```

- **React Router** separates login, dashboard, room lobby, racing, results, and leaderboard screens.
- **Zustand** stores session/UI state and a normalized view of room/race state. Do not place per-frame physics state in React stores; use refs and the game loop for high-frequency values.
- **Axios** handles REST requests, request IDs, and API errors. Keep access tokens out of persistent browser storage.
- **Framer Motion** handles interface transitions, not authoritative gameplay timing.
- **React Three Fiber / Three.js** render the game. **Rapier** supports local physics and prediction; the server remains authoritative for race state and results.
- **Lucide React** supplies interface icons; **Tailwind CSS** supplies styling.
- Load the race scene and route assets lazily. Keep UI state, render state, and network state distinct.

## 6. Backend architecture

Start with a modular Node.js application:

```text
backend/src/
  app/                 # Express setup, routing, errors
  config/              # Environment validation, MongoDB, Redis
  middleware/          # Auth, request validation, rate limits
  modules/
    auth/
    users/
    customization/
    rooms/
    routes/
    races/
    results/
    leaderboards/
  realtime/
    socket-server/
    handlers/
    room-registry/
    simulation/
    snapshots/
  persistence/         # Mongoose models and repositories
  shared/              # Schemas, constants, event contracts
```

Controllers should be thin. Domain services enforce invariants. Mongoose repositories isolate persistence. Socket handlers authenticate and validate every event before dispatching into room/domain services.

An in-memory **room actor** owns one room's mutable runtime state and processes that room's commands/ticks serially. This provides room isolation and avoids concurrent handlers mutating state unpredictably. Do not treat a database document as the live simulation.

Suggested room lifecycle:

```text
waiting/lobby → countdown → racing → finished → closed
        ↘ cancelled
```

Lock route, weather, and race configuration at countdown. Define separately whether a disconnect during a race reserves the participant's slot during a grace period.

## 7. Database architecture

MongoDB stores durable records. It must **not** store continuously changing player positions.

```mermaid
erDiagram
  USERS ||--o| PLAYER_CUSTOMIZATIONS : owns
  USERS ||--o{ ROOMS : creates
  ROUTES ||--o{ RACES : selected_for
  ROOMS ||--o{ RACES : starts
  RACES ||--o{ RACE_PARTICIPANTS : includes
  USERS ||--o{ RACE_PARTICIPANTS : joins
  RACES ||--o{ RACE_RESULTS : produces
  USERS ||--o{ RACE_RESULTS : earns
  USERS ||--o{ LEADERBOARDS : aggregates
```

| Collection | Suggested data |
|---|---|
| `users` | Normalized unique email, password hash, display name, account status, timestamps |
| `player_customizations` | Unique `userId`, selected character/outfit/sled/cosmetic IDs |
| `rooms` | Creator/host, visibility, invite-code metadata, settings, route reference/version, status, timestamps |
| `routes` | Versioned route manifest, asset references, checkpoints, bounds, obstacles, finish definition, physics parameters |
| `races` | Room, route/version, configuration snapshot, participant IDs, start/end times, status, ruleset version |
| `race_participants` | Per-race join/finish/disconnect/penalty state and checkpoint progress summary |
| `race_results` | Validated placement, finish time, penalties, result version |
| `leaderboards` | Season/user aggregates such as wins, points, races, and best times |

### Indexes and validation

- Unique index on normalized `users.email`.
- Unique index on `player_customizations.userId`.
- Unique room-code index where a code exists.
- Room discovery index for visibility/status/creation time.
- Race lookup index on room and start time.
- Unique `(raceId, userId)` keys for participant/result records.
- Leaderboard indexes on season and score/rank fields.
- Validate document shapes, enum values, references, and maximum lengths in application validation and appropriate Mongoose schemas.
- Derive indexes from observed query patterns and verify with production-like data.

### Data lifecycle and retention

Keep active room state in its simulation owner and, if needed, ephemeral coordination in Redis. Persist race records at lifecycle boundaries and persist final validated results. Make result writes idempotent. Version route/ruleset snapshots so old races remain interpretable after content updates.

Define retention separately for closed rooms, race history, account data, and leaderboards before enabling TTL deletion. Account deletion and its effect on historical results require an explicit product/privacy policy.

## 8. Authentication and authorization

1. Register/login endpoints validate credentials and hash passwords with **bcrypt** using a cost factor calibrated for deployment hardware.
2. Issue short-lived signed JWT access tokens and use a rotating refresh-token strategy.
3. Prefer refresh credentials in `HttpOnly`, `Secure`, appropriately `SameSite` cookies. Protect cookie-authenticated state-changing requests against CSRF.
4. Keep secrets in server-side environment/secret management. Never expose secrets through Vite variables or frontend bundles.
5. Protect REST routes with authentication middleware and enforce ownership/role checks in services.
6. Authenticate Socket.IO during the connection handshake and authorize each event against current membership, role, and room lifecycle. Re-authenticate or disconnect sockets when credentials expire.
7. Do not log or return password hashes, access tokens, or refresh credentials.

## 9. Core module responsibilities and interfaces

| Module | Responsibility | Main interface |
|---|---|---|
| Authentication Manager | Registration, login, refresh/revoke, JWT verification | REST auth endpoints; socket authentication guard |
| User Profile Manager | Read/update player profile and public statistics | Profile REST service |
| Player Customization Manager | Maintain equipped character/sled cosmetics | Customization service; catalog validation |
| Room Manager | Create, discover, close rooms and issue invite credentials | Room REST service and lifecycle commands |
| Lobby Manager | Join/leave, roster, ready/not-ready | Socket events and room state |
| Host Permission Manager | Verify host-only actions and transfer host | Authorization policy used by room commands |
| Route Manager | Serve versioned route manifests and validate route definitions | Route catalog service |
| Weather Manager | Configure pre-race weather and publish gameplay parameters | Host command; immutable race configuration |
| Snow Physics Manager | Define snow/surface effects such as friction | Shared versioned physics configuration |
| Sled Physics Manager | Map bounded input into movement/collision behavior | Client prediction controller and server simulation |
| Multiplayer Synchronization Manager | Sequence inputs, emit snapshots/events, isolate socket rooms | Socket.IO gateway and snapshot publisher |
| Race Manager | Lock settings, countdown, start, advance and finish race | Room actor commands |
| Checkpoint Manager | Validate ordered checkpoint progress and finish eligibility | Authoritative simulation trigger checks |
| Race Results Manager | Compute and persist validated results idempotently | Race finalization service |
| Leaderboard Manager | Query/update season and player aggregates | Leaderboard service driven by finalized results |
| Reconnection Manager | Re-authenticate and restore room participation | Resume socket event and grace-period policy |

## 10. Multiplayer architecture

### Server authority and timing

- Start with a fixed server simulation tick around **20–30 Hz** and snapshot broadcasts around **10–20 Hz**. These are initial targets, not guarantees; measure CPU, bandwidth, and responsiveness before tuning.
- The client sends compact, sequenced control inputs (steer, throttle, brake, jump, drift), not claimed world positions or finish times.
- The server validates input bounds/rates/order, participant status, movement envelopes, collisions, checkpoint order, and finish conditions.
- The client predicts its own sled locally for responsiveness. On receiving an authoritative state, it reconciles to that state and replays unacknowledged inputs.
- Remote sleds render from a short interpolation buffer. Bound extrapolation during packet loss; extrapolated client state never becomes race authority.
- Version route and movement parameters. Do not assume Rapier simulation is bit-for-bit deterministic across browser/server runtimes. Test whether a shared runtime is practical or whether the server needs a simplified authoritative movement model.

### Multiplayer communication diagram

```mermaid
sequenceDiagram
  participant C as Browser
  participant S as Socket.IO / API
  participant A as Room actor
  participant DB as MongoDB

  C->>S: Connect with short-lived JWT
  S->>S: Authenticate and authorize
  C->>S: room:join (roomId, requestId)
  S->>A: Check membership, visibility, capacity
  A-->>C: room:state and roster
  C->>S: player:ready / host:set-settings
  S->>A: Validate role and lobby state
  A-->>C: Updated room state / countdown
  C->>S: race:input (sequence, tick, controls)
  S->>A: Validate and enqueue input
  A-->>C: Authoritative snapshots and race events
  A->>DB: Persist lifecycle records and final result
  C->>S: session:resume
  S->>A: Restore reserved participant state
```

### Socket.IO event plan

All payloads should be schema-validated, size-limited, and versioned. Use acknowledgments/request IDs for commands that may be retried.

| Direction | Proposed events |
|---|---|
| Client → server | `room:join`, `room:leave`, `player:ready`, `host:settings`, `host:start`, `host:transfer`, `race:input`, `race:request-resync`, `session:resume` |
| Server → client | `room:state`, `room:player-joined`, `room:player-left`, `room:host-changed`, `countdown:tick`, `race:started`, `race:snapshot`, `race:checkpoint`, `race:finished`, `race:results`, `error` |

Use compact snapshots at bounded rates. Do not broadcast unvalidated client coordinates as authoritative state.

### Capacity, host transfer, and reconnection

Enforce the maximum of 10 participants atomically inside the room owner—not solely with a database count. Check room visibility and invite credentials at every join. Make private invite codes random and unguessable; store a hash if persistence is required.

The room creator is the initial host. Define explicit host transfer by the current host and deterministic reassignment following a disconnect grace period. A disconnect must not automatically grant host privileges to an arbitrary client.

Reconnection authenticates the returning user, checks the reserved participant and room lifecycle, and restores authoritative state. Define grace-period duration and behavior for a missed race owner or expired reservation.

### Horizontal scaling

For an initial single-instance release, one backend process may own all active room actors. When scaling:

1. Add the Socket.IO Redis adapter for cross-instance broadcasts and configure the load balancer for WebSockets. If polling transport is enabled, configure session affinity as required.
2. Add explicit room-to-simulation ownership and route all room commands to exactly one owner. Use leases/heartbeats and define failover behavior.
3. Do not confuse adapter pub/sub with simulation-state distribution. Redis Pub/Sub is not durable state storage.
4. If active races must survive process failure, implement and test explicit state transfer/recovery. Otherwise define a safe race termination policy.
5. Load-test many concurrent rooms, not just ten users in one room.

## 11. Game engine and physics architecture

```mermaid
flowchart TB
  Input["Keyboard / game input"] --> Controller["Input controller"]
  Controller --> Predict["Local prediction"]
  Predict --> Rapier["Rapier fixed-step physics"]
  Rapier --> Render["R3F / Three.js render"]
  Render --> Camera["Third-person camera"]
  Render --> HUD["HUD / rankings"]
  Controller --> Net["Socket input sender"]
  Net --> Server["Authoritative room simulation"]
  Server --> Buffer["Snapshot interpolation /\nreconciliation"]
  Buffer --> Predict
  Manifest["Versioned route manifest"] --> World["Terrain, track, colliders"]
  World --> Rapier
  Weather["Authoritative weather config"] --> Effects["Weather / particles"]
  Weather --> Rapier
  CDN["GLB / textures / audio CDN"] --> Render
  CDN --> Audio["Audio manager"]
```

Components:

- **Third-person camera:** follows predicted/rendered state with look-ahead; camera motion does not affect simulation.
- **Character and sled:** GLTF/GLB visuals with separate, simplified collision shapes.
- **Movement controller:** translates input to bounded forces, steering, braking, jumping, and drift.
- **Physics controller:** fixed-step local Rapier world, surface parameters, collision handling, and prediction. The server owns authoritative movement/validation.
- **Terrain and track:** route geometry plus simplified collision surfaces and boundaries. Prefer simple shapes to costly detailed mesh colliders where appropriate.
- **Obstacles/checkpoints/finish:** route-manifest content. Authoritative checkpoint and finish checks run server-side.
- **Weather/snow:** particles, fog, visibility presentation, and audio are client-side. Gameplay effects such as friction must be server-known and versioned.
- **HUD:** consumes snapshots and race events rather than reading physics internals directly.
- **Audio manager:** route/weather cues, throttling repeated effects, and mute/accessibility preferences.

The render loop runs at display cadence; the physics simulation uses a fixed step; networking runs at its configured input/snapshot cadence. These loops must be decoupled so rendering stalls do not change authoritative race time or physics tick progression.

## 12. Racing route design

Each route is a versioned manifest containing terrain/asset references, spawn points, ordered checkpoints, obstacles, shortcut entry/exit validation, finish trigger, bounds, and physics surfaces.

| Route | Difficulty | Proposed route identity |
|---|---|---|
| Pine Forest Trail | Easy | Wide wooded slope, spaced checkpoints, trees and gentle banks, broad forest-edge cut-through, finish in an open clearing |
| Frozen River | Easy | Frozen riverbed and banks, bend checkpoints, cracks and snow mounds, safe bank-side shortcut, finish beyond a wide bend |
| Alpine Mountain | Medium | Steeper descent and switchbacks, rocks and narrow gates, validated inside-line shortcut, finish at mountain base |
| Snowfall Valley | Medium | Rolling valley with deeper snow areas, elevation checkpoints, drifts and visibility pockets, sheltered cut-through, finish near a lodge |
| Frozen Canyon | Hard | Narrow canyon and boundaries, close checkpoints, ice pillars and tight turns, risky shortcut that rejoins through a checkpoint, finish at canyon exit |
| Extreme Blizzard | Hard | Exposed low-visibility terrain, wind-exposed sections, strong checkpoint markers, snowbanks, controlled shortcut, finish in a sheltered basin |

These are design concepts, not completed maps. Author geometry and tune collisions as content work. The server must validate checkpoint order and shortcut re-entry to prevent skipping the course.

## 13. REST API planning

Use a versioned prefix such as `/api/v1`. Exact request/response schemas and status codes should be formalized before implementation.

| Endpoint | Purpose |
|---|---|
| `POST /api/v1/auth/register` | Validate and create an account |
| `POST /api/v1/auth/login` | Authenticate and issue credentials |
| `POST /api/v1/auth/refresh` | Rotate refresh credentials |
| `POST /api/v1/auth/logout` | Revoke refresh session |
| `GET/PATCH /api/v1/users/me` | Read/update own profile |
| `GET/PATCH /api/v1/users/me/customization` | Read/update own loadout |
| `GET /api/v1/routes` | List published route versions/manifests |
| `POST /api/v1/rooms` | Create public/private room; creator becomes host |
| `GET /api/v1/rooms` | Paginated discovery of public lobby rooms |
| `GET /api/v1/rooms/:roomId` | Read room metadata subject to visibility/authorization |
| `POST /api/v1/rooms/:roomId/invites` | Create/rotate invite credential under host policy |
| `GET /api/v1/races/:raceId/results` | Read finalized results subject to visibility |
| `GET /api/v1/leaderboards` | Paginated season/route leaderboard query |
| `GET /api/v1/users/:userId/stats` | Read public player statistics |

Use REST for durable queries and commands that do not require per-frame delivery. Use Socket.IO for lobby updates and live race traffic. Make retryable operations such as room creation/start and result finalization idempotent.

## 14. Security architecture

- Hash passwords with bcrypt; calibrate cost for deployment hardware.
- Use short-lived JWTs and rotating refresh credentials; protect cookie-based state changes against CSRF.
- Apply authentication to protected APIs and socket handshakes; authorize every command against current role, room membership, and lifecycle.
- Validate every REST/socket payload with explicit schemas, allowlisted fields, length and rate limits.
- Rate-limit login, registration, room creation, invite attempts, and high-frequency socket events.
- Enforce host permissions, capacity, room privacy, and race state on the server.
- Never accept client placement, time, checkpoint completion, or final position as authoritative.
- Validate movement envelopes, input rates/sequences, checkpoint order, plausible race times, and finish eligibility. Anti-cheat checks mitigate abuse; they cannot make an untrusted browser trustworthy.
- Configure exact-origin CORS, HTTPS/WSS, security headers, bounded payloads, and safe error responses.
- Validate required environment variables at startup. Keep secrets in deployment secret management and out of frontend bundles.
- Log security-relevant user/room/race/request IDs while redacting credentials and unnecessary personal data.

## 15. Performance, deployment, and observability

### Deployment

- **Frontend:** Vite production build served by a CDN.
- **Assets:** versioned GLB, texture, and audio assets in object storage behind a CDN, with cache headers and asset manifests.
- **Backend:** Node/Express/Socket.IO on infrastructure supporting persistent WebSockets, health checks, graceful shutdown, and suitable connection limits. Do not use ephemeral request-only execution for long-lived room simulation.
- **Database:** MongoDB Atlas for durable data with restricted network access and least-privilege credentials.
- **Redis:** managed Redis for adapter/coordination when multi-instance scaling is introduced.

### Performance

- Lazy-load race scenes and route assets; compress models, use LODs/instancing, and cap particle counts by device.
- Profile draw calls, memory, asset load time, and frame rate on target browsers.
- Bound snapshot frequency, payload size, and input queues. Measure egress across rooms and regions.
- Measure tick duration, room count per process, reconnect frequency, and snapshot size before scaling.
- Test latency, jitter, packet loss, browser throttling, and 2–10 players in a room.

### Observability and reliability

Track API latency/error rates, socket connections, per-room tick duration, missed ticks, input drops, snapshot bytes/rate, reconciliation distance, Mongo query latency, asset failures, and reconnect spikes. Define alerts and an explicit policy for simulation-owner failure. An untrusted client cannot safely continue a server-authoritative race after unrecoverable server-state loss.

## 16. Technology dependency map

```text
React + React Router
  ├─ Zustand → UI/session and room-view state
  ├─ Axios → Express REST APIs
  ├─ Tailwind / Framer Motion / Lucide → UI
  ├─ React Three Fiber → Three.js → GLTF/GLB assets
  │                           └─ Rapier → local physics/prediction
  └─ Socket.IO client → Socket.IO server
                          ├─ Express/domain services
                          ├─ Room simulation and race validation
                          ├─ Mongoose → MongoDB Atlas
                          └─ Redis adapter/coordination (scale-out)
```

Version REST/socket contracts, route manifests, and physics rules. Make client/server compatibility explicit so a client using stale route or movement definitions can be rejected or updated.

## 17. Technical decisions and trade-offs

| Decision | Why it fits | Trade-off |
|---|---|---|
| Modular monolith initially | Keeps deployment and operations simple while preserving domain boundaries | Requires discipline to prevent modules becoming tightly coupled |
| Server-authoritative movement/results | Necessary for race fairness, checkpoint validation, and trustworthy results | Uses server CPU and requires prediction/reconciliation work |
| Rapier client prediction; server authority separately validated | Fits the requested browser stack without trusting clients | Cross-runtime determinism is not assumed; server simulation fidelity must be prototyped |
| REST plus Socket.IO | REST suits accounts/history; sockets suit live rooms and race state | Two transports require shared domain rules and versioned contracts |
| MongoDB for durable data, not positions | Fits account/race documents and avoids per-tick write amplification | Queries and aggregate consistency need explicit indexes/update design |
| Redis only when scaling requires it | Avoids early operational complexity | Redis adapter does not solve room ownership or simulation recovery |
| Immutable route/ruleset versions | Preserves meaning and replayability of historical race results | Requires asset and manifest version management |
| Explicit room lifecycle and configuration lock | Avoids race-start and settings races during concurrent activity | Product must specify disconnect and cancellation behavior |

## 18. Development roadmap and implementation sequence

1. **Architecture contracts:** settle lifecycle states, auth/session rules, REST and socket schemas, route manifest, result rules, server physics approach, retention, and initial load targets.
2. **Project foundation:** establish frontend/backend/shared packages, configuration validation, build/test conventions, and local development setup.
3. **Authentication and profiles:** registration/login/refresh, protected APIs, profile, and customization persistence.
4. **Routes and rooms:** seed route versions; implement room create/discovery/join/leave, privacy, atomic capacity, host role/transfer, and readiness.
5. **Single-player playable slice:** one route, sled controls, camera, collisions, checkpoints/finish, HUD, and asset pipeline.
6. **Authoritative multiplayer prototype:** room actors, socket auth, input validation, fixed ticks, snapshots, prediction/reconciliation, countdown, and reconnection.
7. **Results and progression:** persist validated results and update statistics/leaderboards idempotently.
8. **Content expansion:** remaining routes, weather presentation, gameplay-affecting snow parameters, audio, and customization catalog.
9. **Security and reliability hardening:** rate limits, abuse cases, failure policy, observability, retention, and recovery behavior.
10. **Scale and launch validation:** test 2–10 players per room, multiple concurrent rooms, latency/loss, device performance, and deployment capacity; add Redis coordination and multi-instance room ownership when needed.

**Recommended first milestone:** a tested, single-room vertical slice with one route, authenticated lobby, server-owned countdown and race state, validated checkpoints, and persisted results. Expand content and multi-instance deployment only after this end-to-end path is proven.

## 19. Architectural risks to resolve before development

1. **Server physics fidelity:** Decide whether server simulation uses a compatible physics runtime or a simplified authoritative model. Prototype this first; it is the largest technical risk.
2. **Room ownership and failure:** Redis Socket.IO coordination does not distribute room state. Define ownership, failover, and active-race termination/recovery before horizontal scaling.
3. **Latency and fairness:** Set input buffering, tick cadence, reconciliation tolerance, and finish validation policy; test high latency and packet loss.
4. **Weather gameplay effects:** Visual weather is client-side, but friction or gameplay visibility must be deterministic and server-known.
5. **Asset/content scope:** Six maps and cosmetic assets can increase download size and production effort; establish browser/device performance budgets.
6. **Retention and privacy:** Define data retention, account deletion behavior, and treatment of historical results.
7. **Operational targets:** Concurrent room count, regions, acceptable latency, uptime, and hosting budget are unspecified and affect deployment and capacity choices.
8. **Abuse and moderation:** Public room discovery and invitations may require reporting, blocking, naming policies, and operational moderation that are not yet specified.

