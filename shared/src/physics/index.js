// Public barrel export for the modular Snow Me Masti physics system.
// Keeps full backward compatibility with `@snow-me-masti/shared`.

export {
  PHYSICS,
  DEFAULT_PHYSICS_CONFIG,
  MOVEMENT_CONFIG,
  SURFACE_FRICTION,
  STEERING_CONFIG,
  DRIFT_CONFIG,
  JUMP_CONFIG,
  LANDING_CONFIG,
  GROUND_CONFIG,
  WIND_CONFIG,
  SLIPSTREAM_CONFIG,
  BALANCE_CONFIG,
  COLLISION_CONFIG,
  TIMESTEP_CONFIG,
  ANTI_CHEAT_CONFIG,
  createPhysicsConfig,
} from "./config.js";

export {
  EMPTY_INPUT,
  clamp,
  lerp,
  safeNumber,
  normalize2,
  normalize3,
  headingForward,
  headingRight,
  normalizeInput,
  SHARED_EQUIPMENT_PROFILE,
  resolveEquipment,
  getSurfacePhysics,
  getPlanarVelocity,
  createRacerPhysicsState,
} from "./types.js";

export { sampleRampAt, detectSlope } from "./slope.js";
export { castGroundRay } from "./ground.js";
export { sampleDynamicWind, computeWindAndAero, applySlipstream } from "./wind.js";
export { stepSteering } from "./steering.js";
export { decomposeVelocity, composeVelocity, stepDriftAndLateralFriction } from "./drift.js";
export { evaluateLaunch, computeLandingImpact } from "./jump.js";
export { applyBalanceImpact, stepBalance } from "./balance.js";
export { resolveObstacleCollisions, resolveArenaBounds, resolveRacerCollisions } from "./collision.js";
export { applyRouteRecovery, routeRecoveryDistance } from "./recovery.js";
export { stepRacer, stepRacerFixed } from "./step.js";
