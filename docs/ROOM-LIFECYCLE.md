# SNOW ME MASTI — Room Lifecycle, Timers and Cleanup

SNOW ME MASTI stores live rooms entirely in backend memory (`rooms` and `sessions` maps inside `RoomManager`). Nothing is written to a database or disk. This document describes every lifecycle path and the timers that remove state from memory.

## Lifecycle states

```text
create/join → lobby ──host:start──▶ countdown ──3.2s──▶ racing ──all finished / 3-min limit──▶ finished ──30s──▶ destroyed
                │                     │                    │                                     │
                └── last racer leaves / 60s empty / 30-min idle ────────────────────────────────┴──▶ destroyed
```

| Status | What happens | Snapshots |
|---|---|---|
| `lobby` | Join/leave, skater select, ready toggle, host edits trail/laps | Broadcast on every change |
| `countdown` | Starting grid placed, settings frozen, `countdownEndsAt = now + 3200ms` | Broadcast at 20 Hz |
| `racing` | Fixed 30 Hz server simulation, inputs accepted, snapshots throttled to 50 ms | 20 Hz (`room:state`) |
| `finished` | Results frozen, `resultsClosesAt = now + 30s`, 30 s cleanup timer armed | Broadcast on finish; remaining clients show countdown |

## Timers and TTLs

Defined in `RACE_CONFIG` (`shared/src/constants/index.js`) and consumed by `RoomManager`:

| Timer | Default | Behaviour |
|---|---|---|
| Simulation tick | `1000/30 ms` (~33 ms) | Runs countdown transitions, race physics steps and snapshot throttling for every room in the process |
| Snapshot interval | 50 ms | Minimum gap between race `room:state` broadcasts (20 Hz) |
| Countdown | 3.2 s | From host start until `racing` begins |
| Race time limit | 180 s | Unfinished connected racers are marked DNF and the race finishes |
| Finished room TTL | 30 s | Time results remain before the room is destroyed and `room:closed` is broadcast |
| Disconnect grace | 45 s | Disconnected racer keeps their seat before being removed; host migrates if the disconnected racer was host |
| Empty room TTL | 60 s | If no racer in a non-finished room remains connected for this long, the room is destroyed |
| Idle room sweep | 30 min | Periodic sweep (every 60 s) destroys rooms with nobody connected whose `lastActivityAt` is older than this |
| Input rate window | 90 events/s | Per-socket `race:input` rate limit; excess events are dropped silently |

All timers are `.unref()`'d where applicable, and `RoomManager.dispose()` clears every room/player timer plus the simulation and sweep intervals.

## Cleanup paths

1. **Normal race completion**
   - `finishRace` computes results via `buildRaceResults`, sets `status = "finished"`, sets `resultsClosesAt`, marks unfinished racers `dnf`, clears pending inputs and schedules a cleanup timer for `finishedRoomTtlMs` (default 30 s).
   - While finished, the client shows results and a countdown; users can click **Back to Home** (which sends `room:leave`).
   - When the cleanup timer fires (or the 60 s sweep detects `now >= resultsClosesAt + 1000`), `destroyRoom(code, "completed")` runs:
     - clears room timers, deletes all sessions belonging to the room, deletes the room from `rooms`
     - emits `room:closed` to the Socket.IO room channel with `{ code, reason: "completed", message }`
   - The browser clears its saved session, shows the closure toast/banner and navigates to `/`.

2. **Explicit leave (`room:leave`)**
   - `leaveCurrentSocket` clears socket session data, leaves the Socket.IO channel and calls `manager.leaveBySession(token)`, which removes the session and the racer.
   - If other racers remain, the room broadcasts updated state; if the leaving racer was host, host moves to the next racer (preferring connected racers, then lowest seat).
   - If the room is now empty, `destroyRoom(code, "empty")` runs immediately and broadcasts `room:closed` with reason `empty`.
   - If the race was live and all connected racers have now finished, the race finishes early.

3. **Disconnect during lobby or race**
   - `handleDisconnect` marks matching racers disconnected, clears their input and starts a 45 s disconnect timer.
   - During a race, if all still-connected racers have finished, the race finishes immediately (disconnected racers left unfinished become DNF when results are built).
   - If the racer reconnects/rejoins within 45 s, `attachSocket` marks them connected and cancels the timer.
   - When the grace timer expires, `removeDisconnectedPlayer` removes the racer and their session; host migration and early-finish checks run.
   - If no connected racer remains in a non-finished room, `scheduleEmptyRoomCleanup` starts the 60 s empty-room timer; expiry destroys the room with reason `idle` and emits `room:closed`.

4. **Idle sweep**
   - Every 60 s, `sweepStaleRooms` destroys finished rooms whose deadline passed, and rooms with nobody connected whose last activity is older than 30 minutes (`reason: "idle"`).

5. **Server shutdown**
   - `server.js` calls `roomManager.dispose()` and closes Socket.IO/HTTP; in-memory state is gone. Clients lose the connection and a reconnect/rejoin will receive `SESSION_EXPIRED` / `ROOM_NOT_FOUND` once the server is back without that room.

## Sessions and reconnection

- Each racer receives a random UUID `sessionToken` (`crypto.randomUUID()`), stored in the browser's `sessionStorage` per tab.
- Reloading a tab triggers `room:rejoin` with that token; the server reattaches the socket to the existing racer and cancels any pending disconnect timer, returning the latest state.
- If the token no longer exists (room cleared, racer removed, server restarted), the server responds `SESSION_EXPIRED` / `ROOM_NOT_FOUND`; the client clears the stored session and either shows the closure notice (if it was in the room) or redirects home.
- A room's sessions are deleted whenever the room is destroyed, on explicit leave, or when a disconnected racer's grace period expires.

## Client handling of `room:closed`

`RoomProvider` listens for `room:closed`; if the payload code matches the active session's room it:
1. clears local session state and `sessionStorage`,
2. stores a closure notice with the server message (`Room CODE finished and was completely cleared from memory.` or idle/empty variants),
3. shows a toast,
4. routes back to `/` if currently inside `/room/:code`.

The landing page displays the closure notice banner until dismissed and does not pre-fill the dead room code after a closure.

## Error codes

| Code | Typical cause |
|---|---|
| `ROOM_NOT_FOUND` | Unknown or already-cleared room code |
| `ROOM_FULL` | 10 racers already in the lobby |
| `GAME_IN_PROGRESS` | Attempt to join a room that is counting down, racing or finished |
| `NOT_IN_ROOM` | Action sent without a bound session |
| `HOST_ONLY` | Non-host tried to change settings or start the race |
| `NOT_IN_LOBBY` | Settings/skater changes attempted after the race started |
| `INVALID_SKATER` / `SKATER_TAKEN` | Unknown skater id or skater already claimed in the room |
| `NOT_ALL_READY` | Host tried to start while a connected racer is not ready |
| `NO_RACERS` | Host tried to start with no connected racers |
| `RACE_ALREADY_STARTED` | `race:start` sent after the room left the lobby |
| `SESSION_EXPIRED` | Rejoin token is missing, stale or for a different room |
| `PLAYER_NOT_FOUND` | Bound player no longer exists in the room |
| `INVALID_INPUT` | Payload failed Zod validation |
| `INVALID_MAP` / `INVALID_LAPS` | Host settings outside the supported maps or laps 1–5 |

## Verifying cleanup

Backend tests cover each path deterministically using injected clocks/timers and a real Socket.IO server:

```bash
npm test
```

The suite includes a test that completes a two-client race, asserts results, waits for the finished-room TTL, and confirms the room and its sessions are gone from memory and `room:closed` was delivered (`backend/test/socket-flow.test.js`).
