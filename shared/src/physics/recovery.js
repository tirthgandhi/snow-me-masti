// Automatic route recovery shared by the authoritative server and the browser
// predictor. A racer who strays past the trail shoulder is placed back on the
// nearest point of the route centreline, facing down the trail, with a short
// post-recovery invulnerability window instead of being left off the map.

import { nearestTrackSample } from "../maps/index.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";

/** Maximum allowed centreline distance before a racer is returned to the route. */
export function routeRecoveryDistance(geometry, config = DEFAULT_PHYSICS_CONFIG) {
  const halfWidth = Math.max(0, Number(geometry?.halfWidth) || 0);
  const margin = Math.max(0, Number(config?.movement?.routeRecoveryMargin) || 0);
  return halfWidth + margin;
}

/**
 * Checks the racer's distance from the route and, when outside the allowed
 * corridor, snaps them to the route centreline at their current progress.
 * Mutates `next` in place and returns true when a recovery occurred.
 */
export function applyRouteRecovery(next, geometry, config = DEFAULT_PHYSICS_CONFIG, eventsOut = null) {
  if (!next || !geometry) return false;

  const nearest = nearestTrackSample(geometry, next.x, next.z);
  const limit = routeRecoveryDistance(geometry, config);
  if (!Number.isFinite(nearest.distance) || nearest.distance <= limit) return false;

  const point = geometry.pointAt(nearest.s, 0);
  const keep = Math.max(0, Math.min(1, Number(config?.movement?.routeRecoverySpeedKeep) || 0));
  const currentSpeed = Math.max(0, Number(next.speed) || 0);
  const recoverySpeed = Math.min(config?.movement?.routeRecoveryMaxSpeed ?? 180, currentSpeed * keep);
  const heading = point.heading;
  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);

  next.x = point.x;
  next.z = point.z;
  next.y = 0;
  next.vy = 0;
  next.airborne = false;
  next.heading = heading;
  next.yawRate = 0;
  next.lean = 0;
  next.vx = cosH * recoverySpeed;
  next.vz = sinH * recoverySpeed;
  next.speed = recoverySpeed;
  next.offTrack = false;
  next.surface = geometry.surfaceAt ? geometry.surfaceAt(nearest.s, 0) : "packed";

  // Clear transient handling state so the racer restarts cleanly on the trail.
  next.knockVx = 0;
  next.knockVz = 0;
  next.knockMs = 0;
  next.slip = 0;
  next.slipAngle = 0;
  next.driftMs = 0;
  next.driftChargeMs = 0;
  next.drafting = false;
  next.draftStrength = 0;
  next.boostMs = 0;
  next.jumpCooldownMs = 0;
  next.rampCooldownMs = 0;
  next.coyoteMs = 0;
  next.jumpBufferMs = 0;
  next.compression = 0;

  // Recover from crashes and grant the standard brief invulnerability window.
  next.crashed = false;
  next.crashMs = 0;
  next.crashReason = null;
  next.wobble = 0;
  next.balance = config?.balance?.maxBalance ?? 100;
  next.recoveryMs = Math.max(Number(next.recoveryMs) || 0, config?.balance?.recoveryInvulnMs ?? 1400);

  next.routeRecovered = true;
  next.routeRecoveryCount = Math.max(0, Math.trunc(Number(next.routeRecoveryCount) || 0)) + 1;

  if (Array.isArray(eventsOut)) {
    eventsOut.push({
      type: "recovery",
      reason: "off-route",
      x: point.x,
      y: 0,
      z: point.z,
      s: nearest.s,
      distance: nearest.distance,
    });
  }
  return true;
}
