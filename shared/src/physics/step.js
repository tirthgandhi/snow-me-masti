// Fixed-timestep physics orchestrator combining all Snow Me Masti modules:
// ground raycast -> slope detection -> jump/ramp/crest launch -> steering ->
// wind/aero/gravity/throttle/brake -> drift/lateral damping -> balance/crash ->
// collision/bounds/boost pads.
//
// Pure & deterministic: runs identically on Node.js server and browser client.

import { RACE_CONFIG } from "../constants/index.js";
import { applyBalanceImpact, stepBalance } from "./balance.js";
import { resolveArenaBounds, resolveObstacleCollisions } from "./collision.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { composeVelocity, decomposeVelocity, stepDriftAndLateralFriction } from "./drift.js";
import { castGroundRay } from "./ground.js";
import { computeLandingImpact, evaluateLaunch } from "./jump.js";
import { applyRouteRecovery } from "./recovery.js";
import { stepSteering } from "./steering.js";
import {
  clamp,
  getPlanarVelocity,
  getSurfacePhysics,
  normalizeInput,
  resolveEquipment,
  safeNumber,
} from "./types.js";
import { computeWindAndAero } from "./wind.js";

function singleSubstep(state, input, equipment, geometry, step, config, eventsOut) {
  const mCfg = config.movement;
  const jCfg = config.jump;
  const lCfg = config.landing;
  const cCfg = config.collision;
  const sCfg = config.slipstream;
  const bCfg = config.balance;

  const ground = castGroundRay(geometry, state.x, state.z, state.y, state.heading, config);
  const surface = getSurfacePhysics(ground.surface, config);
  const offTrackAtStart = ground.offTrack;
  const slope = ground.slope;

  // Timers ----------------------------------------------------------------
  let boostMs = Math.max(0, (state.boostMs || 0) - step * 1000);
  let boostCooldownMs = Math.max(0, (state.boostCooldownMs || 0) - step * 1000);
  const boosting = boostMs > 0;
  let jumpCooldownMs = Math.max(0, (state.jumpCooldownMs || 0) - step * 1000);
  let rampCooldownMs = Math.max(0, (state.rampCooldownMs || 0) - step * 1000);
  let stamina = clamp(safeNumber(state.stamina, jCfg.maxStamina), 0, jCfg.maxStamina);
  let compression = Math.max(0, safeNumber(state.compression, 0) * Math.exp(-lCfg.compressionRecovery * step));
  const simTime = safeNumber(state.simTime, 0) + step;

  // Motion state ----------------------------------------------------------
  let heading = safeNumber(state.heading, 0);
  let yawRate = safeNumber(state.yawRate, 0);
  let lean = safeNumber(state.lean, 0);
  let { vx, vz } = getPlanarVelocity(state);
  let y = Math.max(0, safeNumber(state.y, 0));
  let vy = safeNumber(state.vy, 0);
  let airborne = Boolean(state.airborne) || y > ground.rampHeight + 0.08;
  let driftMs = Math.max(0, safeNumber(state.driftMs, 0));
  let driftChargeMs = Math.max(0, safeNumber(state.driftChargeMs, 0));
  let slip = safeNumber(state.slip, 0);
  let slipAngle = safeNumber(state.slipAngle, 0);
  let knockVx = safeNumber(state.knockVx, 0);
  let knockVz = safeNumber(state.knockVz, 0);
  let knockMs = Math.max(0, safeNumber(state.knockMs, 0));
  const drafting = Boolean(state.drafting);
  const draftStrength = drafting ? Math.max(0.25, safeNumber(state.draftStrength, 1)) : 0;

  let balance = safeNumber(state.balance, bCfg.maxBalance);
  let crashed = Boolean(state.crashed);
  let crashMs = Math.max(0, safeNumber(state.crashMs, 0));
  let recoveryMs = Math.max(0, safeNumber(state.recoveryMs, 0));
  let crashReason = state.crashReason || null;
  let crashCount = Math.max(0, safeNumber(state.crashCount, 0));
  let wobble = safeNumber(state.wobble, 0);
  let coyoteMs = safeNumber(state.coyoteMs, airborne ? 0 : jCfg.coyoteTimeMs);
  let jumpBufferMs = safeNumber(state.jumpBufferMs, 0);
  let lastLandingImpact = safeNumber(state.lastLandingImpact, 0);
  let lastLandingQuality = state.lastLandingQuality || null;

  let { vForward, vLateral } = decomposeVelocity(vx, vz, heading);

  // Launch checks (jump / buffer / coyote / ramp / crest) -----------------
  const launch = evaluateLaunch({
    state: {
      x: state.x,
      z: state.z,
      y,
      vy,
      airborne,
      stamina,
      jumpCooldownMs,
      rampCooldownMs,
      coyoteMs,
      jumpBufferMs,
    },
    input,
    jumpHeld: Boolean(state.jumpHeld),
    ground: { ...ground, ramps: geometry.ramps },
    equipment,
    forwardSpeed: vForward,
    crashed,
    dt: step,
    config,
  });

  y = launch.y;
  vy = launch.vy;
  stamina = launch.stamina;
  jumpCooldownMs = launch.jumpCooldownMs;
  rampCooldownMs = launch.rampCooldownMs;
  coyoteMs = launch.coyoteMs;
  jumpBufferMs = launch.jumpBufferMs;

  if (launch.launched) {
    airborne = true;
    vForward *= launch.speedScale;
    const recomposed = composeVelocity(vForward, vLateral, heading);
    vx = recomposed.vx;
    vz = recomposed.vz;
    if (eventsOut) {
      eventsOut.push({
        type: "launch",
        reason: launch.launchReason,
        x: state.x,
        y: ground.baseTrackY + y,
        z: state.z,
        vy,
      });
    }
  }

  let x = state.x;
  let z = state.z;
  let driftActive = false;

  if (airborne) {
    // ---------------------------------------------------------------------
    // Airborne physics: conserve horizontal momentum (only wind & air drag),
    // rotate body with limited air control, integrate ballistic arc.
    // ---------------------------------------------------------------------
    vy -= jCfg.airGravity * step;
    y += vy * step;

    const aero = computeWindAndAero({
      vx,
      vz,
      heading,
      airborne: true,
      drifting: false,
      drafting,
      draftStrength,
      equipment,
      geometry,
      simTime,
      config,
    });
    vx += aero.ax * step;
    vz += aero.az * step;

    // Limited air steering rotates the sled orientation without altering momentum vector.
    const steerOut = stepSteering({
      heading,
      yawRate,
      lean,
      steer: input.steer,
      forwardSpeed: vForward,
      surface,
      equipment,
      offTrack: false,
      driftActive: false,
      airborne: true,
      crashed,
      normalForceFactor: 1,
      dt: step,
      config,
    });
    heading = steerOut.heading;
    yawRate = steerOut.yawRate;
    lean = steerOut.lean;

    x += vx * step;
    z += vz * step;

    const postAir = decomposeVelocity(vx, vz, heading);
    vForward = postAir.vForward;
    vLateral = postAir.vLateral;
    slipAngle = Math.atan2(vLateral, Math.max(20, Math.abs(vForward)));
    slip += (input.steer * 0.28 - slip) * Math.min(1, 3 * step);
    stamina = Math.min(jCfg.maxStamina, stamina + jCfg.staminaRegen * jCfg.airStaminaRegenFactor * step);

    // Check touchdown against the ground raycast at new (x, z).
    const landingGround = castGroundRay(geometry, x, z, Math.max(0, y), heading, config);
    const landHeight = landingGround.rampHeight || 0;
    if (y <= landHeight) {
      y = landHeight;
      const impact = computeLandingImpact({
        vx,
        vy,
        vz,
        heading,
        normal: landingGround.normal,
        surface: getSurfacePhysics(landingGround.surface, config),
        equipment,
        config,
      });

      vy = 0;
      airborne = false;
      rampCooldownMs = jCfg.rampCooldownMs;
      coyoteMs = jCfg.coyoteTimeMs;
      compression = Math.max(compression, impact.compression);
      lastLandingImpact = impact.impactSpeed;
      lastLandingQuality = impact.quality;

      // Absorb speed according to landing alignment & snow softness.
      vx *= 1 - impact.speedLoss;
      vz *= 1 - impact.speedLoss;
      slip *= 0.4;

      if (impact.balanceDamage > 0 || impact.triggerCrash) {
        const bal = applyBalanceImpact(
          { balance, crashed, crashMs, recoveryMs, crashReason, crashCount, wobble },
          impact.balanceDamage,
          "hard-landing",
          { config, forceCrash: impact.triggerCrash },
        );
        balance = bal.balance;
        crashed = bal.crashed;
        crashMs = bal.crashMs;
        crashReason = bal.crashReason;
        crashCount = bal.crashCount;
        wobble = bal.wobble;
      }

      if (eventsOut) {
        eventsOut.push({
          type: "landing",
          quality: impact.quality,
          impactSpeed: impact.impactSpeed,
          x,
          y: landingGround.groundY,
          z,
          crashed,
        });
      }
    }
  } else {
    // ---------------------------------------------------------------------
    // Grounded snow physics: gravity along 3D surface normal, surface friction
    // coefficients, speed-dependent steering, real lateral drift velocity.
    // ---------------------------------------------------------------------
    driftActive = !crashed && input.drift && Math.abs(vForward) > config.drift.minSpeed;

    // 1. Steer heading using speed-dependent turn rate & angular velocity damping.
    const steerOut = stepSteering({
      heading,
      yawRate,
      lean,
      steer: input.steer,
      forwardSpeed: vForward,
      surface,
      equipment,
      offTrack: offTrackAtStart,
      driftActive,
      airborne: false,
      crashed,
      normalForceFactor: slope.normalForceFactor,
      dt: step,
      config,
    });
    heading = steerOut.heading;
    yawRate = steerOut.yawRate;
    lean = steerOut.lean;

    // 2. Re-project existing momentum vector (vx, vz) onto the new heading.
    // This gives REAL sideways sliding because momentum resists instant direction change!
    ({ vForward, vLateral } = decomposeVelocity(vx, vz, heading));

    // 3. Speed limits (surface + off-track + drift + boost).
    let maxSpeed = mCfg.baseMaxSpeed * equipment.speed * surface.maxSpeed;
    if (offTrackAtStart) maxSpeed *= mCfg.offTrackSpeedFactor;
    if (driftActive) maxSpeed *= config.drift.speedFactor;
    if (boosting) maxSpeed *= mCfg.boostSpeedFactor;

    // 4. Gravity along the 3D inclined plane: a_g = g * n.y * (n.x, n.z).
    const gravScale = jCfg.gravity * jCfg.slopeFactor * slope.normal.y;
    const gx = slope.normal.x * gravScale;
    const gz = slope.normal.z * gravScale;
    const fx = Math.cos(heading);
    const fz = Math.sin(heading);
    const rx = -fz;
    const rz = fx;
    vForward += (gx * fx + gz * fz) * step;
    vLateral += (gx * rx + gz * rz) * step * 0.45;

    // 5. Throttle / braking / reverse (respecting crash recovery control reduction).
    const controlScale = crashed ? bCfg.crashControlScale : 1;
    const braking = input.throttle < 0 && vForward > 0;
    const invMass = 1 / equipment.mass;
    const gripNormal = slope.normalForceFactor;

    if (crashed) {
      // Tumbling snow sled bleeds speed smoothly to a controllable stop.
      const bleed = Math.exp(-bCfg.crashSpeedBleed * step);
      vForward *= bleed;
      vLateral *= bleed;
    } else if (input.throttle > 0) {
      const accel = mCfg.baseAccel
        * equipment.accel
        * surface.accel
        * (offTrackAtStart ? mCfg.offTrackAccelFactor : 1)
        * (boosting ? mCfg.boostAccelFactor : 1)
        * gripNormal
        * controlScale;
      if (vForward < -5) {
        vForward = Math.min(0, vForward + mCfg.baseBrake * surface.brakeGrip * equipment.brakePower * gripNormal * step);
      } else {
        vForward += accel * input.throttle * step;
      }
    } else if (input.throttle < 0) {
      if (vForward > 0) {
        const brakeDecel = mCfg.baseBrake * surface.brakeGrip * equipment.brakePower * gripNormal;
        vForward = Math.max(0, vForward + brakeDecel * input.throttle * step);
      } else {
        const reverseAccel = mCfg.baseAccel
          * 0.55
          * equipment.accel
          * surface.accel
          * (offTrackAtStart ? mCfg.offTrackAccelFactor : 1);
        vForward = Math.max(-mCfg.reverseMaxSpeed, vForward + reverseAccel * input.throttle * step);
      }
    } else if (
      Math.hypot(gx, gz) < 8
      && Math.abs(vForward) < mCfg.stopSpeedEpsilon
      && Math.abs(vLateral) < mCfg.stopSpeedEpsilon
    ) {
      vForward = 0;
      vLateral = 0;
    }

    // 6. Rolling snow resistance (using surface muRolling + drag multiplier).
    const rollingFactor = 0.55 + (surface.muRolling / 0.045) * 0.45;
    const dragRate = mCfg.rollingDrag
      * (0.5 * surface.drag + 0.5 * rollingFactor)
      * (offTrackAtStart ? 1 + mCfg.offTrackDrag : 1)
      * invMass;
    vForward -= vForward * dragRate * step;

    // 7. Slipstream boost accel when tucked in another racer's wake.
    if (drafting && !crashed && input.throttle > 0) {
      vForward += sCfg.draftAccel * Math.max(0.5, draftStrength) * step;
    }

    // 8. Real lateral friction damping, slip angle, and drift charge boost.
    const driftOut = stepDriftAndLateralFriction({
      vForward,
      vLateral,
      steer: input.steer,
      braking,
      driftRequested: input.drift,
      driftMs,
      driftChargeMs,
      slip,
      surface,
      equipment,
      normalForceFactor: slope.normalForceFactor,
      offTrack: offTrackAtStart,
      crashed,
      dt: step,
      config,
    });
    vForward = driftOut.vForward;
    vLateral = driftOut.vLateral;
    driftActive = driftOut.driftActive;
    driftMs = driftOut.driftMs;
    driftChargeMs = driftOut.driftChargeMs;
    slipAngle = driftOut.slipAngle;
    slip = driftOut.slip;

    // 9. Recompose to world (vx, vz) and apply dynamic wind + quadratic aero drag.
    ({ vx, vz } = composeVelocity(vForward, vLateral, heading));
    const aero = computeWindAndAero({
      vx,
      vz,
      heading,
      airborne: false,
      drifting: driftActive,
      drafting,
      draftStrength,
      equipment,
      geometry,
      simTime,
      config,
    });
    vx += aero.ax * step;
    vz += aero.az * step;

    // Re-project to enforce smooth maxSpeed governor + hard safety ceiling.
    ({ vForward, vLateral } = decomposeVelocity(vx, vz, heading));
    if (vForward > maxSpeed) {
      vForward += (maxSpeed - vForward) * Math.min(1, mCfg.overSpeedDamping * step);
    }
    vForward = clamp(vForward, -mCfg.reverseMaxSpeed, mCfg.hardMaxSpeed);
    ({ vx, vz } = composeVelocity(vForward, vLateral, heading));

    x += vx * step;
    z += vz * step;
    y = ground.rampHeight || 0;
    stamina = Math.min(jCfg.maxStamina, stamina + jCfg.staminaRegen * step);
  }

  // Balance & crash recovery progression ----------------------------------
  const balOut = stepBalance({
    balance,
    crashed,
    crashMs,
    recoveryMs,
    crashReason,
    crashCount,
    wobble,
    slip,
    surface,
    airborne,
    speedAbs: Math.hypot(vx, vz),
    equipment,
    dt: step,
    config,
  });
  balance = balOut.balance;
  crashed = balOut.crashed;
  crashMs = balOut.crashMs;
  recoveryMs = balOut.recoveryMs;
  crashReason = balOut.crashReason;
  crashCount = balOut.crashCount;
  wobble = balOut.wobble;

  // Knockback slide decay -------------------------------------------------
  if (knockMs > 0) {
    x += knockVx * step;
    z += knockVz * step;
    const decay = Math.exp(-cCfg.knockDecay * step);
    knockVx *= decay;
    knockVz *= decay;
    knockMs = Math.max(0, knockMs - step * 1000);
    if (knockMs === 0) {
      knockVx = 0;
      knockVz = 0;
    }
  }

  // Build updated state snapshot for collision solvers --------------------
  const speed = vx * Math.cos(heading) + vz * Math.sin(heading);
  const next = {
    x,
    z,
    y,
    vx,
    vz,
    vy,
    heading,
    yawRate,
    speed,
    boostMs,
    boostCooldownMs,
    offTrack: airborne ? false : offTrackAtStart,
    airborne,
    surface: surface.id,
    stamina,
    jumpCooldownMs,
    coyoteMs,
    jumpBufferMs,
    driftMs,
    driftChargeMs,
    jumpHeld: input.jump,
    slip,
    slipAngle,
    lean,
    compression,
    rampCooldownMs,
    knockVx,
    knockVz,
    knockMs,
    drafting,
    draftStrength,
    collisions: Math.max(0, safeNumber(state.collisions, 0)),
    routeRecovered: false,
    routeRecoveryCount: Math.max(0, Math.trunc(safeNumber(state.routeRecoveryCount, 0))),
    balance,
    crashed,
    crashMs,
    recoveryMs,
    crashReason,
    crashCount,
    wobble,
    groundY: ground.groundY,
    groundNormalX: ground.normal.x,
    groundNormalY: ground.normal.y,
    groundNormalZ: ground.normal.z,
    slopeAngle: slope.slopeAngle,
    slopeGrade: slope.grade,
    simTime,
    lastLandingImpact,
    lastLandingQuality,
  };

  // Arena snowbanks & obstacle collisions ---------------------------------
  resolveArenaBounds(next, geometry, config);
  const obsEvents = resolveObstacleCollisions(next, geometry, equipment, config);
  if (eventsOut && obsEvents.length > 0) {
    eventsOut.push(...obsEvents);
  }

  // Automatic trail recovery: anyone who strays past the route shoulder is
  // returned to the nearest point of the route at their current progress.
  const routeRecovered = applyRouteRecovery(next, geometry, config, eventsOut);

  // Glowing boost pads (grounded only) ------------------------------------
  if (!routeRecovered && !next.airborne && !next.crashed && next.boostCooldownMs <= 0) {
    for (const pad of geometry.boostPads || []) {
      const dx = next.x - pad.x;
      const dz = next.z - pad.z;
      const reach = pad.radius + cCfg.playerRadius * 0.4;
      if (dx * dx + dz * dz < reach * reach) {
        next.boostMs = mCfg.boostDurationMs;
        next.boostCooldownMs = mCfg.boostCooldownMs;
        const boostCap = mCfg.baseMaxSpeed * equipment.speed * mCfg.boostSpeedFactor * 1.04;
        const curForward = next.vx * Math.cos(next.heading) + next.vz * Math.sin(next.heading);
        const curLat = -next.vx * Math.sin(next.heading) + next.vz * Math.cos(next.heading);
        const nextForward = Math.min(boostCap, Math.max(0, curForward) + mCfg.boostPush);
        const boostedVel = composeVelocity(nextForward, curLat * 0.85, next.heading);
        next.vx = boostedVel.vx;
        next.vz = boostedVel.vz;
        next.speed = nextForward;
        if (eventsOut) {
          eventsOut.push({ type: "boost", padId: pad.id, x: pad.x, y: pad.y || 0, z: pad.z });
        }
        break;
      }
    }
  }

  return next;
}

/**
 * Advances one racer by `dt` seconds using adaptive fixed substepping for
 * anti-tunneling collision stability and frame-rate-independent behavior.
 *
 * Pure function: runs identically on the server and browser.
 * `equipment` may be a skater itself or `{ skater, sled }`.
 */
export function stepRacer(state, rawInput, equipment, geometry, dt, options = {}) {
  const config = options.config || DEFAULT_PHYSICS_CONFIG;
  const maxDt = config.timestep.maxFrameDt;
  const clampedDt = clamp(Number(dt) || 0, 0, maxDt);
  if (clampedDt <= 0) return state;

  const input = normalizeInput(rawInput);
  const resolved = resolveEquipment(equipment);
  const eventsOut = Array.isArray(options.events) ? options.events : null;

  // Determine substep count for both fixed timestep stability and anti-tunneling CCD.
  const planarSpeed = Math.hypot(
    Number.isFinite(Number(state.vx)) ? Number(state.vx) : Math.cos(state.heading || 0) * (state.speed || 0),
    Number.isFinite(Number(state.vz)) ? Number(state.vz) : Math.sin(state.heading || 0) * (state.speed || 0),
  );
  const maxTravel = config.collision.playerRadius * config.collision.maxSubstepTravelRatio;
  const ccdSteps = maxTravel > 0 ? Math.ceil((planarSpeed * clampedDt) / maxTravel) : 1;
  const timeSteps = Math.ceil(clampedDt / config.timestep.fixedDt);
  const substeps = clamp(Math.max(1, timeSteps, ccdSteps), 1, config.timestep.maxSubsteps);
  const subDt = clampedDt / substeps;

  let current = state;
  let recoveredThisTick = false;
  for (let i = 0; i < substeps; i += 1) {
    current = singleSubstep(current, input, resolved, geometry, subDt, config, eventsOut);
    if (current.routeRecovered) recoveredThisTick = true;
  }
  // Keep the flag for the whole tick even if a later substep moved normally.
  current.routeRecovered = recoveredThisTick;

  // Refresh ground & surface telemetry at final position.
  const finalGround = castGroundRay(geometry, current.x, current.z, current.y, current.heading, config);
  current.offTrack = current.airborne ? false : finalGround.offTrack;
  current.surface = current.airborne ? current.surface : finalGround.surface;
  current.groundY = finalGround.groundY;
  current.groundNormalX = finalGround.normal.x;
  current.groundNormalY = finalGround.normal.y;
  current.groundNormalZ = finalGround.normal.z;
  current.slopeAngle = finalGround.slope.slopeAngle;
  current.slopeGrade = finalGround.slope.grade;

  // Ensure speed reflects final heading-aligned velocity consistently.
  current.speed = current.vx * Math.cos(current.heading) + current.vz * Math.sin(current.heading);
  return current;
}

/**
 * External fixed-timestep accumulator helper for render/game loops.
 * Ensures physics runs in exact `fixedDt` increments independent of frame rate.
 */
export function stepRacerFixed(state, rawInput, equipment, geometry, accumulator, elapsedDt, options = {}) {
  const config = options.config || DEFAULT_PHYSICS_CONFIG;
  const fixedDt = options.fixedDt ?? config.timestep.fixedDt;
  const maxSteps = options.maxSteps ?? config.timestep.maxCatchupTicks;

  let acc = Math.max(0, accumulator) + clamp(Number(elapsedDt) || 0, 0, fixedDt * maxSteps);
  let next = state;
  let steps = 0;
  while (acc >= fixedDt - 1e-9 && steps < maxSteps) {
    next = stepRacer(next, rawInput, equipment, geometry, fixedDt, options);
    acc = Math.max(0, acc - fixedDt);
    steps += 1;
  }
  return { state: next, accumulator: acc, steps, alpha: clamp(acc / fixedDt, 0, 1) };
}

export const DEFAULT_TICK_DT = RACE_CONFIG.TICK_DT;
