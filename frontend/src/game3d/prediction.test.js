import { describe, expect, it } from "vitest";
import {
  MAPS,
  SKATERS,
  createRacerPhysicsState,
  getTrackGeometry,
  nearestTrackSample,
  routeRecoveryDistance,
  stepRacer,
} from "@snow-me-masti/shared";
import { LocalPredictor, SnapshotBuffer, TICK_DT, interpolateRacer } from "./prediction.js";

describe("client prediction, reconciliation, and snapshot interpolation", () => {
  it("replays unacknowledged inputs and converges cleanly to server state", () => {
    const geometry = getTrackGeometry(MAPS[0].id);
    const spawn = geometry.pointAt(0.1, 0);
    const predictor = new LocalPredictor({
      geometry,
      skaterId: SKATERS[0].id,
      sledId: "balanced-sled",
      playerId: "p1",
    });

    // Authoritative initial snapshot
    const server0 = { ...createRacerPhysicsState(spawn), id: "p1", inputSeq: 0 };
    predictor.applyServer(server0);
    expect(predictor.ready).toBe(true);

    // Client predicts 4 forward ticks locally
    const input = { throttle: 1, steer: 0.15, drift: false, jump: false };
    let expectedServer = server0;
    for (let seq = 1; seq <= 4; seq += 1) {
      predictor.addInput(seq, input);
      expectedServer = stepRacer(expectedServer, input, predictor.equipment, geometry, TICK_DT);
    }
    expect(predictor.pending.length).toBe(4);

    // Server acknowledges through seq 2 — client replays seq 3 & 4 and matches exactly!
    let serverAt2 = server0;
    serverAt2 = stepRacer(serverAt2, input, predictor.equipment, geometry, TICK_DT);
    serverAt2 = stepRacer(serverAt2, input, predictor.equipment, geometry, TICK_DT);
    const replayed = predictor.applyServer({ ...serverAt2, id: "p1", inputSeq: 2 });

    expect(replayed).toBe(2);
    expect(Math.hypot(predictor.state.x - expectedServer.x, predictor.state.z - expectedServer.z)).toBeLessThan(0.05);
    expect(predictor.lastReconcileDiff).toBeLessThan(0.05);
  });

  it("smoothly blends small server correction offset to zero over frames", () => {
    const geometry = getTrackGeometry(MAPS[0].id);
    const spawn = geometry.pointAt(0.1, 0);
    const predictor = new LocalPredictor({
      geometry,
      skaterId: SKATERS[0].id,
      sledId: "balanced-sled",
      playerId: "p1",
    });
    predictor.applyServer({ ...createRacerPhysicsState(spawn), id: "p1", inputSeq: 0 });
    predictor.applyServer({ ...createRacerPhysicsState({ ...spawn, x: spawn.x + 12 }), id: "p1", inputSeq: 1 });

    const before = Math.hypot(predictor.correction.x, predictor.correction.z);
    expect(before).toBeGreaterThan(5);
    predictor.decayCorrection(0.1);
    const after = Math.hypot(predictor.correction.x, predictor.correction.z);
    expect(after).toBeLessThan(before);
  });

  it("interpolates position, velocity, heading wraparound, lean, balance, and crash flags", () => {
    const a = {
      id: "r1", x: 0, z: 0, y: 0, vx: 100, vz: 0, vy: 50,
      heading: Math.PI - 0.1, speed: 100, slip: 0.1, lean: -0.2,
      balance: 80, crashed: false, airborne: true,
    };
    const b = {
      id: "r1", x: 100, z: 50, y: 20, vx: 200, vz: 40, vy: -50,
      heading: -Math.PI + 0.1, speed: 200, slip: 0.5, lean: 0.4,
      balance: 40, crashed: true, airborne: false,
    };
    const mid = interpolateRacer(a, b, 0.5);
    expect(mid.x).toBeCloseTo(50, 3);
    expect(mid.z).toBeCloseTo(25, 3);
    expect(mid.y).toBeCloseTo(10, 3);
    expect(mid.vx).toBeCloseTo(150, 3);
    expect(mid.balance).toBeCloseTo(60, 3);
    // Shortest arc crosses +/- PI instead of going through 0
    expect(Math.abs(mid.heading)).toBeGreaterThan(3.0);
    expect(mid.crashed).toBe(true);
    expect(mid.airborne).toBe(false);
  });

  it("buffers snapshots and tracks packet interval/jitter cleanly", () => {
    const buf = new SnapshotBuffer({ delayMs: 80 });
    buf.push([{ id: "a", x: 0, z: 0, heading: 0, speed: 0 }], 1000);
    buf.push([{ id: "a", x: 100, z: 0, heading: 0, speed: 100 }], 1050);
    buf.push([{ id: "a", x: 200, z: 0, heading: 0, speed: 100 }], 1110);

    const sampled = buf.sample(1105); // target = 1025 -> halfway between frame 0 and 1
    expect(sampled.get("a").x).toBeCloseTo(50, 1);
    expect(buf.avgIntervalMs).toBeGreaterThan(40);
  });

  it("predicts route recovery locally and snaps away stale visual correction", () => {
    const geometry = getTrackGeometry(MAPS[0].id);
    const offRoute = geometry.pointAt(0.3, geometry.halfWidth + 70);
    const predictor = new LocalPredictor({
      geometry,
      skaterId: SKATERS[0].id,
      sledId: "balanced-sled",
      playerId: "p1",
    });
    const far = createRacerPhysicsState({ x: offRoute.x, z: offRoute.z, heading: offRoute.heading });
    predictor.applyServer({ ...far, id: "p1", inputSeq: 0 });
    predictor.correction.x = 30;
    predictor.correction.z = -20;

    predictor.addInput(1, { throttle: 1, steer: 0.5, drift: false, jump: false });

    const state = predictor.state;
    expect(state.routeRecovered).toBe(true);
    expect(state.routeRecoveryCount).toBe(1);
    expect(nearestTrackSample(geometry, state.x, state.z).distance).toBeLessThanOrEqual(routeRecoveryDistance(geometry));
    expect(predictor.correction.x).toBe(0);
    expect(predictor.correction.z).toBe(0);
    expect(predictor.correction.y).toBe(0);
    expect(predictor.visual().x).toBeCloseTo(state.x, 6);
  });

  it("snaps remote and reconciled racers to route recovery instead of sliding them across terrain", () => {
    const prev = { id: "r1", x: 800, z: -900, y: 20, heading: 1, speed: 200, routeRecoveryCount: 0 };
    const next = { id: "r1", x: 0, z: 0, y: 0, heading: 0, speed: 60, routeRecoveryCount: 1 };
    const mid = interpolateRacer(prev, next, 0.5);
    expect(mid.x).toBe(0);
    expect(mid.z).toBe(0);
    expect(mid.heading).toBe(0);

    const geometry = getTrackGeometry(MAPS[0].id);
    const spawn = geometry.pointAt(0.1, 0);
    const predictor = new LocalPredictor({
      geometry,
      skaterId: SKATERS[0].id,
      sledId: "balanced-sled",
      playerId: "p1",
    });
    predictor.applyServer({ ...createRacerPhysicsState(spawn), id: "p1", inputSeq: 0, routeRecoveryCount: 0 });
    predictor.correction.x = 25;
    predictor.correction.z = 25;
    predictor.applyServer({
      ...createRacerPhysicsState({ ...spawn, x: spawn.x - 40 }),
      id: "p1",
      inputSeq: 0,
      routeRecoveryCount: 1,
    });
    expect(predictor.correction.x).toBe(0);
    expect(predictor.correction.z).toBe(0);
  });
});
