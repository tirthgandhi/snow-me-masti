// Jump, ramp launch, crest launch, airborne ballistics, and landing impact module.
// Includes coyote time, jump buffering, and surface-aware impact calculations.

import { RACE_CONFIG } from "../constants/index.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp } from "./types.js";

/**
 * Checks whether the grounded racer should launch off a ramp, a steep crest,
 * or from a buffered/fresh jump press (respecting coyote time & stamina).
 */
export function evaluateLaunch({
  state,
  input,
  jumpHeld,
  ground,
  equipment,
  forwardSpeed,
  crashed = false,
  dt,
  config = DEFAULT_PHYSICS_CONFIG,
}) {
  const jCfg = config.jump;
  let coyoteMs = Math.max(0, state.coyoteMs - dt * 1000);
  let jumpBufferMs = Math.max(0, state.jumpBufferMs - dt * 1000);
  let stamina = state.stamina;
  let jumpCooldownMs = state.jumpCooldownMs;
  let rampCooldownMs = state.rampCooldownMs;
  let vy = state.vy;
  let y = state.y;
  let launched = false;
  let launchReason = null;
  let speedScale = 1;

  const freshPress = input.jump && !jumpHeld;
  if (freshPress) jumpBufferMs = jCfg.jumpBufferMs;

  if (!state.airborne && !crashed) {
    coyoteMs = jCfg.coyoteTimeMs;

    // 1. Ramp launch: check footprint & ramp power.
    const speedAbs = Math.abs(forwardSpeed);
    const hitRamp = rampCooldownMs <= 0 && speedAbs > jCfg.rampMinSpeed
      ? (ground.slope?.ramp?.ramp || (ground.nearest ? (ground.ramps || []).find((entry) => {
        const dx = state.x - entry.x;
        const dz = state.z - entry.z;
        const reach = entry.radius + RACE_CONFIG.PLAYER_RADIUS * 0.25;
        return dx * dx + dz * dz < reach * reach;
      }) : null))
      : null;

    if (hitRamp) {
      const power = hitRamp.power || 1;
      vy = (jCfg.rampBaseVy + Math.min(speedAbs, 430) * jCfg.rampSpeedVy) * power;
      y = Math.max(y, ground.rampHeight || 0.05, 0.05);
      launched = true;
      launchReason = "ramp";
      rampCooldownMs = jCfg.rampCooldownMs;
      jumpBufferMs = 0;
      coyoteMs = 0;
    } else if (
      // 2. High-speed crest launch when terrain drops sharply underneath.
      rampCooldownMs <= 0
      && speedAbs > jCfg.crestLaunchSpeed
      && (ground.slope?.slopeDropRate ?? 0) > jCfg.crestLaunchSlopeDrop
    ) {
      vy = Math.min(185, speedAbs * (ground.slope.slopeDropRate - jCfg.crestLaunchSlopeDrop) * 2.8);
      if (vy > 45) {
        y = Math.max(y, 0.05);
        launched = true;
        launchReason = "crest";
        rampCooldownMs = jCfg.rampCooldownMs;
        coyoteMs = 0;
      }
    }
  }

  // 3. Manual jump (works with jump buffer and coyote time).
  const canJump = !launched
    && !crashed
    && (coyoteMs > 0 || !state.airborne)
    && jumpBufferMs > 0
    && jumpCooldownMs <= 0
    && stamina >= jCfg.jumpMinStamina;

  if (canJump) {
    vy = jCfg.jumpVelocity
      * (equipment?.jumpPower ?? 1)
      * (0.94 + 0.06 * (equipment?.stability ?? 1));
    y = Math.max(y, 0.05);
    stamina = Math.max(0, stamina - jCfg.jumpCost);
    jumpCooldownMs = jCfg.jumpCooldownMs;
    jumpBufferMs = 0;
    coyoteMs = 0;
    launched = true;
    launchReason = "jump";
    speedScale = 0.975;
  }

  return {
    launched,
    launchReason,
    y,
    vy,
    stamina,
    jumpCooldownMs,
    rampCooldownMs,
    coyoteMs,
    jumpBufferMs,
    speedScale,
  };
}

/**
 * Computes landing impact along the landing surface normal when touching down.
 * Accounts for downward velocity, sideways landing alignment, snow absorption,
 * and sled stability/crash resistance.
 */
export function computeLandingImpact({
  vx,
  vy,
  vz,
  heading,
  normal,
  surface,
  equipment,
  config = DEFAULT_PHYSICS_CONFIG,
}) {
  const lCfg = config.landing;
  const nx = normal?.x ?? 0;
  const ny = normal?.y ?? 1;
  const nz = normal?.z ?? 0;

  // Normal impact velocity (positive when slamming into the slope).
  const impactSpeed = Math.max(0, -(vx * nx + vy * ny + vz * nz));

  // Alignment between sled nose and horizontal flight vector (1 = straight, 0 = sideways).
  const horizSpeed = Math.hypot(vx, vz);
  const alignment = horizSpeed > 40
    ? Math.abs((vx * Math.cos(heading) + vz * Math.sin(heading)) / horizSpeed)
    : 1;
  const sidewaysFactor = 1 - alignment; // 0 = clean straight landing, 1 = broadside slam

  const absorption = clamp(surface?.landingAbsorption ?? 0.5, 0.05, 0.95);
  const stability = Math.max(0.75, equipment?.stability ?? 1);
  const crashResistance = Math.max(0.75, equipment?.crashResistance ?? stability);

  // Effective hardness factor: glassy ice punishes impacts much more than powder.
  const hardness = 1.28 - absorption * 0.52;
  const rawLoss = clamp(
    lCfg.baseSpeedLoss
      + impactSpeed / lCfg.impactSpeedDivisor
      + sidewaysFactor * lCfg.sidewaysPenalty,
    0.04,
    lCfg.maxSpeedLoss,
  );
  const speedLoss = clamp((rawLoss * hardness) / stability, 0.02, lCfg.maxSpeedLoss);

  // Balance damage scales with impact speed, sideways misalignment, and hard surfaces.
  const effectiveImpact = impactSpeed * hardness * (1 + sidewaysFactor * 0.85);
  const balanceDamage = effectiveImpact > lCfg.roughImpactSpeed * 0.72
    ? ((effectiveImpact - lCfg.roughImpactSpeed * 0.72) * lCfg.balanceDamageScale) / crashResistance
    : 0;

  const triggerCrash = effectiveImpact > lCfg.crashImpactSpeed * crashResistance;
  const quality = triggerCrash
    ? "crash"
    : effectiveImpact > lCfg.roughImpactSpeed
      ? "rough"
      : "clean";

  const compression = clamp(impactSpeed * lCfg.compressionGain, 0.12, 1);

  return {
    impactSpeed,
    effectiveImpact,
    alignment,
    speedLoss,
    balanceDamage,
    triggerCrash,
    quality,
    compression,
  };
}
