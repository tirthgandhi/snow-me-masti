// Central, configurable physics constants for Snow Me Masti.
// Shared identically by the authoritative Node.js server and browser client.
// Units are world-space snow units (~1 unit ≈ 0.1 m; SPEED_TO_KMH = 0.36).

import { RACE_CONFIG, SURFACES } from "../constants/index.js";

/**
 * Legacy-compatible flat physics table consumed across UI, tests, and modules.
 * All nested subsystem configs below stay synchronized with these values.
 */
export const PHYSICS = Object.freeze({
  // Movement & speed limits
  BASE_MAX_SPEED: 370,
  BASE_ACCEL: 320,
  BASE_BRAKE: 680,
  REVERSE_MAX_SPEED: 105,
  HARD_MAX_SPEED: 690,
  DRAG: 0.45,
  OFF_TRACK_SPEED_FACTOR: 0.52,
  OFF_TRACK_ACCEL_FACTOR: 0.5,
  OFF_TRACK_DRAG: 1.6,
  ROUTE_RECOVERY_MARGIN: 12,
  ROUTE_RECOVERY_SPEED_KEEP: 0.4,
  ROUTE_RECOVERY_MAX_SPEED: 180,
  ARENA_MARGIN: 150,

  // Steering & drift
  TURN_RATE: 2.6,
  DRIFT_SPEED_FACTOR: 0.9,
  DRIFT_TURN_FACTOR: 1.45,
  SLIP_MAX: 0.62,

  // Boost pads
  BOOST_SPEED_FACTOR: 1.32,
  BOOST_ACCEL_FACTOR: 1.7,
  BOOST_DURATION_MS: 1100,
  BOOST_COOLDOWN_MS: 2600,
  BOOST_PUSH: 135,

  // Gravity, slope, jump & air
  AERO_DRAG: 0.00018,
  GRAVITY: 620,
  SLOPE_FACTOR: 0.82,
  AIR_GRAVITY: 780,
  JUMP_VELOCITY: 238,
  JUMP_COST: 35,
  JUMP_MIN_STAMINA: 25,
  JUMP_COOLDOWN_MS: 480,
  MAX_STAMINA: 100,
  STAMINA_REGEN: 20,
  RAMP_MIN_SPEED: 95,
  RAMP_BASE_VY: 150,
  RAMP_SPEED_VY: 0.46,
  RAMP_COOLDOWN_MS: 280,
  AIR_STEER_FACTOR: 0.5,

  // Drafting (slipstream), wind & knockback
  DRAFT_ACCEL: 46,
  DRAFT_DRAG_FACTOR: 0.72,
  WIND_ACCEL: 24,
  KNOCK_DECAY: 5.5,
  KNOCK_DURATION_MS: 260,
  KNOCK_PUSH: 190,

  // Fixed-timestep & collision stability
  FIXED_DT: 1 / 60,
  MAX_FRAME_DT: 0.05,
  SUBSTEP_MAX_DT: 1 / 60,
  MAX_SUBSTEPS: 4,
  SOLVER_ITERATIONS: 3,

  // Balance & crash recovery
  MAX_BALANCE: 100,
  BALANCE_REGEN: 26,
  CRASH_DURATION_MS: 1250,
  RECOVERY_INVULN_MS: 1400,
});

export const MOVEMENT_CONFIG = Object.freeze({
  baseMaxSpeed: PHYSICS.BASE_MAX_SPEED,
  baseAccel: PHYSICS.BASE_ACCEL,
  baseBrake: PHYSICS.BASE_BRAKE,
  reverseMaxSpeed: PHYSICS.REVERSE_MAX_SPEED,
  hardMaxSpeed: PHYSICS.HARD_MAX_SPEED,
  rollingDrag: PHYSICS.DRAG,
  offTrackSpeedFactor: PHYSICS.OFF_TRACK_SPEED_FACTOR,
  offTrackAccelFactor: PHYSICS.OFF_TRACK_ACCEL_FACTOR,
  offTrackDrag: PHYSICS.OFF_TRACK_DRAG,
  routeRecoveryMargin: PHYSICS.ROUTE_RECOVERY_MARGIN,
  routeRecoverySpeedKeep: PHYSICS.ROUTE_RECOVERY_SPEED_KEEP,
  routeRecoveryMaxSpeed: PHYSICS.ROUTE_RECOVERY_MAX_SPEED,
  overSpeedDamping: 3.4,
  stopSpeedEpsilon: 1.5,
  arenaMargin: PHYSICS.ARENA_MARGIN,
  arenaRestitution: 0.35,
  arenaTangentialKeep: 0.86,
  boostSpeedFactor: PHYSICS.BOOST_SPEED_FACTOR,
  boostAccelFactor: PHYSICS.BOOST_ACCEL_FACTOR,
  boostDurationMs: PHYSICS.BOOST_DURATION_MS,
  boostCooldownMs: PHYSICS.BOOST_COOLDOWN_MS,
  boostPush: PHYSICS.BOOST_PUSH,
});

export const SURFACE_FRICTION = Object.freeze(
  Object.fromEntries(
    Object.entries(SURFACES).map(([id, def]) => [
      id,
      Object.freeze({
        id,
        muStatic: def.muStatic ?? 0.34,
        muKinetic: def.muKinetic ?? 0.24,
        muRolling: def.muRolling ?? 0.045,
        lateralGrip: def.lateralGrip ?? def.grip ?? 1,
        brakeGrip: def.brakeGrip ?? def.brake ?? 1,
        landingAbsorption: def.landingAbsorption ?? 0.5,
        roughness: def.roughness ?? 0.12,
        grip: def.grip ?? 1,
        drag: def.drag ?? 1,
        accel: def.accel ?? 1,
        maxSpeed: def.maxSpeed ?? 1,
        brake: def.brake ?? 1,
        spray: def.spray ?? 0.5,
      }),
    ]),
  ),
);

export const STEERING_CONFIG = Object.freeze({
  baseTurnRate: PHYSICS.TURN_RATE,
  minSpeedForFullTurn: 95,
  highSpeedTurnStart: 250,
  highSpeedUndersteer: 0.26, // reduces max turn rate slightly at very high speed
  yawAccelRate: 16,
  yawDamping: 12,
  counterSteerBoost: 1.25,
  offTrackTurnFactor: 0.84,
  leanGain: 0.42,
  leanMax: 0.56,
  leanResponse: 9,
});

export const DRIFT_CONFIG = Object.freeze({
  minSpeed: 25,
  activeStatsSpeed: 100,
  speedFactor: PHYSICS.DRIFT_SPEED_FACTOR,
  turnFactor: PHYSICS.DRIFT_TURN_FACTOR,
  lateralDampingBase: 7.6, // s^-1 lateral friction decay on packed snow
  driftLateralScale: 0.44, // lower lateral damping while actively drifting
  iceLateralScale: 1.0, // SURFACES.ice.lateralGrip already captures ice slipperiness
  brakeLockScale: 0.72, // hard braking slightly frees the tail on slick snow
  driftBoostThresholdMs: 1300, // sustained clean drift grants a micro exit boost
  driftExitPush: 42,
  slipMax: PHYSICS.SLIP_MAX,
  slipResponse: 7.5,
  driftDragExtra: 0.12,
});

export const JUMP_CONFIG = Object.freeze({
  gravity: PHYSICS.GRAVITY,
  airGravity: PHYSICS.AIR_GRAVITY,
  slopeFactor: PHYSICS.SLOPE_FACTOR,
  jumpVelocity: PHYSICS.JUMP_VELOCITY,
  jumpCost: PHYSICS.JUMP_COST,
  jumpMinStamina: PHYSICS.JUMP_MIN_STAMINA,
  jumpCooldownMs: PHYSICS.JUMP_COOLDOWN_MS,
  maxStamina: PHYSICS.MAX_STAMINA,
  staminaRegen: PHYSICS.STAMINA_REGEN,
  airStaminaRegenFactor: 0.3,
  coyoteTimeMs: 120,
  jumpBufferMs: 120,
  rampMinSpeed: PHYSICS.RAMP_MIN_SPEED,
  rampBaseVy: PHYSICS.RAMP_BASE_VY,
  rampSpeedVy: PHYSICS.RAMP_SPEED_VY,
  rampCooldownMs: PHYSICS.RAMP_COOLDOWN_MS,
  rampHeight: 16,
  rampLength: 82,
  rampWidth: 52,
  crestLaunchSpeed: 260,
  crestLaunchSlopeDrop: 0.19,
  airSteerFactor: PHYSICS.AIR_STEER_FACTOR,
  airPitchRate: 2.2,
});

export const LANDING_CONFIG = Object.freeze({
  baseSpeedLoss: 0.04,
  impactSpeedDivisor: 5200,
  maxSpeedLoss: 0.24,
  sidewaysPenalty: 0.14,
  roughImpactSpeed: 260,
  crashImpactSpeed: 540,
  balanceDamageScale: 0.085,
  compressionGain: 0.0022,
  compressionRecovery: 8.5,
});

export const GROUND_CONFIG = Object.freeze({
  rayOriginOffset: 48,
  rayMaxDistance: 260,
  groundedSnapEpsilon: 0.5,
  corridorMargin: 28,
  bankHeightFactor: 0.02,
});

export const WIND_CONFIG = Object.freeze({
  aeroDrag: PHYSICS.AERO_DRAG,
  airAeroFactor: 0.65,
  driftAeroFactor: 1.18,
  windAccel: PHYSICS.WIND_ACCEL,
  crosswindFactor: 0.45,
  gustAmplitude: 0.45,
  gustFreqA: 0.62,
  gustFreqB: 1.73,
  airDensityFactor: 1.0,
});

export const SLIPSTREAM_CONFIG = Object.freeze({
  minBehind: 26,
  maxBehind: 140,
  maxLateral: 36,
  minFacingDot: 0.55,
  minSpeed: 140,
  draftAccel: PHYSICS.DRAFT_ACCEL,
  draftDragFactor: PHYSICS.DRAFT_DRAG_FACTOR,
});

export const BALANCE_CONFIG = Object.freeze({
  maxBalance: PHYSICS.MAX_BALANCE,
  regenRate: PHYSICS.BALANCE_REGEN,
  airRegenFactor: 0.25,
  slipDrainThreshold: 0.52,
  slipDrainRate: 14,
  roughDrainRate: 5.5,
  crashDurationMs: PHYSICS.CRASH_DURATION_MS,
  recoveryInvulnMs: PHYSICS.RECOVERY_INVULN_MS,
  crashSpeedBleed: 2.6,
  crashControlScale: 0.12,
  crashBalanceReset: 68,
  wobbleDamping: 6.5,
});

export const COLLISION_CONFIG = Object.freeze({
  playerRadius: RACE_CONFIG.PLAYER_RADIUS,
  racerHeight: 52,
  defaultObstacleHeight: 68,
  obstacleRestitution: 0.34,
  obstacleFriction: 0.32,
  racerRestitution: 0.42,
  racerFriction: 0.22,
  knockPush: PHYSICS.KNOCK_PUSH,
  knockDecay: PHYSICS.KNOCK_DECAY,
  knockDurationMs: PHYSICS.KNOCK_DURATION_MS,
  minCrashImpactSpeed: 310,
  racerBalanceDamage: 0.08,
  obstacleBalanceDamage: 0.14,
  yawImpulseScale: 0.0042,
  solverIterations: PHYSICS.SOLVER_ITERATIONS,
  maxSubstepTravelRatio: 0.45, // triggers extra CCD substeps when speed*dt exceeds 0.45*radius
});

export const TIMESTEP_CONFIG = Object.freeze({
  networkTickRate: RACE_CONFIG.TICK_RATE,
  networkTickDt: RACE_CONFIG.TICK_DT,
  fixedDt: PHYSICS.FIXED_DT,
  maxFrameDt: PHYSICS.MAX_FRAME_DT,
  maxSubsteps: PHYSICS.MAX_SUBSTEPS,
  maxCatchupTicks: 6,
});

export const ANTI_CHEAT_CONFIG = Object.freeze({
  maxInputRatePerSec: RACE_CONFIG.INPUT_RATE_LIMIT,
  maxSpeedTolerance: 1.15, // allowed ratio above theoretical max boosted downhill speed
  maxDisplacementPerTickFactor: 1.35,
  maxAirborneHeight: 340,
  maxViolationsBeforeLog: 3,
  maxViolationsStored: 25,
  maxSeqJump: 1000,
});

export const DEFAULT_PHYSICS_CONFIG = Object.freeze({
  movement: MOVEMENT_CONFIG,
  surfaces: SURFACE_FRICTION,
  steering: STEERING_CONFIG,
  drift: DRIFT_CONFIG,
  jump: JUMP_CONFIG,
  landing: LANDING_CONFIG,
  ground: GROUND_CONFIG,
  wind: WIND_CONFIG,
  slipstream: SLIPSTREAM_CONFIG,
  balance: BALANCE_CONFIG,
  collision: COLLISION_CONFIG,
  timestep: TIMESTEP_CONFIG,
  antiCheat: ANTI_CHEAT_CONFIG,
});

/** Creates a customized physics configuration without mutating defaults. */
export function createPhysicsConfig(overrides = {}) {
  const merged = {};
  for (const [key, section] of Object.entries(DEFAULT_PHYSICS_CONFIG)) {
    const patch = overrides[key];
    merged[key] = patch && typeof patch === "object"
      ? Object.freeze({ ...section, ...patch })
      : section;
  }
  return Object.freeze(merged);
}
