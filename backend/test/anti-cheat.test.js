import test from "node:test";
import assert from "node:assert/strict";
import { RACE_CONFIG, PHYSICS, createRacerPhysicsState } from "@snow-me-masti/shared";
import { auditRacerPhysics, createAntiCheatState, validateInputPacket } from "../src/game/anti-cheat.js";

test("anti-cheat validates input range, replays, reconnect resets, and rate flooding", () => {
  const player = { antiCheat: createAntiCheatState() };
  const t0 = 1000;

  assert.equal(validateInputPacket(player, { seq: 1, throttle: 1, steer: 0 }, t0).ok, true);
  assert.equal(validateInputPacket(player, { seq: 25, throttle: 1, steer: -0.5, drift: true }, t0 + 10).ok, true);
  // Out-of-range throttle rejected
  assert.equal(validateInputPacket(player, { seq: 26, throttle: 5, steer: 0 }, t0 + 20).ok, false);
  // Non-finite input rejected
  assert.equal(validateInputPacket(player, { seq: 27, throttle: Number.NaN, steer: 0 }, t0 + 30).ok, false);
  // Sequence replay rejected once seq > 20
  const replay = validateInputPacket(player, { seq: 10, throttle: 1, steer: 0 }, t0 + 40);
  assert.equal(replay.ok, false);
  assert.equal(replay.reason, "seq-replay");
  // Reconnect restart at seq=1 allowed
  assert.equal(validateInputPacket(player, { seq: 1, throttle: 1, steer: 0 }, t0 + 50).ok, true);

  // Flooding past rate limit rejected
  const floodPlayer = { antiCheat: createAntiCheatState() };
  let rejected = 0;
  for (let i = 0; i < RACE_CONFIG.INPUT_RATE_LIMIT + 10; i += 1) {
    const res = validateInputPacket(floodPlayer, { seq: i, throttle: 1, steer: 0 }, 5000);
    if (!res.ok) rejected += 1;
  }
  assert.equal(rejected, 10);
});

test("anti-cheat clamps speed hacks, impossible teleports, NaN state, and extreme altitude", () => {
  const player = {
    ...createRacerPhysicsState({ x: 0, z: 0, heading: 0 }),
    antiCheat: createAntiCheatState(),
  };
  const previous = { x: 0, z: 0, y: 0, vx: 100, vz: 0, vy: 0, heading: 0, speed: 100 };

  // Inject speed hack + teleport + altitude spike
  player.vx = 5000;
  player.vz = 0;
  player.x = 2000;
  player.y = 9999;
  player.vy = 500;

  const ok = auditRacerPhysics(player, previous, RACE_CONFIG.TICK_DT, 2000);
  assert.equal(ok, false);
  assert.ok(Math.hypot(player.vx, player.vz) <= PHYSICS.HARD_MAX_SPEED + 0.01);
  assert.ok(player.x < 200, "teleport displacement must be clamped");
  assert.ok(player.y <= 340, "altitude must be clamped");
  assert.equal(player.vy, 0);
  assert.ok(player.antiCheat.violations >= 3);

  // Inject NaN
  player.x = Number.NaN;
  assert.equal(auditRacerPhysics(player, previous, RACE_CONFIG.TICK_DT, 2100), false);
  assert.equal(Number.isFinite(player.x), true);
});
