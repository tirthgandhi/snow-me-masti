// Server-side anti-speed-hack and input/state anomaly validation.
// Runs on every authoritative tick without rejecting legitimate physics spikes
// (boost pads, steep downhill ice, knockback impulses, or tab reconnect resets).

import { ANTI_CHEAT_CONFIG, DEFAULT_PHYSICS_CONFIG, PHYSICS, clamp } from "@snow-me-masti/shared";

export function createAntiCheatState() {
  return {
    acceptedInputs: 0,
    rejectedInputs: 0,
    violations: 0,
    recentViolations: [],
    lastSeq: -1,
    rateWindowStart: 0,
    rateWindowCount: 0,
    lastAuditOk: true,
  };
}

function recordViolation(ac, reason, detail, now, config = ANTI_CHEAT_CONFIG) {
  ac.violations += 1;
  ac.lastAuditOk = false;
  ac.recentViolations.push({ reason, detail, at: now });
  if (ac.recentViolations.length > config.maxViolationsStored) {
    ac.recentViolations.shift();
  }
}

/**
 * Validates an incoming high-frequency input packet before applying it.
 * Accepts sequence restarts (e.g., reconnect from a fresh tab) while rejecting
 * NaN/out-of-range axes, duplicate replays within the same window, and floods.
 */
export function validateInputPacket(player, rawInput, now = Date.now(), config = DEFAULT_PHYSICS_CONFIG) {
  const acCfg = config.antiCheat || ANTI_CHEAT_CONFIG;
  if (!player.antiCheat) player.antiCheat = createAntiCheatState();
  const ac = player.antiCheat;

  // Rate limit window (1 s)
  if (!ac.rateWindowStart || now - ac.rateWindowStart >= 1000) {
    ac.rateWindowStart = now;
    ac.rateWindowCount = 0;
  }
  ac.rateWindowCount += 1;
  if (ac.rateWindowCount > acCfg.maxInputRatePerSec) {
    ac.rejectedInputs += 1;
    recordViolation(ac, "input-rate", { count: ac.rateWindowCount }, now, acCfg);
    return { ok: false, reason: "input-rate" };
  }

  const throttle = Number(rawInput?.throttle);
  const steer = Number(rawInput?.steer);
  const seq = Number(rawInput?.seq);
  if (!Number.isFinite(throttle) || !Number.isFinite(steer) || !Number.isFinite(seq)) {
    ac.rejectedInputs += 1;
    recordViolation(ac, "non-finite-input", {}, now, acCfg);
    return { ok: false, reason: "non-finite-input" };
  }

  const intSeq = Math.trunc(seq);
  if (intSeq < 0 || Math.abs(throttle) > 1.001 || Math.abs(steer) > 1.001) {
    ac.rejectedInputs += 1;
    recordViolation(ac, "out-of-range-input", { seq: intSeq, throttle, steer }, now, acCfg);
    return { ok: false, reason: "out-of-range-input" };
  }

  // Flag suspicious huge forward jumps or backwards replays (ignore seq=0/1 reconnect resets).
  if (ac.lastSeq > 20 && intSeq > 1) {
    if (intSeq < ac.lastSeq) {
      ac.rejectedInputs += 1;
      recordViolation(ac, "seq-replay", { seq: intSeq, lastSeq: ac.lastSeq }, now, acCfg);
      return { ok: false, reason: "seq-replay" };
    }
    if (intSeq - ac.lastSeq > acCfg.maxSeqJump) {
      recordViolation(ac, "seq-jump", { seq: intSeq, lastSeq: ac.lastSeq }, now, acCfg);
    }
  }

  ac.lastSeq = intSeq;
  ac.acceptedInputs += 1;
  return {
    ok: true,
    input: {
      seq: intSeq,
      throttle: clamp(throttle, -1, 1),
      steer: clamp(steer, -1, 1),
      drift: Boolean(rawInput?.drift),
      jump: Boolean(rawInput?.jump),
    },
  };
}

/**
 * Post-step authoritative envelope check guaranteeing no racer can exceed
 * physically plausible speed, displacement, or altitude (anti-speed-hack).
 * Clamps anomalies immediately and records violation telemetry.
 */
export function auditRacerPhysics(player, previous, dt, now = Date.now(), config = DEFAULT_PHYSICS_CONFIG, options = {}) {
  const acCfg = config.antiCheat || ANTI_CHEAT_CONFIG;
  if (!player.antiCheat) player.antiCheat = createAntiCheatState();
  const ac = player.antiCheat;
  ac.lastAuditOk = true;

  // 1. Finite guard
  const numericFields = ["x", "z", "y", "vx", "vz", "vy", "heading", "speed"];
  for (const field of numericFields) {
    if (!Number.isFinite(player[field])) {
      player[field] = Number.isFinite(previous?.[field]) ? previous[field] : 0;
      recordViolation(ac, "non-finite-state", { field }, now, acCfg);
    }
  }

  // 2. Speed envelope check (includes boost & knockback impulse margin)
  const hardCeiling = config.movement.hardMaxSpeed * acCfg.maxSpeedTolerance;
  const planarSpeed = Math.hypot(player.vx || 0, player.vz || 0);
  if (planarSpeed > hardCeiling) {
    const scale = PHYSICS.HARD_MAX_SPEED / planarSpeed;
    player.vx *= scale;
    player.vz *= scale;
    player.speed = player.vx * Math.cos(player.heading || 0) + player.vz * Math.sin(player.heading || 0);
    recordViolation(ac, "speed-cap", { planarSpeed: Math.round(planarSpeed), ceiling: Math.round(hardCeiling) }, now, acCfg);
  }

  // 3. Per-tick displacement guard (catches impossible teleports).
  // Legitimate route recovery intentionally teleports the racer back onto the
  // trail, so skip this check on the tick recovery fired.
  if (previous && dt > 0 && !options.skipDisplacementCheck) {
    const stepDist = Math.hypot(player.x - previous.x, player.z - previous.z);
    const maxStepDist = (hardCeiling + config.collision.knockPush) * dt * acCfg.maxDisplacementPerTickFactor;
    if (stepDist > maxStepDist) {
      const ratio = maxStepDist / stepDist;
      player.x = previous.x + (player.x - previous.x) * ratio;
      player.z = previous.z + (player.z - previous.z) * ratio;
      recordViolation(ac, "displacement-cap", { stepDist: Math.round(stepDist), maxStepDist: Math.round(maxStepDist) }, now, acCfg);
    }
  }

  // 4. Airborne altitude guard
  if (player.y > acCfg.maxAirborneHeight) {
    player.y = acCfg.maxAirborneHeight;
    if (player.vy > 0) player.vy = 0;
    recordViolation(ac, "altitude-cap", { y: Math.round(player.y) }, now, acCfg);
  }

  return ac.lastAuditOk;
}
