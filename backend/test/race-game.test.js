import test from "node:test";
import assert from "node:assert/strict";
import {
  MAPS,
  PHYSICS,
  RACE_CONFIG,
  ROOM_CODE_LENGTH,
  ROOM_CODE_PREFIX,
  SKATERS,
  SLEDS,
  createRacerPhysicsState,
  getTrackGeometry,
  nearestTrackSample,
  routeRecoveryDistance,
  stepRacer,
  wrap01,
} from "@snow-me-masti/shared";
import { generateRoomCode } from "../src/game/room-code.js";
import { advancePlayer, emptyInput, setupRaceGrid } from "../src/game/race-game.js";

test("all six trails have valid, well-separated routes (five circuits plus the downhill descent)", () => {
  assert.equal(MAPS.length, 6);
  const ids = new Set();
  for (const map of MAPS) {
    assert.equal(ids.has(map.id), false, "map ids must be unique");
    ids.add(map.id);

    const geometry = getTrackGeometry(map.id);
    const downhill = map.route === "downhill";
    assert.equal(geometry.samples.length, downhill ? 320 : 260);
    assert.ok(geometry.length > 3000, `${map.name} should be a substantial route`);
    assert.ok(geometry.obstacles.length >= 4, `${map.name} needs obstacle variety`);
    assert.ok(geometry.boostPads.length >= 3, `${map.name} needs boost pads`);
    assert.equal(geometry.downhill, downhill);

    if (downhill) {
      assert.equal(map.sections.length, 5);
      assert.equal(geometry.checkpoints.length, 4);
      assert.equal(geometry.startLineS, map.startLineS);
      assert.equal(geometry.finishLineS, map.finishLineS);
      const first = geometry.samples[0];
      const last = geometry.samples[geometry.sampleCount - 1];
      assert.ok(Math.hypot(first.x - last.x, first.z - last.z) > 3000, "downhill is a point-to-point open route");
      assert.ok(first.y > last.y, "downhill starts at the summit and finishes in the valley");
      assert.ok(geometry.samples.every((sample) => sample.s >= 0 && sample.s <= 1));
      map.sections.forEach((section, index) => {
        assert.ok(section.from < section.to);
        if (index > 0) assert.ok(section.from >= map.sections[index - 1].to - 1e-9);
      });
    } else {
      // The opposite side of a circuit must never overlap this side.
      let minCenterDistance = Infinity;
      const skip = 22;
      for (let i = 0; i < geometry.sampleCount; i += 1) {
        for (let j = i + skip; j < geometry.sampleCount; j += 1) {
          if (geometry.sampleCount - (j - i) < skip) continue;
          const a = geometry.samples[i];
          const b = geometry.samples[j];
          minCenterDistance = Math.min(minCenterDistance, Math.hypot(a.x - b.x, a.z - b.z));
        }
      }
      assert.ok(
        minCenterDistance - map.halfWidth * 2 > 40,
        `${map.name} has overlapping track edges (${(minCenterDistance - map.halfWidth * 2).toFixed(1)})`,
      );
    }

    // Obstacles and boost pads must sit inside the drivable corridor.
    for (const obstacle of geometry.obstacles) {
      assert.ok(Math.abs(obstacle.offset) + obstacle.radius < map.halfWidth, `${map.name} obstacle blocks the whole track`);
    }
    for (const pad of geometry.boostPads) {
      assert.ok(Math.abs(pad.offset) < map.halfWidth - 10);
    }
  }
});

test("room codes use the SNOW-XXXX format, stay unique, and are four digits", () => {
  const seen = new Set();
  for (let i = 0; i < 400; i += 1) {
    const code = generateRoomCode(seen);
    assert.match(code, /^SNOW-\d{4}$/);
    assert.equal(code.length, ROOM_CODE_LENGTH);
    assert.ok(code.startsWith(`${ROOM_CODE_PREFIX}-`));
    assert.equal(seen.has(code), false);
    seen.add(code);
  }
});

test("skater catalogue has 10 unique racers matching the player cap with identical stats", () => {
  assert.equal(SKATERS.length, RACE_CONFIG.MAX_PLAYERS);
  assert.equal(new Set(SKATERS.map((skater) => skater.id)).size, 10);
  for (const skater of SKATERS) {
    assert.deepEqual(skater.stats, { speed: 1, accel: 1, grip: 1 });
  }
});

test("every skater and sled combination produces identical physics for the same inputs", () => {
  const geometry = getTrackGeometry("alpine-mountain-rush");
  const start = geometry.pointAt(0.1, 0);
  const run = (skater, sled) => {
    let state = createRacerPhysicsState({ x: start.x, z: start.z, heading: start.heading });
    for (let i = 0; i < 45; i += 1) {
      state = stepRacer(state, { throttle: 1, steer: i % 12 < 6 ? 0.35 : -0.35, drift: i % 9 === 0 }, { skater, sled }, geometry, RACE_CONFIG.TICK_DT);
    }
    return state;
  };
  const baseline = run(SKATERS[0], undefined);
  for (const skater of SKATERS) {
    const result = run(skater, undefined);
    assert.ok(Math.abs(result.x - baseline.x) < 1e-9 && Math.abs(result.z - baseline.z) < 1e-9);
    assert.ok(Math.abs(result.speed - baseline.speed) < 1e-9);
    assert.ok(Math.abs(result.heading - baseline.heading) < 1e-9);
  }
  for (const sled of SLEDS) {
    const result = run(SKATERS[3], sled);
    assert.ok(Math.abs(result.x - baseline.x) < 1e-9 && Math.abs(result.z - baseline.z) < 1e-9);
    assert.ok(Math.abs(result.speed - baseline.speed) < 1e-9);
    assert.ok(Math.abs(result.heading - baseline.heading) < 1e-9);
  }
});

test("physics is deterministic and responds to throttle, steering, boosts, and obstacles", () => {
  const geometry = getTrackGeometry("alpine-mountain-rush");
  const skater = SKATERS[0];
  const grid = geometry.pointAt(0.1, 0);
  const start = createRacerPhysicsState({ x: grid.x, z: grid.z, heading: grid.heading });
  const input = { throttle: 1, steer: 0, drift: false };

  let a = start;
  let b = start;
  for (let i = 0; i < 60; i += 1) {
    a = stepRacer(a, input, skater, geometry, RACE_CONFIG.TICK_DT);
    b = stepRacer(b, input, skater, geometry, RACE_CONFIG.TICK_DT);
  }
  assert.deepEqual(a, b);
  assert.ok(a.speed > 200, `expected real acceleration, got ${a.speed}`);

  const beforeHeading = a.heading;
  const turned = stepRacer(a, { throttle: 1, steer: 1, drift: false }, skater, geometry, 0.2);
  assert.notEqual(turned.heading, beforeHeading);
  const drifting = stepRacer(a, { throttle: 1, steer: 1, drift: true }, skater, geometry, 0.2);
  assert.ok(Math.abs(drifting.heading - beforeHeading) > Math.abs(turned.heading - beforeHeading));

  // Boost pad launch
  const pad = geometry.boostPads[0];
  const padState = { x: pad.x, z: pad.z, heading: 0, speed: 120, boostMs: 0, boostCooldownMs: 0, offTrack: false };
  const boosted = stepRacer(padState, input, skater, geometry, RACE_CONFIG.TICK_DT);
  assert.ok(boosted.boostMs > 0);
  assert.ok(boosted.boostCooldownMs > 0);
  assert.ok(boosted.speed > padState.speed);

  // Obstacle collision pushes the racer out and scrubs speed.
  const obstacle = geometry.obstacles[0];
  const approach = createRacerPhysicsState({ x: obstacle.x - 5, z: obstacle.z, heading: 0 });
  approach.speed = 300;
  const bounced = stepRacer(approach, input, skater, geometry, RACE_CONFIG.TICK_DT);
  const distance = Math.hypot(bounced.x - obstacle.x, bounced.z - obstacle.z);
  assert.ok(distance >= obstacle.radius + RACE_CONFIG.PLAYER_RADIUS - 0.01);
  assert.ok(bounced.speed < 300);

  // Just past the trail edge (but inside the recovery limit) handling is penalized.
  const shoulder = geometry.pointAt(0.3, geometry.halfWidth + 5);
  let offTrackState = createRacerPhysicsState({ x: shoulder.x, z: shoulder.z, heading: shoulder.heading });
  offTrackState.speed = 300;
  offTrackState.vx = Math.cos(shoulder.heading) * 300;
  offTrackState.vz = Math.sin(shoulder.heading) * 300;
  for (let i = 0; i < 8; i += 1) {
    offTrackState = stepRacer(offTrackState, { throttle: 1, steer: 0, drift: false }, skater, geometry, RACE_CONFIG.TICK_DT);
  }
  assert.equal(offTrackState.offTrack, true);
  assert.equal(offTrackState.routeRecovered, false);
  assert.ok(offTrackState.speed <= PHYSICS.BASE_MAX_SPEED * PHYSICS.OFF_TRACK_SPEED_FACTOR * 1.08);
});

test("racers who leave the route are returned to the nearest route point on every map", () => {
  for (const map of MAPS) {
    const geometry = getTrackGeometry(map.id);
    const limit = routeRecoveryDistance(geometry);
    const offRoute = geometry.pointAt(0.25, geometry.halfWidth + 70);
    const before = nearestTrackSample(geometry, offRoute.x, offRoute.z);
    assert.ok(before.distance > limit, `${map.name} test start must be outside the route`);

    let state = createRacerPhysicsState({ x: offRoute.x, z: offRoute.z, heading: offRoute.heading });
    state.speed = 300;
    state.vx = Math.cos(offRoute.heading) * 300;
    state.vz = Math.sin(offRoute.heading) * 300;
    state.balance = 30;
    state.slip = 0.4;
    state.drifting = true;
    const events = [];
    state = stepRacer(state, { throttle: 1, steer: 1, drift: true }, SKATERS[0], geometry, RACE_CONFIG.TICK_DT, { events });

    const nearest = nearestTrackSample(geometry, state.x, state.z);
    const expected = geometry.pointAt(nearest.s, 0);
    assert.ok(
      nearest.distance <= geometry.halfWidth,
      `${map.name} racer should be back inside the drivable route (${nearest.distance.toFixed(1)})`,
    );
    assert.ok(nearest.distance < 24, `${map.name} snaps back onto the route centreline`);
    assert.ok(Math.abs(nearest.s - before.s) < 0.03, `${map.name} keeps route progress`);
    assert.equal(state.routeRecovered, true);
    assert.equal(state.routeRecoveryCount, 1);
    assert.equal(state.offTrack, false);
    assert.equal(state.airborne, false);
    assert.equal(state.balance, 100);
    assert.ok(state.recoveryMs > 0, "brief recovery invulnerability begins after a snap-back");
    assert.ok(state.speed > 0 && state.speed < 300, "snap-back trims speed but keeps the racer rolling");
    assert.ok(Math.abs(state.heading - expected.heading) < 0.05, "racer faces down the trail again");
    assert.ok(events.some((event) => event.type === "recovery" && event.reason === "off-route"));
  }
});

test("an authoritative server tick accepts route recovery without anti-cheat clamping it", () => {
  const map = MAPS.find((entry) => entry.id === "summit-to-valley-descent");
  const geometry = getTrackGeometry(map.id);
  const now = 1000;
  const room = { settings: { mapId: map.id, laps: 1 }, raceStartedAt: now, finishCounter: 0, players: new Map() };
  const player = {
    id: "r1",
    seatNumber: 1,
    skaterId: SKATERS[0].id,
    connected: true,
    input: emptyInput(),
    ...createRacerPhysicsState({ x: 0, z: 0, heading: 0 }),
  };
  room.players.set(player.id, player);
  setupRaceGrid(room, now);

  const offRoute = geometry.pointAt(0.25, geometry.halfWidth + 70);
  const offStart = nearestTrackSample(geometry, offRoute.x, offRoute.z);
  assert.ok(offStart.distance > routeRecoveryDistance(geometry));
  Object.assign(player, {
    x: offRoute.x,
    z: offRoute.z,
    heading: offRoute.heading,
    speed: 320,
    vx: Math.cos(offRoute.heading) * 320,
    vz: Math.sin(offRoute.heading) * 320,
    trackS: offStart.s,
    input: { seq: 1, throttle: 1, steer: 1, drift: false, jump: false },
  });

  advancePlayer(room, player, geometry, RACE_CONFIG.TICK_DT, now + 100);

  const nearest = nearestTrackSample(geometry, player.x, player.z);
  assert.ok(nearest.distance <= geometry.halfWidth, "player is back on the trail after one server tick");
  assert.ok(Math.abs(player.trackS - offStart.s) < 0.03);
  assert.equal(player.routeRecovered, true);
  assert.equal(player.routeRecoveryCount, 1);
  assert.equal(player.antiCheat.violations, 0, "recovery teleport must not be flagged as cheating");
  assert.equal(player.distance, 0, "recovery teleport does not inflate distance stats");
  assert.ok(player.recoveryMs > 0);
});

test("lap validation requires every checkpoint and ignores a shortcut across the line", () => {
  const map = MAPS.find((entry) => entry.id === "alpine-mountain-rush");
  const geometry = getTrackGeometry(map.id);
  const now = 1000;
  const room = { settings: { mapId: map.id, laps: 1 }, raceStartedAt: now, finishCounter: 0, players: new Map() };
  const player = {
    id: "p1",
    seatNumber: 1,
    skaterId: SKATERS[0].id,
    connected: true,
    input: emptyInput(),
    ...createRacerPhysicsState({ x: 0, z: 0, heading: 0 }),
  };
  room.players.set(player.id, player);
  setupRaceGrid(room, now);
  const gridS = player.trackS;
  assert.ok(gridS > 0.8, "grid starts behind the finish line");

  // Simulate crossing the start line with no checkpoints: opens the lap, no credit.
  const startPoint = geometry.pointAt(0.001, 0);
  player.x = startPoint.x;
  player.z = startPoint.z;
  player.heading = startPoint.heading;
  player.armed = true;
  player.nextCheckpoint = 0;
  player.trackS = 0.99;
  player.speed = 300;
  arraySetPosition(player, startPoint);
  advancePlayer(room, player, geometry, RACE_CONFIG.TICK_DT, now + 100);
  assert.equal(player.lapsCompleted, 0, "cutting to the line without checkpoints must not count");

  // A clean run through all checkpoints is credited with the lap.
  player.lapsCompleted = 0;
  player.finished = false;
  player.armed = true;
  player.nextCheckpoint = 0;
  player.trackS = 0.74;
  player.lapStartMs = now;
  player.lapTimes = [];
  player.x = geometry.pointAt(0.76, 0).x;
  player.z = geometry.pointAt(0.76, 0).z;
  player.input = emptyInput();
  // Advance through every checkpoint and across the line with real physics steps.
  let clock = now + 200;
  let steerSeq = 0;
  for (let i = 0; i < 30 * 20 && !player.finished; i += 1) {
    clock += RACE_CONFIG.TICK_MS;
    const look = geometry.pointAt(wrap01(player.trackS + 0.03));
    const desired = Math.atan2(look.z - player.z, look.x - player.x);
    let difference = desired - player.heading;
    while (difference > Math.PI) difference -= Math.PI * 2;
    while (difference < -Math.PI) difference += Math.PI * 2;
    player.input = {
      seq: (steerSeq += 1),
      throttle: 1,
      steer: Math.max(-1, Math.min(1, difference * 2.6)),
      drift: false,
    };
    advancePlayer(room, player, geometry, RACE_CONFIG.TICK_DT, clock);
  }
  assert.equal(player.finished, true);
  assert.equal(player.lapsCompleted, 1);
  assert.equal(player.lapTimes.length, 1);
  assert.ok(player.finishTime > 0);
});

test("downhill run requires all checkpoints and finishes once at the valley line", () => {
  const map = MAPS.find((entry) => entry.id === "summit-to-valley-descent");
  const geometry = getTrackGeometry(map.id);
  const now = 1000;
  const room = { settings: { mapId: map.id, laps: 1 }, raceStartedAt: now, finishCounter: 0, players: new Map() };
  const player = {
    id: "d1",
    seatNumber: 1,
    skaterId: SKATERS[0].id,
    connected: true,
    input: emptyInput(),
    ...createRacerPhysicsState({ x: 0, z: 0, heading: 0 }),
  };
  room.players.set(player.id, player);
  setupRaceGrid(room, now);
  assert.ok(player.trackS < geometry.startLineS, "grid starts above the summit start line");
  assert.ok(player.trackS > 0, "grid sits on the open route");
  assert.equal(player.downhillRoute, true);

  // Teleporting straight to the finish without checkpoints does not finish the run.
  const finishPoint = geometry.pointAt(geometry.finishLineS - 0.002, 0);
  player.x = finishPoint.x;
  player.z = finishPoint.z;
  player.heading = finishPoint.heading;
  player.trackS = geometry.finishLineS - 0.005;
  player.speed = 300;
  const postFinish = geometry.pointAt(Math.min(1, geometry.finishLineS + 0.003), 0);
  player.x = postFinish.x;
  player.z = postFinish.z;
  player.trackS = geometry.finishLineS + 0.003;
  advancePlayer(room, player, geometry, RACE_CONFIG.TICK_DT, now + 100);
  assert.equal(player.finished, false);
  assert.notEqual(player.lapsCompleted, 1);

  // With checkpoints satisfied, crossing the finish line completes the single run.
  player.nextCheckpoint = geometry.checkpoints.length;
  player.trackS = geometry.finishLineS - 0.004;
  const preFinish = geometry.pointAt(player.trackS, 0);
  player.x = preFinish.x;
  player.z = preFinish.z;
  player.heading = preFinish.heading;
  player.speed = 300;
  player.x = postFinish.x;
  player.z = postFinish.z;
  advancePlayer(room, player, geometry, RACE_CONFIG.TICK_DT, now + 200);
  assert.equal(player.finished, true);
  assert.equal(player.lapsCompleted, 1);
  assert.equal(player.lapTimes.length, 1);
  assert.ok(player.finishTime > 0);
});

function arraySetPosition(player, point) {
  player.x = point.x;
  player.z = point.z;
}
