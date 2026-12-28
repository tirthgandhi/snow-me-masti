// Real 2D velocity decomposition, lateral sliding, and drift controller.
// Momentum carries the sled along its existing (vx, vz) vector while turning;
// surface-dependent lateral friction damps sideways velocity into carving slides.

import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp, headingForward, headingRight, lerp } from "./types.js";

/** Decomposes world-space planar velocity into heading-aligned forward & lateral speeds. */
export function decomposeVelocity(vx, vz, heading) {
  const f = headingForward(heading);
  const r = headingRight(heading);
  return {
    vForward: vx * f.x + vz * f.z,
    vLateral: vx * r.x + vz * r.z,
    forward: f,
    right: r,
  };
}

/** Recombines forward & lateral components back into world-space (vx, vz). */
export function composeVelocity(vForward, vLateral, heading) {
  const f = headingForward(heading);
  const r = headingRight(heading);
  return {
    vx: f.x * vForward + r.x * vLateral,
    vz: f.z * vForward + r.z * vLateral,
  };
}

/**
 * Applies surface-dependent lateral friction damping and drift tracking.
 * - On glassy ice, lateral friction is weak so sharp turns produce long sideways slides.
 * - On packed snow, lateral friction quickly aligns velocity with the board edge.
 * - Holding drift loosens the tail for sharper carves and charges a small exit boost.
 */
export function stepDriftAndLateralFriction({
  vForward,
  vLateral,
  steer = 0,
  braking = false,
  driftRequested = false,
  driftMs = 0,
  driftChargeMs = 0,
  slip = 0,
  surface,
  equipment,
  normalForceFactor = 1,
  offTrack = false,
  crashed = false,
  dt,
  config = DEFAULT_PHYSICS_CONFIG,
}) {
  const dCfg = config.drift;
  const speedAbs = Math.abs(vForward);
  const driftActive = !crashed && driftRequested && speedAbs > dCfg.minSpeed;

  // Lateral grip combines surface lateralGrip, kinetic friction feel, sled edge grip, and slope normal force.
  const edgeGrip = (surface?.lateralGrip ?? 1) * (equipment?.grip ?? 1);
  let lateralDamp = dCfg.lateralDampingBase
    * edgeGrip
    * normalForceFactor;

  if (surface?.id === "ice") {
    lateralDamp *= dCfg.iceLateralScale;
  }
  if (driftActive) {
    const driftScale = surface?.id === "ice"
      ? Math.max(0.58, dCfg.driftLateralScale)
      : dCfg.driftLateralScale;
    lateralDamp *= driftScale / Math.max(0.85, Math.min(1.25, equipment?.driftFactor ?? 1));
  }
  if (braking && !offTrack) {
    lateralDamp *= dCfg.brakeLockScale;
  }
  if (crashed) {
    lateralDamp *= 0.52;
  }

  const prevLateral = vLateral;
  const decay = Math.exp(-Math.max(1.1, lateralDamp) * dt);
  let nextLateral = vLateral * decay;
  let nextForward = vForward;

  // Scrubbing a big sideways slide turns part of the lost lateral momentum into snow drag.
  const scrubbed = Math.abs(prevLateral - nextLateral);
  if (scrubbed > 0.01 && driftActive) {
    nextForward -= Math.sign(nextForward) * scrubbed * dCfg.driftDragExtra;
  }

  // Drift timers and subtle exit boost when releasing a sustained clean drift.
  let nextDriftMs = driftMs;
  let nextDriftChargeMs = driftChargeMs;
  let driftExitBoost = 0;

  if (driftActive && speedAbs > dCfg.activeStatsSpeed) {
    nextDriftMs = driftMs + dt * 1000;
    if (Math.abs(steer) > 0.1 || Math.abs(nextLateral) > 22) {
      nextDriftChargeMs = Math.min(dCfg.driftBoostThresholdMs * 1.5, driftChargeMs + dt * 1000);
    }
  } else {
    if (!driftRequested && driftChargeMs >= dCfg.driftBoostThresholdMs && nextForward > 100 && !crashed) {
      driftExitBoost = dCfg.driftExitPush * Math.min(1.3, driftChargeMs / dCfg.driftBoostThresholdMs);
      nextForward += driftExitBoost;
    }
    nextDriftMs = 0;
    nextDriftChargeMs = Math.max(0, driftChargeMs - dt * 1600);
  }

  // Real physical slip angle (radians) from velocity vector vs heading.
  const rawSlipAngle = Math.atan2(nextLateral, Math.max(20, Math.abs(nextForward)));
  // Visual slip preserves the repository's sign convention (+ when turning right).
  const physSlip = clamp(-rawSlipAngle, -dCfg.slipMax, dCfg.slipMax);
  const speedRatio = Math.min(1, speedAbs / 95);
  const targetVisualSlip = driftActive
    ? clamp(
      physSlip * 0.72 + steer * dCfg.slipMax * (1.18 - (surface?.grip ?? 1) * 0.4) * speedRatio * 0.5,
      -dCfg.slipMax,
      dCfg.slipMax,
    )
    : clamp(physSlip * 0.8 + steer * 0.08 * speedRatio, -dCfg.slipMax, dCfg.slipMax);

  const nextSlip = lerp(slip, targetVisualSlip, Math.min(1, dCfg.slipResponse * dt));

  return {
    vForward: nextForward,
    vLateral: nextLateral,
    driftActive,
    driftMs: nextDriftMs,
    driftChargeMs: nextDriftChargeMs,
    driftExitBoost,
    slipAngle: rawSlipAngle,
    slip: nextSlip,
  };
}
