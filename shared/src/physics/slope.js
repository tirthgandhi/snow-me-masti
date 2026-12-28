// Terrain & ramp slope detection system.
// Computes 3D surface normals, longitudinal/lateral angles, downhill tangent,
// and normal-force scaling from the shared spline track geometry.

import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp, normalize3 } from "./types.js";

/** Evaluates ramp deck elevation & incline angle if (x, z) lies inside a ramp footprint. */
export function sampleRampAt(geometry, x, z, config = DEFAULT_PHYSICS_CONFIG) {
  const ramps = geometry?.ramps;
  if (!ramps || ramps.length === 0) return null;
  const { rampLength, rampWidth, rampHeight } = config.jump;
  const halfLen = rampLength * 0.52;
  const halfWid = rampWidth * 0.56;

  for (const ramp of ramps) {
    const dx = x - ramp.x;
    const dz = z - ramp.z;
    const cos = Math.cos(ramp.heading || 0);
    const sin = Math.sin(ramp.heading || 0);
    // Ramp wedge points along +heading; low entry lip at +halfLen, high lip at -halfLen
    // Wait: let's match buildWedgeGeometry in TrackWorld.jsx (rotation Y = -heading + PI)
    // so local +X faces backward (-heading) and tall face faces forward (+heading).
    const along = dx * cos + dz * sin;
    const lateral = -dx * sin + dz * cos;
    if (Math.abs(along) > halfLen || Math.abs(lateral) > halfWid) continue;

    // Normalize 0 at entry (-halfLen) -> 1 at launch lip (+halfLen).
    const u = clamp((along + halfLen) / (halfLen * 2), 0, 1);
    const power = ramp.power || 1;
    const height = u * rampHeight * power;
    const pitch = Math.atan2(rampHeight * power, rampLength);
    // Upward normal tilted backward opposite to heading.
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);
    return {
      ramp,
      u,
      height,
      pitch,
      normal: { x: -cos * sinP, y: cosP, z: -sin * sinP },
    };
  }
  return null;
}

/**
 * Computes full 3D slope properties at track sample `nearest`.
 * Accounts for longitudinal elevation gradient, gentle lateral track crowning,
 * and ramp wedge pitch when over a ramp.
 */
export function detectSlope(geometry, nearest, x, z, heading = 0, config = DEFAULT_PHYSICS_CONFIG) {
  const samples = geometry?.samples || [];
  const count = samples.length;
  const idx = nearest?.index ?? 0;
  const s = nearest?.s ?? 0;
  const sample = samples[idx] || { tangentX: 1, tangentZ: 0, normalX: 0, normalZ: 1, slope: 0, x: 0, z: 0 };

  // Smooth slope grade using central sample lookup.
  const grade = typeof geometry?.slopeAtS === "function"
    ? geometry.slopeAtS(s)
    : sample.slope || 0;

  // Lateral bank/crown offset: track rises slightly toward the edges for forgiving centering.
  let lateralOffset = 0;
  if (count > 0) {
    lateralOffset = (x - sample.x) * (sample.normalX || 0) + (z - sample.z) * (sample.normalZ || 0);
  }
  const crownSlope = Math.sign(lateralOffset)
    * Math.min(0.08, Math.abs(lateralOffset) / Math.max(1, geometry?.halfWidth || 80) * 0.04)
    * (config.ground.bankHeightFactor / 0.02);

  // Tangent along track + lateral normal perpendicular to track.
  const tx = sample.tangentX ?? 1;
  const tz = sample.tangentZ ?? 0;
  const rx = sample.normalX ?? -tz;
  const rz = sample.normalZ ?? tx;

  // 3D surface normal from cross product of longitudinal & lateral tangent vectors:
  // tLong = (tx, grade, tz), tLat = (rx, crownSlope, rz).
  let normal = normalize3(
    -(tx * grade + rx * crownSlope),
    1,
    -(tz * grade + rz * crownSlope),
  );

  // If on a ramp deck, blend to the ramp incline normal.
  const rampHit = sampleRampAt(geometry, x, z, config);
  if (rampHit) {
    normal = rampHit.normal;
  }

  const slopeAngle = Math.acos(clamp(normal.y, -1, 1));
  const slopeDegrees = (slopeAngle * 180) / Math.PI;
  const downhillLen = Math.hypot(normal.x, normal.z);
  const downhillX = downhillLen > 1e-6 ? normal.x / downhillLen : 0;
  const downhillZ = downhillLen > 1e-6 ? normal.z / downhillLen : 0;

  // Projected pitch along the rider's current heading (+ = uphill, - = downhill).
  const fx = Math.cos(heading);
  const fz = Math.sin(heading);
  const headingRightX = -fz;
  const headingRightZ = fx;
  const pitchAlongHeading = -(normal.x * fx + normal.z * fz);
  const rollAcrossHeading = normal.x * headingRightX + normal.z * headingRightZ;

  // Normal force factor: N / (m*g) = cos(theta), safely clamped.
  const normalForceFactor = clamp(normal.y, 0.65, 1.05);

  // Track curvature/crest estimate for crest-launch detection.
  const aheadSlope = typeof geometry?.slopeAtS === "function"
    ? geometry.slopeAtS(s + 0.012)
    : grade;
  const slopeDropRate = grade - aheadSlope; // positive when going over a convex crest

  return {
    normal,
    grade,
    slopeAngle,
    slopeDegrees,
    downhillX,
    downhillZ,
    downhillStrength: Math.sin(slopeAngle),
    pitchAlongHeading,
    rollAcrossHeading,
    normalForceFactor,
    slopeDropRate,
    tangentX: tx,
    tangentZ: tz,
    ramp: rampHit,
  };
}
