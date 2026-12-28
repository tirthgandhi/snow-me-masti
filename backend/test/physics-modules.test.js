import test from "node:test";
import assert from "node:assert/strict";
import {
  MAPS,
  PHYSICS,
  RACE_CONFIG,
  SHARED_EQUIPMENT_PROFILE,
  SKATERS,
  SLEDS,
  SURFACE_FRICTION,
  SURFACES,
  applyBalanceImpact,
  applySlipstream,
  castGroundRay,
  composeVelocity,
  computeLandingImpact,
  computeWindAndAero,
  createPhysicsConfig,
  createRacerPhysicsState,
  decomposeVelocity,
  detectSlope,
  getTrackGeometry,
  resolveEquipment,
  resolveObstacleCollisions,
  resolveRacerCollisions,
  sampleDynamicWind,
  stepBalance,
  stepDriftAndLateralFriction,
  stepRacer,
  stepRacerFixed,
  stepSteering,
} from "@snow-me-masti/shared";

test("surface friction coefficients are ordered realistically (ice < packed < fresh < rough < off)", () => {
  assert.ok(SURFACES.ice.muKinetic < SURFACES.packed.muKinetic);
  assert.ok(SURFACES.packed.muKinetic < SURFACES.fresh.muKinetic);
  assert.ok(SURFACES.fresh.muKinetic < SURFACES.rough.muKinetic);
  assert.ok(SURFACES.rough.muKinetic < SURFACES.off.muKinetic);
  assert.ok(SURFACES.ice.muRolling < SURFACES.packed.muRolling);
  assert.ok(SURFACES.fresh.landingAbsorption > SURFACES.packed.landingAbsorption);
  assert.ok(SURFACES.packed.landingAbsorption > SURFACES.ice.landingAbsorption);
  assert.ok(SURFACE_FRICTION.ice.lateralGrip < SURFACE_FRICTION.packed.lateralGrip);
});

test("createPhysicsConfig allows safe non-mutating overrides", () => {
  const custom = createPhysicsConfig({ movement: { baseMaxSpeed: 420 }, wind: { gustAmplitude: 0.9 } });
  assert.equal(custom.movement.baseMaxSpeed, 420);
  assert.equal(custom.wind.gustAmplitude, 0.9);
  assert.equal(PHYSICS.BASE_MAX_SPEED, 370);
  assert.equal(Object.isFrozen(custom), true);
  assert.equal(Object.isFrozen(custom.movement), true);
});

test("all skater and sled types share identical handling while visuals may differ", () => {
  const speedSled = resolveEquipment({ skater: SKATERS[0], sled: SLEDS.find((s) => s.id === "speed-sled") });
  const driftSled = resolveEquipment({ skater: SKATERS[1], sled: SLEDS.find((s) => s.id === "drift-sled") });
  const beginnerSled = resolveEquipment({ skater: SKATERS[2], sled: SLEDS.find((s) => s.id === "beginner-sled") });

  for (const field of ["speed", "accel", "grip", "stability", "mass", "aero", "turnResponse", "driftFactor", "jumpPower", "brakePower", "airControl", "crashResistance"]) {
    assert.equal(speedSled[field], 1, `shared ${field}`);
    assert.equal(driftSled[field], speedSled[field]);
    assert.equal(beginnerSled[field], speedSled[field]);
  }
  assert.equal(Object.isFrozen(SHARED_EQUIPMENT_PROFILE), true);
  assert.ok(beginnerSled.runnerOffset > speedSled.runnerOffset, "visual runner offset may differ");
});

test("ground raycast and 3D slope detection return normalized normals and detect ramps", () => {
  const geometry = getTrackGeometry(MAPS[0].id);
  const sample = geometry.pointAt(0.1, 0);
  const ray = castGroundRay(geometry, sample.x, sample.z, 12, sample.heading);

  assert.equal(ray.hit, true);
  assert.equal(ray.grounded, false);
  assert.ok(ray.clearance > 10);
  const normLen = Math.hypot(ray.normal.x, ray.normal.y, ray.normal.z);
  assert.ok(Math.abs(normLen - 1) < 1e-4, "ground normal must be unit length");

  const slope = detectSlope(geometry, ray.nearest, sample.x, sample.z, sample.heading);
  assert.ok(slope.slopeDegrees >= 0 && slope.slopeDegrees < 45);
  assert.ok(slope.normalForceFactor > 0.65 && slope.normalForceFactor <= 1.05);

  const ramp = geometry.ramps[0];
  const onRamp = castGroundRay(geometry, ramp.x, ramp.z, 0, ramp.heading);
  assert.ok(onRamp.rampHeight > 0, "ramp center reports elevated height");
  assert.ok(onRamp.slope.ramp !== null);
  assert.ok(onRamp.normal.y < 0.999, "ramp normal is tilted");
});

test("gravity accelerates sleds faster downhill than uphill on alpine slopes", () => {
  const geometry = getTrackGeometry("alpine-mountain-rush");
  // Find a clearly sloped sample where grade < -0.025 (downhill).
  const downhillSample = geometry.samples.find((s) => s.slope < -0.025);
  assert.ok(downhillSample, "expected a downhill segment on Alpine Mountain Rush");

  const downStart = createRacerPhysicsState({
    x: downhillSample.x,
    z: downhillSample.z,
    heading: downhillSample.heading,
  });
  const upStart = createRacerPhysicsState({
    x: downhillSample.x,
    z: downhillSample.z,
    heading: downhillSample.heading + Math.PI,
  });

  let down = downStart;
  let up = upStart;
  for (let i = 0; i < 30; i += 1) {
    down = stepRacer(down, { throttle: 0, steer: 0 }, SKATERS[0], geometry, RACE_CONFIG.TICK_DT);
    up = stepRacer(up, { throttle: 0, steer: 0 }, SKATERS[0], geometry, RACE_CONFIG.TICK_DT);
  }
  assert.ok(down.speed > 5, `expected downhill coast acceleration, got ${down.speed}`);
  assert.ok(up.speed < down.speed, "coasting uphill must gain far less speed than downhill");
});

test("real velocity decomposition creates genuine lateral sliding on ice vs packed snow", () => {
  const vel = composeVelocity(300, 0, 0);
  const decomp = decomposeVelocity(vel.vx, vel.vz, Math.PI / 6);
  assert.ok(Math.abs(decomp.vForward - Math.cos(Math.PI / 6) * 300) < 1e-4);
  assert.ok(decomp.vLateral < -100, "turning heading leaves real sideways momentum");

  const iceOut = stepDriftAndLateralFriction({
    vForward: 280,
    vLateral: -120,
    steer: 1,
    driftRequested: true,
    surface: SURFACES.ice,
    equipment: resolveEquipment(SKATERS[0]),
    dt: 0.1,
  });
  const packedOut = stepDriftAndLateralFriction({
    vForward: 280,
    vLateral: -120,
    steer: 1,
    driftRequested: false,
    surface: SURFACES.packed,
    equipment: resolveEquipment(SKATERS[0]),
    dt: 0.1,
  });
  assert.ok(
    Math.abs(iceOut.vLateral) > Math.abs(packedOut.vLateral),
    "ice drifting preserves significantly more lateral slide than packed snow",
  );
  assert.notEqual(iceOut.slipAngle, 0);
});

test("speed-dependent steering damps yaw rate and responds to counter-steer", () => {
  const eq = resolveEquipment(SKATERS[0]);
  const slow = stepSteering({
    heading: 0, yawRate: 0, steer: 1, forwardSpeed: 20, surface: SURFACES.packed, equipment: eq, dt: 0.05,
  });
  const mid = stepSteering({
    heading: 0, yawRate: 0, steer: 1, forwardSpeed: 180, surface: SURFACES.packed, equipment: eq, dt: 0.05,
  });
  const fast = stepSteering({
    heading: 0, yawRate: 0, steer: 1, forwardSpeed: 420, surface: SURFACES.packed, equipment: eq, dt: 0.05,
  });
  assert.ok(mid.yawRate > slow.yawRate, "mid speed turns faster than near-stationary");
  assert.ok(fast.yawRate < mid.yawRate, "high speed introduces controlled understeer");
  assert.ok(mid.lean > 0, "turning banks/leans the sled");
});

test("dynamic wind gusts vary deterministically and slipstream cuts aero drag", () => {
  const geometry = getTrackGeometry("arctic-blizzard-track");
  const w0 = sampleDynamicWind(geometry, 0);
  const w1 = sampleDynamicWind(geometry, 1.5);
  const w0Repeat = sampleDynamicWind(geometry, 0);
  assert.deepEqual(w0, w0Repeat);
  assert.notEqual(w0.gust, w1.gust, "blizzard wind should gust over time");

  const eq = resolveEquipment(SKATERS[0]);
  const openAir = computeWindAndAero({
    vx: 350, vz: 0, heading: 0, drafting: false, draftStrength: 0, equipment: eq, geometry, simTime: 0.5,
  });
  const tucked = computeWindAndAero({
    vx: 350, vz: 0, heading: 0, drafting: true, draftStrength: 1, equipment: eq, geometry, simTime: 0.5,
  });
  assert.ok(Math.abs(tucked.ax) < Math.abs(openAir.ax) || tucked.ax > openAir.ax, "drafting lowers headwind/aero drag");

  // Slipstream strength scales smoothly with position inside leader wake.
  const leader = { id: "l", x: 100, z: 0, y: 0, heading: 0, speed: 300, finished: false, crashed: false };
  const close = { id: "c", x: 50, z: 0, y: 0, heading: 0, speed: 300, finished: false, crashed: false };
  const far = { id: "f", x: -20, z: 10, y: 0, heading: 0, speed: 300, finished: false, crashed: false };
  applySlipstream([leader, close, far]);
  assert.equal(close.drafting, true);
  assert.equal(far.drafting, true);
  assert.ok(close.draftStrength > far.draftStrength);
  assert.equal(leader.drafting, false);
});

test("jumping conserves horizontal momentum and landing calculates surface-aware impact", () => {
  const geometry = getTrackGeometry("frozen-lake-challenge");
  const sample = geometry.pointAt(0.1, 0);
  let state = createRacerPhysicsState({ x: sample.x, z: sample.z, heading: sample.heading });
  state.vx = Math.cos(sample.heading) * 280;
  state.vz = Math.sin(sample.heading) * 280;
  state.speed = 280;

  const events = [];
  state = stepRacer(state, { throttle: 1, steer: 0, jump: true }, SKATERS[0], geometry, RACE_CONFIG.TICK_DT, { events });
  assert.equal(state.airborne, true);
  assert.ok(events.some((e) => e.type === "launch" && e.reason === "jump"));

  // Rotate hard in mid-air: horizontal momentum direction should stay mostly aligned with takeoff!
  const takeOffDirX = state.vx / Math.hypot(state.vx, state.vz);
  const takeOffDirZ = state.vz / Math.hypot(state.vx, state.vz);
  for (let i = 0; i < 6; i += 1) {
    state = stepRacer(state, { throttle: 1, steer: 1, jump: false }, SKATERS[0], geometry, RACE_CONFIG.TICK_DT);
  }
  const midAirDirX = state.vx / Math.hypot(state.vx, state.vz);
  const midAirDirZ = state.vz / Math.hypot(state.vx, state.vz);
  const dot = takeOffDirX * midAirDirX + takeOffDirZ * midAirDirZ;
  assert.ok(dot > 0.96, `airborne momentum should be conserved (dot=${dot.toFixed(3)})`);

  // Compare landing impact on fresh snow vs glassy ice.
  const eq = resolveEquipment(SKATERS[0]);
  const iceImpact = computeLandingImpact({
    vx: 260, vy: -420, vz: 0, heading: 0, normal: { x: 0, y: 1, z: 0 }, surface: SURFACES.ice, equipment: eq,
  });
  const freshImpact = computeLandingImpact({
    vx: 260, vy: -420, vz: 0, heading: 0, normal: { x: 0, y: 1, z: 0 }, surface: SURFACES.fresh, equipment: eq,
  });
  assert.ok(iceImpact.speedLoss > freshImpact.speedLoss, "ice landings scrub more speed than powder");
  assert.ok(iceImpact.balanceDamage > freshImpact.balanceDamage, "ice landings hit balance harder");

  // Sideways extreme slam triggers crash.
  const crashImpact = computeLandingImpact({
    vx: 300, vy: -520, vz: 0, heading: Math.PI / 2, normal: { x: 0, y: 1, z: 0 }, surface: SURFACES.ice, equipment: eq,
  });
  assert.equal(crashImpact.quality, "crash");
  assert.equal(crashImpact.triggerCrash, true);
});

test("balance drops on crash, prevents control, then recovers with invulnerability window", () => {
  const initial = createRacerPhysicsState({ x: 0, z: 0, heading: 0 });
  const hit = applyBalanceImpact(initial, 120, "hard-landing");
  assert.equal(hit.crashed, true);
  assert.equal(hit.justCrashed, true);
  assert.equal(hit.crashCount, 1);
  assert.equal(hit.crashReason, "hard-landing");

  let cur = { ...initial, ...hit };
  for (let i = 0; i < 40; i += 1) {
    const out = stepBalance({ ...cur, equipment: resolveEquipment(SKATERS[0]), dt: 0.05 });
    Object.assign(cur, out);
  }
  assert.equal(cur.crashed, false, "rider recovers automatically after crash timer");
  assert.ok(cur.recoveryMs > 0, "brief recovery invulnerability window active");
  assert.ok(cur.balance >= 50);

  // Hit during recovery window does not re-crash instantly.
  const immune = applyBalanceImpact(cur, 999, "obstacle-impact");
  assert.equal(immune.crashed, false);
});

test("obstacle collision differentiates glancing slide vs head-on impact and supports jump-over", () => {
  const geometry = getTrackGeometry(MAPS[0].id);
  const obs = geometry.obstacles[0];
  const eq = resolveEquipment(SKATERS[0]);

  const headOn = createRacerPhysicsState({ x: obs.x - obs.radius - 10, z: obs.z, heading: 0 });
  headOn.vx = 320;
  headOn.vz = 0;
  headOn.speed = 320;
  const headOnEvents = resolveObstacleCollisions(headOn, geometry, eq);
  assert.equal(headOnEvents.length, 1);
  assert.ok(headOn.vx < 0, "head-on hit reflects normal velocity");

  const glancing = createRacerPhysicsState({
    x: obs.x - 4,
    z: obs.z - (obs.radius + 10),
    heading: 0,
  });
  glancing.vx = 320;
  glancing.vz = 15;
  glancing.speed = 320;
  const glanceEvents = resolveObstacleCollisions(glancing, geometry, eq);
  assert.equal(glanceEvents.length, 1);
  assert.ok(Math.abs(glancing.vx) > Math.abs(headOn.vx), "glancing hit preserves more speed than head-on");

  const jumpedOver = createRacerPhysicsState({ x: obs.x, z: obs.z, y: 120, heading: 0 });
  jumpedOver.vx = 250;
  const airEvents = resolveObstacleCollisions(jumpedOver, geometry, eq);
  assert.equal(airEvents.length, 0, "clearing obstacle height skips horizontal collision");
});

test("racer collisions conserve pack separation and treat all cosmetic sleds equally", () => {
  const heavySled = SLEDS.find((s) => s.id === "speed-sled");
  const lightSled = SLEDS.find((s) => s.id === "drift-sled");
  const heavy = {
    ...createRacerPhysicsState({ x: 0, z: 0, heading: 0 }),
    id: "heavy",
    vx: 260,
    vz: 0,
    speed: 260,
    equipment: resolveEquipment({ skater: SKATERS[0], sled: heavySled }),
  };
  const light = {
    ...createRacerPhysicsState({ x: 20, z: 0, heading: Math.PI }),
    id: "light",
    vx: -260,
    vz: 0,
    speed: 260,
    equipment: resolveEquipment({ skater: SKATERS[0], sled: lightSled }),
  };
  const events = resolveRacerCollisions([heavy, light]);
  assert.equal(events.length, 1);
  assert.ok(Math.hypot(light.x - heavy.x, light.z - heavy.z) >= RACE_CONFIG.PLAYER_RADIUS * 2 - 0.01);
  assert.ok(Math.abs(light.knockVx) > 0, "both racers receive collision knockback");
  assert.ok(Math.abs(Math.abs(light.knockVx) - Math.abs(heavy.knockVx)) < 1e-6, "identical mass produces symmetric knockback");
});

test("stepRacerFixed gives frame-rate-independent motion between 30 Hz and 120 Hz", () => {
  const geometry = getTrackGeometry(MAPS[0].id);
  const start = geometry.pointAt(0.1, 0);
  const input = { throttle: 1, steer: 0.25, drift: false, jump: false };

  let s30 = createRacerPhysicsState({ x: start.x, z: start.z, heading: start.heading });
  let acc30 = 0;
  for (let i = 0; i < 30; i += 1) {
    const out = stepRacerFixed(s30, input, SKATERS[0], geometry, acc30, 1 / 30);
    s30 = out.state;
    acc30 = out.accumulator;
  }

  let s120 = createRacerPhysicsState({ x: start.x, z: start.z, heading: start.heading });
  let acc120 = 0;
  for (let i = 0; i < 120; i += 1) {
    const out = stepRacerFixed(s120, input, SKATERS[0], geometry, acc120, 1 / 120);
    s120 = out.state;
    acc120 = out.accumulator;
  }

  assert.ok(Math.hypot(s30.x - s120.x, s30.z - s120.z) < 0.01, "fixed-timestep physics must match across frame rates");
  assert.ok(Math.abs(s30.speed - s120.speed) < 0.01);
});
