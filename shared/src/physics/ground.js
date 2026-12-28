// Analytical 3D ground raycast detection shared by server and client.
// Mirrors Rapier's vertical raycast contract so browser Rapier raycasts and
// deterministic server physics agree seamlessly.

import { nearestTrackSample } from "../maps/index.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { detectSlope } from "./slope.js";

/**
 * Casts a vertical ray downward from `(x, worldY + rayOriginOffset, z)` against
 * the track surface, surface zones, and ramps.
 *
 * `heightAboveBase` is the racer's current `state.y` relative to track base.
 */
export function castGroundRay(geometry, x, z, heightAboveBase = 0, heading = 0, config = DEFAULT_PHYSICS_CONFIG) {
  const nearest = nearestTrackSample(geometry, x, z);
  const offTrack = nearest.distance > geometry.halfWidth - 4;
  const slope = detectSlope(geometry, nearest, x, z, heading, config);
  const rampHeight = slope.ramp ? slope.ramp.height : 0;
  const groundWorldY = nearest.y + rampHeight;
  const rayOriginY = nearest.y + Math.max(0, heightAboveBase) + config.ground.rayOriginOffset;
  const distanceToGround = rayOriginY - groundWorldY;
  const clearance = Math.max(0, heightAboveBase - rampHeight);
  const hit = distanceToGround >= 0 && distanceToGround <= config.ground.rayMaxDistance;
  const grounded = hit && clearance <= config.ground.groundedSnapEpsilon;

  const surface = geometry.surfaceAt
    ? geometry.surfaceAt(nearest.s, nearest.distance)
    : offTrack ? "off" : "packed";

  return {
    hit,
    grounded,
    nearest,
    offTrack,
    surface,
    groundY: groundWorldY,
    baseTrackY: nearest.y,
    rampHeight,
    clearance,
    rayOriginY,
    distanceToGround,
    hitPoint: { x, y: groundWorldY, z },
    normal: slope.normal,
    slope,
  };
}
