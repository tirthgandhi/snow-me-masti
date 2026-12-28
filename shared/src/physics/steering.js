// Speed-dependent steering, angular velocity damping, counter-steer response,
// and carving lean/bank controller.

import { wrapAngle } from "../maps/index.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp, lerp } from "./types.js";

/**
 * Computes the next heading, yawRate, and visual carving lean angle.
 * - Low speeds gently scale turn rate so stationary sleds don't spin in place.
 * - High speeds introduce slight understeer (wider carve radius) for stability.
 * - Turning opposite to current yawRate receives counter-steer assistance.
 */
export function stepSteering({
  heading,
  yawRate = 0,
  lean = 0,
  steer = 0,
  forwardSpeed = 0,
  surface,
  equipment,
  offTrack = false,
  driftActive = false,
  airborne = false,
  crashed = false,
  normalForceFactor = 1,
  dt,
  config = DEFAULT_PHYSICS_CONFIG,
}) {
  const sCfg = config.steering;
  const dCfg = config.drift;
  const jCfg = config.jump;
  const absSpeed = Math.abs(forwardSpeed);

  // Speed-dependent turn curve: rises linearly at low speed, tapers gently at high speed.
  const lowSpeedFactor = Math.min(1, absSpeed / sCfg.minSpeedForFullTurn);
  const highRatio = clamp(
    (absSpeed - sCfg.highSpeedTurnStart) / Math.max(1, config.movement.baseMaxSpeed - sCfg.highSpeedTurnStart),
    0,
    1.5,
  );
  const highSpeedFactor = Math.max(0.62, 1 - highRatio * sCfg.highSpeedUndersteer);
  const direction = forwardSpeed >= 0 ? 1 : -1;

  const gripFactor = (equipment?.grip ?? 1) * (surface?.grip ?? 1) * normalForceFactor;
  const crashFactor = crashed ? config.balance.crashControlScale : 1;

  let maxTurnRate;
  if (airborne) {
    maxTurnRate = sCfg.baseTurnRate
      * (equipment?.airControl ?? 1)
      * jCfg.airSteerFactor
      * Math.min(1, 0.45 + absSpeed / 260)
      * direction;
  } else {
    maxTurnRate = sCfg.baseTurnRate
      * gripFactor
      * (equipment?.turnResponse ?? 1)
      * lowSpeedFactor
      * highSpeedFactor
      * direction
      * (driftActive ? dCfg.turnFactor * Math.max(0.9, Math.min(1.25, equipment?.driftFactor ?? 1)) : 1)
      * (offTrack ? sCfg.offTrackTurnFactor : 1)
      * crashFactor;
  }

  let targetYawRate = steer * maxTurnRate;

  // Counter-steering responsiveness when snapping out of a slide/turn.
  const counterSteering = steer !== 0 && Math.sign(steer) !== Math.sign(yawRate) && Math.abs(yawRate) > 0.25;
  const response = airborne
    ? sCfg.yawAccelRate * 0.55
    : counterSteering
      ? sCfg.yawAccelRate * sCfg.counterSteerBoost
      : sCfg.yawAccelRate;

  const rate = steer !== 0 ? response : sCfg.yawDamping;
  const nextYawRate = yawRate + (targetYawRate - yawRate) * Math.min(1, rate * dt);
  const nextHeading = wrapAngle(heading + nextYawRate * dt);

  // Carving bank/lean angle scales with yawRate and speed (for rendering & balance feel).
  const leanTarget = airborne
    ? steer * sCfg.leanMax * 0.5
    : clamp(nextYawRate * sCfg.leanGain * lowSpeedFactor, -sCfg.leanMax, sCfg.leanMax);
  const nextLean = lerp(lean, leanTarget, Math.min(1, sCfg.leanResponse * dt));

  return {
    heading: nextHeading,
    yawRate: nextYawRate,
    lean: nextLean,
  };
}
