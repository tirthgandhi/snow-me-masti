// Shared math helpers, input normalization, equipment resolution, and initial physics state.

import { BALANCE_CONFIG, DEFAULT_PHYSICS_CONFIG, JUMP_CONFIG } from "./config.js";

export const EMPTY_INPUT = Object.freeze({
  throttle: 0,
  steer: 0,
  drift: false,
  jump: false,
});

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function safeNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function normalize2(x, z) {
  const mag = Math.hypot(x, z);
  if (mag <= 1e-8) return { x: 1, z: 0, mag: 0 };
  return { x: x / mag, z: z / mag, mag };
}

export function normalize3(x, y, z) {
  const mag = Math.hypot(x, y, z);
  if (mag <= 1e-8) return { x: 0, y: 1, z: 0, mag: 0 };
  return { x: x / mag, y: y / mag, z: z / mag, mag };
}

export function headingForward(heading) {
  return { x: Math.cos(heading), z: Math.sin(heading) };
}

export function headingRight(heading) {
  // Right-hand perpendicular vector on the XZ plane: rotates +X toward +Z.
  return { x: -Math.sin(heading), z: Math.cos(heading) };
}

export function normalizeInput(input) {
  const raw = input || {};
  return {
    throttle: clamp(safeNumber(raw.throttle, 0), -1, 1),
    steer: clamp(safeNumber(raw.steer, 0), -1, 1),
    drift: Boolean(raw.drift),
    jump: Boolean(raw.jump),
  };
}

// Cosmetic-only selection: every skater and sled shares this exact handling
// profile. Stats on catalog entries are decorative and never affect physics.
export const SHARED_EQUIPMENT_PROFILE = Object.freeze({
  speed: 1,
  accel: 1,
  grip: 1,
  stability: 1,
  mass: 1,
  aero: 1,
  turnResponse: 1,
  driftFactor: 1,
  jumpPower: 1,
  brakePower: 1,
  airControl: 1,
  crashResistance: 1,
});

/**
 * Resolves the physical handling profile for a skater/sled selection.
 * Handling is intentionally identical for all combinations so cosmetics can
 * never change speed, acceleration, grip, turning, braking or jumping.
 */
export function resolveEquipment(equipment) {
  const skater = equipment?.skater || equipment || {};
  const sledObj = equipment?.sled || null;
  return {
    ...SHARED_EQUIPMENT_PROFILE,
    // Runner offset only moves the visual board attachment, not physics.
    runnerOffset: clamp(safeNumber(sledObj?.runnerOffset, 5.6), 3.5, 9.5),
    skater: equipment?.skater || null,
    sled: sledObj,
  };
}

/** Resolves surface friction parameters from a config and surface id. */
export function getSurfacePhysics(surfaceId, config = DEFAULT_PHYSICS_CONFIG) {
  const table = config?.surfaces || DEFAULT_PHYSICS_CONFIG.surfaces;
  return table[surfaceId] || table.packed;
}

/** Extracts a consistent planar velocity vector from a legacy or full state object. */
export function getPlanarVelocity(state) {
  const heading = safeNumber(state.heading, 0);
  const speed = safeNumber(state.speed, 0);
  if (Number.isFinite(Number(state.vx)) && Number.isFinite(Number(state.vz))) {
    return { vx: Number(state.vx), vz: Number(state.vz) };
  }
  return {
    vx: Math.cos(heading) * speed,
    vz: Math.sin(heading) * speed,
  };
}

export function createRacerPhysicsState(spawn = {}) {
  const heading = safeNumber(spawn.heading, 0);
  return {
    x: safeNumber(spawn.x, 0),
    z: safeNumber(spawn.z, 0),
    y: Math.max(0, safeNumber(spawn.y, 0)),
    vx: 0,
    vz: 0,
    vy: 0,
    heading,
    yawRate: 0,
    speed: 0,
    boostMs: 0,
    boostCooldownMs: 0,
    offTrack: false,
    airborne: false,
    surface: "packed",
    stamina: JUMP_CONFIG.maxStamina,
    jumpCooldownMs: 0,
    coyoteMs: JUMP_CONFIG.coyoteTimeMs,
    jumpBufferMs: 0,
    driftMs: 0,
    driftChargeMs: 0,
    jumpHeld: false,
    slip: 0,
    slipAngle: 0,
    lean: 0,
    compression: 0,
    rampCooldownMs: 0,
    knockVx: 0,
    knockVz: 0,
    knockMs: 0,
    drafting: false,
    draftStrength: 0,
    collisions: 0,

    // Balance & crash recovery
    balance: BALANCE_CONFIG.maxBalance,
    crashed: false,
    crashMs: 0,
    recoveryMs: 0,
    crashReason: null,
    crashCount: 0,
    wobble: 0,

    // Ground & slope telemetry
    groundY: 0,
    groundNormalX: 0,
    groundNormalY: 1,
    groundNormalZ: 0,
    slopeAngle: 0,
    slopeGrade: 0,
    simTime: 0,
    lastLandingImpact: 0,
    lastLandingQuality: null,
  };
}
