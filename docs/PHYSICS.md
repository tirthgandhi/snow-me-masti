# Snow Me Masti — Advanced Physics System

This document covers the production physics architecture implemented across `@snow-me-masti/shared`, `backend/`, and `frontend/`.

## 1. Hybrid Architecture (Authoritative Shared Core + Rapier 3D)

Multiplayer racing requires bit-consistent determinism between the Node.js server and browser prediction while also taking advantage of 3D collision geometry and raycasting in Three.js / R3F.

- **Shared Deterministic Core (`shared/src/physics/`)**: Pure, zero-DOM, zero-randomness physics modules executed identically on the authoritative Node.js server and in the browser's `LocalPredictor`. Internally substeps at fixed `1/60 s` (plus adaptive anti-tunneling substeps at high speed) inside each `30 Hz` network tick.
- **Rapier 3D Scene World (`frontend/src/game3d/physics/`)**: `@react-three/rapier` (`@dimforge/rapier3d-compat`) runs at fixed `timeStep = 1/60 s` inside the R3F `<Canvas>` with a track trimesh collider, obstacle primitive colliders, ramp convex hull wedges, boost pad sensor triggers, perimeter snowbank walls, and kinematic racer bodies synced via `setNextKinematicTranslation` / `setNextKinematicRotation`. It performs live 3D raycasts (`world.castRayAndGetNormal`) for ground/slope normal verification and native collider debug wireframes.

```mermaid
flowchart LR
  Input["Client Input (30 Hz)\nseq, throttle, steer, drift, jump"] --> Pred["LocalPredictor\nshared/src/physics (60 Hz+ substeps)"]
  Input -->|"Socket.IO race:input"| AC["anti-cheat.js\nrate / range / replay validation"]
  AC --> Server["RoomManager + race-game.js\nAuthoritative 30 Hz tick"]
  Server --> Shared["shared/src/physics/*"]
  Server --> Audit["auditRacerPhysics\nspeed / displacement / altitude clamp"]
  Audit -->|"20 Hz room:state + physicsEvents"| Pred
  Server -->|"20 Hz room:state"| Interp["SnapshotBuffer\nremote interpolation (95 ms delay)"]
  Pred --> Render["R3F Canvas + Dual Snow Trails + Particles"]
  Interp --> Render
  Render --> Rapier["@react-three/rapier\nfixed 1/60 s colliders + raycast probe"]
  Rapier --> Debug["PhysicsDebug (F3)\nwireframes + vectors + telemetry"]
```

## 2. Folder Structure

```text
shared/src/physics/
  config.js       Frozen subsystem configs + createPhysicsConfig(overrides)
  types.js        Math helpers, input normalization, equipment merge, state factory
  slope.js        3D surface normals, ramp wedge height/incline, crest drop rate
  ground.js       Analytical 3D vertical ground raycast matching Rapier contract
  wind.js         Deterministic dynamic wind gusts, aero drag, slipstream cones
  steering.js     Speed-dependent turn curve, yaw damping, counter-steer, lean
  drift.js        Planar (vx, vz) decomposition, lateral friction damping, drift charge
  jump.js         Jump buffer, coyote time, ramp/crest launch, landing impact calc
  balance.js      Balance meter, wobble, wipeout crash triggers, recovery grace
  collision.js    Obstacle reflection/slide, arena snowbanks, mass-weighted racer impulses
  step.js         Fixed/adaptive substepping orchestrator (stepRacer, stepRacerFixed)
  index.js        Public barrel export (backward-compatible)

backend/src/game/
  anti-cheat.js   Input validation & post-step speed/displacement/altitude audits
  race-game.js    Authoritative race stepping, checkpoints, bots, collision events

frontend/src/game3d/
  prediction.js   LocalPredictor reconciliation + SnapshotBuffer interpolation
  race-net.js     Multi-step fixed-timestep input loop, event queue, F3 toggle
  RaceWorld.jsx   R3F Canvas mounting TrackWorld, RapierWorld, FX, and PhysicsDebug
  Racers.jsx      Carving lean, slope pitch, compression, wobble, crash tumble visuals
  RaceFx.jsx      Surface-tinted particles, impact bursts, dual-runner snow track ribbons
  PhysicsDebug.jsx Wireframes, velocity/heading/lateral/knockback/raycast/normal arrows
  physics/
    rapier-geometry.js  Pure builders for trimesh, obstacle, ramp, sensor, wall colliders
    rapier-ground.js    Rapier 3D raycast ground probe (castRayAndGetNormal)
    RapierWorld.jsx     <Physics> wrapper with Suspense + ErrorBoundary fallback
    index.js            Barrel export
```

## 3. Physics Configuration & Surface Friction

All parameters live in `shared/src/physics/config.js` and `SURFACES` / `SLEDS` in `shared/src/constants/index.js`:

| Surface | `muStatic` | `muKinetic` | `muRolling` | `lateralGrip` | `brakeGrip` | `landingAbsorption` |
|---|---:|---:|---:|---:|---:|---:|
| Glassy ice (`ice`) | 0.12 | 0.075 | 0.014 | 0.34 | 0.42 | 0.18 |
| Packed snow (`packed`) | 0.34 | 0.24 | 0.045 | 0.96 | 0.92 | 0.50 |
| Fresh powder (`fresh`) | 0.44 | 0.34 | 0.088 | 0.82 | 0.96 | 0.82 |
| Rough snow (`rough`) | 0.52 | 0.41 | 0.105 | 1.08 | 1.08 | 0.45 |
| Off trail (`off`) | 0.62 | 0.54 | 0.180 | 0.70 | 0.84 | 0.78 |

### Sled Handling Profiles

Each sled in `SLEDS` tunes `speed`, `accel`, `grip`, `stability`, `mass`, `aero`, `turnResponse`, `driftFactor`, `jumpPower`, `brakePower`, `airControl`, `crashResistance`, and `runnerOffset` (dual track ribbon spacing).

## 4. Subsystems Summary

- **Movement & Gravity**: True `(vx, vz, vy)` velocity vector with inclined-plane gravity `a = g * n.y * (n.x, n.z)`, surface rolling resistance, smooth `maxSpeed` aerodynamic governor, and hard anti-cheat ceiling.
- **Steering & Drift**: Low-speed ramp-up + high-speed understeer curve, angular velocity (`yawRate`) damping, counter-steer response, carving lean. Velocity decomposes into `(vForward, vLateral)` so momentum carries sleds sideways on low-grip ice while lateral friction damps slides; sustained clean drifts grant a subtle exit boost.
- **Ground & Slope Detection**: Shared analytical vertical raycast + live Rapier 3D `castRayAndGetNormal` returning surface normal, slope degrees, downhill tangent, lateral crown, and ramp deck incline.
- **Jump & Landing**: `120 ms` jump buffer, `120 ms` coyote time, ramp wedge launch, high-speed convex crest launch, strict airborne horizontal momentum conservation, and landing impact projection along the surface normal (alignment penalty, snow absorption, suspension compression, rough/crash thresholds).
- **Balance & Crash Recovery**: Balance (`0..100`) responds to extreme slip, rough snow, hard landings, and violent impacts. Reaching `0` (or exceeding crash impact threshold) triggers a timed tumble wipeout with reduced control and speed bleed, followed by upright recovery and a `1.4 s` grace window.
- **Collisions**: Multi-iteration (`3`) mass-weighted impulse exchange (`j = -(1+e) * vn / (1/mA + 1/mB)`) for 8–10 player packs, tangential friction, jump-over clearance and glancing-vs-head-on reflection for obstacles, and soft snowbank boundary reflections.
- **Dynamic Wind & Slipstream**: Deterministic time-varying harmonic gusts keyed to `simTime`, quadratic relative-air drag, crosswind nudge, and continuous `draftStrength` (`0..1`) slipstream wakes behind leaders.
- **Multiplayer Sync & Anti-Cheat**: Full physics state synced at `20 Hz` alongside bounded `physicsEvents` for synchronized impact bursts/audio/shake. `anti-cheat.js` validates rate limits, numeric ranges, sequence replays (allowing reconnect resets), speed envelopes, per-tick displacement, and airborne altitude.

## 5. Debug Visualization (`F3`)

Press **`F3`** (or click the **F3** button in the race HUD) during a race to toggle:
- Rapier native collider wireframes + track corridor borders, obstacle/boost volumes, and racer collision cylinders
- Vector arrows: velocity (`green`), heading (`cyan`), lateral slip (`orange`), knockback impulse (`red`)
- Ground raycast (`green` grounded / `magenta` airborne), surface normal (`yellow`), and live Rapier ray hit marker (`gold`)
- Live telemetry panel: speed, `(vx, vy, vz)`, surface friction (`μk`, `μr`), slip/slope angles, balance/crash state, wind gust, pending inputs, reconciliation delta, jitter, Rapier body/collider count, and live ray distance.

## 6. Testing Scenarios & Performance Notes

- **Backend unit & integration tests** (`backend/test/physics-modules.test.js`, `anti-cheat.test.js`, `race-game.test.js`, `room-manager.test.js`, `socket-flow.test.js`): verify friction ordering, config immutability, sled profiles, ground raycasts/normals/ramps, downhill vs uphill gravity, ice vs powder lateral sliding, steering understeer/lean, dynamic wind gusts & slipstream strength, jump momentum conservation, landing absorption/crashes, balance recovery & grace window, glancing vs head-on obstacle impacts & jump-over, mass-weighted racer impulses, `30 Hz` vs `120 Hz` fixed-timestep parity, anti-cheat clamps, and all 5 bot races over full circuits.
- **Frontend tests** (`frontend/src/game3d/prediction.test.js`, `frontend/src/game3d/physics/rapier-geometry.test.js`): verify client prediction replay, correction blending, velocity/angle/crash interpolation, snapshot buffer jitter tracking, and Rapier trimesh upward-facing winding + collider builders.
- **Performance optimizations**:
  - Zero React state updates per frame (`useFrame` writes directly into refs / `Float32Array` dynamic buffers).
  - Pre-allocated pooled particle buffers and dual-runner ribbon meshes with `DynamicDrawUsage`.
  - Instanced scenery meshes (`InstancedMesh`) with quality-preset scaling (`low`–`ultra`).
  - Cached deterministic track geometry and lazy Suspense-wrapped Rapier WASM initialization.
  - Adaptive substepping caps work at `MAX_SUBSTEPS = 4` to avoid spiral-of-death under lag spikes.
