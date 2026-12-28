import test from "node:test";
import assert from "node:assert/strict";
import {
  RACE_CONFIG,
  SKATERS,
  SKATER_BY_ID,
  SOCKET_EVENTS,
  getTrackGeometry,
  wrap01,
  wrapAngle,
} from "@snow-me-masti/shared";
import { RoomManager } from "../src/services/room-manager.js";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createTestManager(options = {}) {
  const events = [];
  const clock = { now: 1_000_000 };
  const io = {
    to: (channel) => ({
      emit: (event, payload) => events.push({ channel, event, payload }),
    }),
  };
  const manager = new RoomManager(io, {
    clock: () => clock.now,
    autoTick: false,
    countdownMs: 1000,
    finishedRoomTtlMs: 50,
    disconnectGraceMs: 30,
    emptyRoomTtlMs: 60,
    ...options,
  });
  return { manager, events, clock };
}

function autopilot(manager, room, geometry, state) {
  for (const player of room.players.values()) {
    if (!player.connected || player.finished) continue;
    const lookS = geometry.downhill
      ? Math.min(1, player.trackS + 0.03)
      : wrap01(player.trackS + 0.03);
    const look = geometry.pointAt(lookS);
    const desired = Math.atan2(look.z - player.z, look.x - player.x);
    const difference = wrapAngle(desired - player.heading);
    state.seq += 1;
    manager.updateInput(room.code, player.id, {
      seq: state.seq,
      throttle: Math.abs(difference) > 1.2 ? 0.35 : 1,
      steer: Math.max(-1, Math.min(1, difference * 2.6)),
      drift: Math.abs(difference) > 0.55,
    });
  }
}

function finishRaceWithAutopilot(manager, room, clock, maxSteps = 30 * 150) {
  const geometry = getTrackGeometry(room.settings.mapId);
  const state = { seq: 0 };
  let steps = 0;
  while (room.status === "racing" && steps < maxSteps) {
    clock.now += RACE_CONFIG.TICK_MS;
    autopilot(manager, room, geometry, state);
    manager.stepRace(room, RACE_CONFIG.TICK_DT, clock.now);
    steps += 1;
  }
  return steps;
}

test("room lifecycle: unique code, lobby rules, full race, results, and memory cleanup", async () => {
  const { manager, events, clock } = createTestManager();
  try {
    const hostSession = manager.createRoom("Tirth");
    const { room } = hostSession;
    const host = hostSession.player;
    assert.match(room.code, /^SNOW-\d{4}$/);
    assert.equal(room.hostId, host.id);
    assert.equal(host.ready, true);
    assert.equal(room.settings.mapId, "summit-to-valley-descent");
    assert.equal(room.settings.laps, 1, "the downhill route is always a single run");

    manager.attachSocket(hostSession.sessionToken, "socket-host");

    const guestSession = manager.joinRoom(room.code.toLowerCase(), "Maya");
    const guest = guestSession.player;
    assert.throws(
      () => manager.joinRoom(room.code, "tirth"),
      /already taken/,
      "duplicate player names are rejected in the same room",
    );
    assert.equal(guest.name, "Maya");
    assert.equal(guest.seatNumber, 2);
    assert.notEqual(guest.skaterId, host.skaterId, "new racers receive an unused skater");
    manager.attachSocket(guestSession.sessionToken, "socket-guest");
    assert.equal(manager.getStats().activeRooms, 1);
    assert.equal(manager.getStats().players, 2);
    assert.equal(manager.getRoomSummary(room.code.toLowerCase()).playerCount, 2);

    assert.throws(() => manager.joinRoom("ZZZZZ", "Nobody"), /Room not found/);
    assert.throws(
      () => manager.updateSettings(room.code, guest.id, { mapId: "frozen-lake-challenge", laps: 1 }),
      /Only the host/,
    );
    assert.throws(() => manager.startRace(room.code, guest.id), /Only the host/);
    assert.throws(
      () => manager.selectSkater(room.code, guest.id, host.skaterId),
      /already taken/,
    );
    manager.selectSkater(room.code, guest.id, SKATERS[3].id);
    assert.equal(guest.skaterId, SKATERS[3].id);

    manager.updateSettings(room.code, host.id, { mapId: "frozen-lake-challenge", laps: 1 });
    assert.deepEqual(room.settings, { mapId: "frozen-lake-challenge", laps: 1 });
    assert.throws(() => manager.updateSettings(room.code, host.id, { mapId: "unknown", laps: 1 }), /valid trail/);
    assert.throws(() => manager.updateSettings(room.code, host.id, { mapId: "frozen-lake-challenge", laps: 99 }), /Laps must be/);

    assert.throws(() => manager.startRace(room.code, host.id), /ready/);
    manager.setReady(room.code, guest.id, true);
    manager.startRace(room.code, host.id);
    assert.equal(room.status, "countdown");
    assert.equal(room.players.get(guest.id).x !== null, true, "racers are placed on the starting grid");

    const countdownState = manager.serializeRoom(room, guest.id);
    assert.equal(countdownState.status, "countdown");
    assert.ok(countdownState.countdownMsLeft > 0);
    assert.equal(JSON.stringify(countdownState).includes("sessionToken"), false);
    assert.equal(JSON.stringify(countdownState).includes("socket"), false);
    assert.throws(
      () => manager.joinRoom(room.code, "Late"),
      /already underway/,
    );

    clock.now += 1001;
    manager.beginRace(room, clock.now);
    assert.equal(room.status, "racing");
    const steps = finishRaceWithAutopilot(manager, room, clock);
    assert.ok(steps > 0 && steps < 30 * 120);
    assert.equal(room.status, "finished");

    const finishedState = manager.serializeRoom(room);
    assert.equal(finishedState.results.length, 2);
    assert.deepEqual(finishedState.results.map((result) => result.place), [1, 2]);
    for (const result of finishedState.results) {
      assert.equal(result.dnf, false);
      assert.ok(result.finishTime > 0);
      assert.ok(result.bestLap > 0);
      assert.ok(SKATER_BY_ID[result.skaterId]);
    }
    assert.ok(finishedState.results[0].finishTime <= finishedState.results[1].finishTime);
    assert.ok(finishedState.resultsClosesAt > clock.now);
    assert.equal(finishedState.players.every((player) => player.position >= 1), true);
    assert.ok(events.some((entry) => entry.event === SOCKET_EVENTS.ROOM_STATE && entry.payload.status === "finished"));

    // Once the results window ends, every trace of the room is removed from memory.
    await delay(90);
    assert.equal(manager.rooms.size, 0);
    assert.equal(manager.sessions.size, 0);
    const closed = events.filter((entry) => entry.event === SOCKET_EVENTS.ROOM_CLOSED).at(-1);
    assert.equal(closed.payload.code, room.code);
    assert.equal(closed.payload.reason, "completed");
    assert.match(closed.payload.message, /cleared from memory/);
    assert.equal(manager.attachSocket(guestSession.sessionToken, "socket-late"), null);
    assert.equal(manager.getRoomSummary(room.code), null);
  } finally {
    manager.dispose();
  }
});

test("capacity is capped at 10 racers and all skaters are unique by default", () => {
  const { manager } = createTestManager();
  try {
    const { room } = manager.createRoom("Host");
    for (let i = 1; i < RACE_CONFIG.MAX_PLAYERS; i += 1) {
      manager.joinRoom(room.code, `Racer_${i}`);
    }
    assert.equal(room.players.size, RACE_CONFIG.MAX_PLAYERS);
    const skaters = new Set([...room.players.values()].map((player) => player.skaterId));
    assert.equal(skaters.size, RACE_CONFIG.MAX_PLAYERS);
    assert.throws(() => manager.joinRoom(room.code, "Eleventh"), /room is full/);
  } finally {
    manager.dispose();
  }
});

test("host migration, ready state, and empty-room destruction work", () => {
  const { manager, events } = createTestManager();
  try {
    const hostSession = manager.createRoom("Host");
    const { room } = hostSession;
    const guestSession = manager.joinRoom(room.code, "Guest");
    const guest = guestSession.player;
    manager.attachSocket(guestSession.sessionToken, "socket-guest");

    manager.leaveBySession(hostSession.sessionToken);
    assert.equal(room.players.has(hostSession.player.id), false);
    assert.equal(room.hostId, guest.id, "host migrates to the next connected player");
    assert.equal(guest.ready, true, "the new host is automatically ready");
    assert.equal(manager.getStats().players, 1);

    // A non-host can toggle readiness, even though a host cannot be un-readied.
    manager.setReady(room.code, guest.id, false);
    assert.equal(guest.ready, true);
    const second = manager.joinRoom(room.code, "Second");
    manager.setReady(room.code, second.player.id, true);
    manager.setReady(room.code, second.player.id, false);
    assert.equal(second.player.ready, false);
    manager.setReady(room.code, second.player.id, true);

    manager.leaveBySession(guestSession.sessionToken);
    manager.leaveBySession(second.sessionToken);
    assert.equal(manager.rooms.size, 0);
    assert.equal(manager.sessions.size, 0);
    assert.ok(events.some((entry) => entry.event === SOCKET_EVENTS.ROOM_CLOSED && entry.payload.reason === "empty"));
  } finally {
    manager.dispose();
  }
});

test("disconnect grace period allows reconnects, then cleans abandoned seats", async () => {
  const { manager, events } = createTestManager({ disconnectGraceMs: 30 });
  try {
    const hostSession = manager.createRoom("Host");
    manager.attachSocket(hostSession.sessionToken, "socket-host");
    const { room } = hostSession;
    const guestSession = manager.joinRoom(room.code, "Guest");
    manager.attachSocket(guestSession.sessionToken, "socket-guest");
    const guest = guestSession.player;

    manager.handleDisconnect("socket-guest");
    assert.equal(guest.connected, false);
    assert.equal(room.players.has(guest.id), true, "seat is held during the grace period");

    // Reconnect within the grace window cancels removal.
    const reattached = manager.attachSocket(guestSession.sessionToken, "socket-guest-2");
    assert.equal(reattached.player.connected, true);
    await delay(55);
    assert.equal(room.players.has(guest.id), true);

    manager.handleDisconnect("socket-guest-2");
    await delay(70);
    assert.equal(room.players.has(guest.id), false);

    manager.handleDisconnect("socket-host");
    await delay(70);
    assert.equal(manager.rooms.size, 0);
    assert.equal(manager.sessions.size, 0);
    assert.ok(events.some((entry) => entry.event === SOCKET_EVENTS.ROOM_CLOSED && entry.payload.reason === "empty"));
  } finally {
    manager.dispose();
  }
});

test("timed-out racers are marked DNF and unfinished rooms are still cleared", async () => {
  const { manager, events, clock } = createTestManager({ raceTimeLimitMs: 900, finishedRoomTtlMs: 40 });
  try {
    const { room, player: host, sessionToken } = manager.createRoom("Solo");
    manager.attachSocket(sessionToken, "socket-solo");
    manager.updateSettings(room.code, host.id, { mapId: "snow-forest-adventure", laps: 1 });
    manager.startRace(room.code, host.id);
    manager.beginRace(room, clock.now);

    manager.updateInput(room.code, host.id, { seq: 1, throttle: 1, steer: 0, drift: false });
    for (let i = 0; i < 60; i += 1) {
      clock.now += RACE_CONFIG.TICK_MS;
      manager.stepRace(room, RACE_CONFIG.TICK_DT, clock.now);
    }
    assert.equal(room.status, "finished");
    const state = manager.serializeRoom(room);
    assert.equal(state.results.length, 1);
    assert.equal(state.results[0].dnf, true);
    assert.equal(state.results[0].finishTime, null);
    assert.equal(state.players[0].dnf, true);

    await delay(80);
    assert.equal(manager.rooms.size, 0);
    assert.equal(manager.sessions.size, 0);
    assert.ok(events.some((entry) => entry.event === SOCKET_EVENTS.ROOM_CLOSED && entry.payload.reason === "completed"));
  } finally {
    manager.dispose();
  }
});

test("a disconnected racer is classified as DNF when everyone still connected finishes", () => {
  const { manager, clock } = createTestManager({ disconnectGraceMs: 60_000 });
  try {
    const hostSession = manager.createRoom("Host");
    manager.attachSocket(hostSession.sessionToken, "socket-host");
    const { room } = hostSession;
    const guestSession = manager.joinRoom(room.code, "Guest");
    manager.attachSocket(guestSession.sessionToken, "socket-guest");
    manager.setReady(room.code, guestSession.player.id, true);
    manager.updateSettings(room.code, hostSession.player.id, { mapId: "frozen-lake-challenge", laps: 1 });
    manager.startRace(room.code, hostSession.player.id);
    manager.beginRace(room, clock.now);

    manager.handleDisconnect("socket-guest");
    assert.equal(room.players.get(guestSession.player.id).connected, false);

    finishRaceWithAutopilot(manager, room, clock);
    assert.equal(room.status, "finished");
    const results = manager.serializeRoom(room).results;
    assert.equal(results.length, 2);
    assert.equal(results[0].name, "Host");
    assert.equal(results[0].dnf, false);
    assert.equal(results[1].name, "Guest");
    assert.equal(results[1].dnf, true);
    assert.equal(results[1].finishTime, null);
  } finally {
    manager.dispose();
  }
});

test("quick race fills with five server bots who finish on every environment", () => {
  const { manager, clock } = createTestManager({ finishedRoomTtlMs: 5000 });
  try {
    for (const mapId of ["summit-to-valley-descent", "alpine-mountain-rush", "frozen-lake-challenge", "snow-forest-adventure", "ice-cave-extreme", "arctic-blizzard-track"]) {
      const { room } = manager.createRoom("Quick", { mode: "quick", mapId, laps: 1 });
      assert.equal(room.status, "countdown", "solo modes skip the lobby");
      assert.equal(room.players.size, 6);
      assert.equal([...room.players.values()].filter((player) => player.isBot).length, 5);
      assert.throws(() => manager.joinRoom(room.code, "Intruder"), /already underway/);

      clock.now += 1001;
      manager.beginRace(room, clock.now);
      const steps = finishRaceWithAutopilot(manager, room, clock);
      assert.equal(room.status, "finished", `${mapId} quick race should finish`);
      assert.ok(steps < 30 * 150, `${mapId} bots took too long (${steps} ticks)`);

      const results = manager.serializeRoom(room).results;
      assert.equal(results.length, 6);
      assert.equal(results.filter((result) => result.isBot).length, 5);
      assert.ok(results.every((result) => result.dnf === false && result.finishTime > 0));
      assert.deepEqual(results.map((result) => result.place), [1, 2, 3, 4, 5, 6]);
      assert.ok(results.every((result) => result.xp > 0 && result.coins >= 0));
      assert.ok(results.every((result) => result.stats.checkpointsCompleted >= 3));
    }
  } finally {
    manager.dispose();
  }
});

test("practice never times out, ends early for the host, and is unranked", async () => {
  const finished = [];
  const { manager, clock } = createTestManager({
    finishedRoomTtlMs: 5000,
    raceTimeLimitMs: 500,
    onRaceFinished: (payload) => finished.push(payload),
  });
  try {
    const { room, player: host, sessionToken } = manager.createRoom("Solo", { mode: "practice", mapId: "frozen-lake-challenge" });
    manager.attachSocket(sessionToken, "socket-host");
    assert.equal(room.status, "countdown");
    clock.now += 1001;
    manager.beginRace(room, clock.now);
    assert.equal(room.raceEndsAt, null, "practice has no race time limit");

    // Ride well past the normal race time limit; the run stays open.
    const state = { seq: 0 };
    for (let i = 0; i < 30 * 30; i += 1) {
      clock.now += RACE_CONFIG.TICK_MS;
      autopilot(manager, room, getTrackGeometry(room.settings.mapId), state);
      manager.stepRace(room, RACE_CONFIG.TICK_DT, clock.now);
    }
    assert.equal(room.status, "racing");
    assert.equal(host.dnf, false);

    assert.throws(() => manager.endPractice(room.code, "not-the-host"), /Only the host|no longer/);
    manager.endPractice(room.code, host.id);
    assert.equal(room.status, "finished");
    const results = manager.serializeRoom(room).results;
    assert.equal(results.length, 1);
    assert.equal(results[0].dnf, false);
    assert.ok(results[0].stats.distance > 0);
    assert.equal(results[0].xp, 15);
    assert.equal(results[0].coins, 5);

    await delay(0);
    assert.equal(finished.length, 1);
    assert.equal(finished[0].ranked, false);
    assert.equal(finished[0].mode, "practice");
  } finally {
    manager.dispose();
  }
});

test("time trial defaults to a single ranked lap and ends when the racer finishes", () => {
  const { manager, clock } = createTestManager({ finishedRoomTtlMs: 5000 });
  try {
    const { room } = manager.createRoom("Trialist", { mode: "trial", mapId: "snow-forest-adventure" });
    assert.equal(room.settings.laps, 1);
    assert.equal("isPublic" in room, false);
    assert.equal(room.status, "countdown");
    clock.now += 1001;
    manager.beginRace(room, clock.now);
    finishRaceWithAutopilot(manager, room, clock);
    assert.equal(room.status, "finished");
    const results = manager.serializeRoom(room).results;
    assert.equal(results.length, 1);
    assert.equal(results[0].dnf, false);
    assert.ok(results[0].finishTime > 0);
    assert.ok(results[0].bestLap > 0);
    assert.equal(results[0].isHost, true);
    assert.ok(results[0].xp >= 160, "winning time trial pays the full XP bonus");
  } finally {
    manager.dispose();
  }
});

test("rooms are invite-only: no public mode, discovery or quick join; downhill always runs one lap", () => {
  const { manager } = createTestManager({ finishedRoomTtlMs: 5000 });
  try {
    assert.equal(typeof manager.getPublicRooms, "undefined");
    assert.equal(typeof manager.quickJoin, "undefined");
    assert.throws(() => manager.createRoom("PublicHost", { mode: "public" }), /valid game mode/i);

    const hosted = manager.createRoom("PrivateHost", { mode: "private", mapId: "summit-to-valley-descent", laps: 5 });
    assert.equal("isPublic" in hosted.room, false);
    assert.equal(hosted.room.mode, "private");
    assert.equal(hosted.room.settings.laps, 1, "downhill rooms force a single run");

    // Join requires the unique room code; discovery helpers are gone.
    const joined = manager.joinRoom(hosted.room.code, "GuidedGuest");
    assert.equal(joined.room.code, hosted.room.code);
    assert.equal(joined.room.players.size, 2);
    assert.equal(JSON.stringify(manager.serializeRoom(hosted.room)).includes("isPublic"), false);

    // Laps remain forced to one when the host switches back to the downhill map.
    assert.throws(() => manager.startRace(hosted.room.code, hosted.player.id), /ready/);
    manager.setReady(hosted.room.code, joined.player.id, true);
    manager.updateSettings(hosted.room.code, hosted.player.id, { mapId: "alpine-mountain-rush", laps: 4 });
    assert.equal("laps" in hosted.room.settings, true);
    manager.updateSettings(hosted.room.code, hosted.player.id, { mapId: "summit-to-valley-descent", laps: 4 });
    assert.equal(hosted.room.settings.laps, 1);
    manager.startRace(hosted.room.code, hosted.player.id);
    assert.equal(hosted.room.status, "countdown");
    assert.throws(() => manager.joinRoom(hosted.room.code, "LateGuest"), /already underway/);
  } finally {
    manager.dispose();
  }
});

test("racer collisions knock both skaters apart and slipstream flags a trailer", async () => {
  const { applyRacerInteractions } = await import("../src/game/race-game.js");
  const geometry = getTrackGeometry("alpine-mountain-rush");
  const point = geometry.pointAt(0.1, 0);
  const makeRacer = (id, seat, dx, dz, heading = point.heading, speed = 300) => ({
    id,
    seatNumber: seat,
    x: point.x + dx,
    z: point.z + dz,
    y: 0,
    heading,
    speed,
    knockVx: 0,
    knockVz: 0,
    knockMs: 0,
    drafting: false,
    collisions: 0,
    finished: false,
  });
  const a = makeRacer("a", 1, 0, 0);
  const b = makeRacer("b", 2, 10, 0);
  const room = { players: new Map([["a", a], ["b", b]]) };
  applyRacerInteractions(room, geometry);
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= RACE_CONFIG.PLAYER_RADIUS * 2 - 0.01, "overlap resolved");
  assert.ok(a.knockMs > 0 && b.knockMs > 0);
  assert.equal(a.collisions, 1);
  assert.equal(b.collisions, 1);

  // Trailer sits 70 units behind the leader's heading (same direction).
  const leader = makeRacer("leader", 1, 0, 0);
  const trailer = makeRacer(
    "trailer",
    2,
    -Math.cos(point.heading) * 70,
    -Math.sin(point.heading) * 70,
  );
  const draftRoom = { players: new Map([["leader", leader], ["trailer", trailer]]) };
  applyRacerInteractions(draftRoom, geometry);
  assert.equal(trailer.drafting, true);
  assert.equal(leader.drafting, false);
  assert.equal(trailer.collisions, 0);
});

test("host removes a lobby player, non-hosts are rejected, and the old session is revoked", () => {
  const { manager } = createTestManager();
  try {
    const hostSession = manager.createRoom("Host");
    const { room } = hostSession;
    const guestSession = manager.joinRoom(room.code, "Guest");
    const guest = guestSession.player;
    manager.attachSocket(hostSession.sessionToken, "socket-host");
    manager.attachSocket(guestSession.sessionToken, "socket-guest");

    assert.throws(() => manager.kickPlayer(room.code, guest.id, hostSession.player.id), /Only the host/);
    const kicked = manager.kickPlayer(room.code, hostSession.player.id, guest.id);
    assert.equal(kicked.player.id, guest.id);
    assert.equal(room.players.has(guest.id), false);
    assert.equal(room.players.size, 1);
    assert.equal(manager.attachSocket(guestSession.sessionToken, "socket-guest"), null, "revoked session cannot rejoin");
    assert.equal(manager.getRoomSummary(room.code).playerCount, 1);
    assert.throws(() => manager.kickPlayer(room.code, hostSession.player.id, hostSession.player.id), /host cannot remove themselves/);
  } finally {
    manager.dispose();
  }
});

test("stale rooms and finished rooms are swept during maintenance", () => {
  const { manager, clock } = createTestManager({ roomIdleTtlMs: 500, finishedRoomTtlMs: 5000 });
  try {
    const first = manager.createRoom("Idle");
    manager.attachSocket(first.sessionToken, "socket-idle");
    manager.leaveBySession(first.sessionToken);
    assert.equal(manager.rooms.size, 0, "graceful leave clears the last player immediately");

    const second = manager.createRoom("Sweep");
    manager.attachSocket(second.sessionToken, "socket-sweep");
    const room = second.room;
    manager.handleDisconnect("socket-sweep");
    // Remove the per-player grace timer effect by moving the clock far forward.
    clock.now += 1000;
    manager.sweepStaleRooms();
    assert.equal(manager.rooms.has(room.code), false);
  } finally {
    manager.dispose();
  }
});
