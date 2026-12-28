// Rapier 3D raycast ground & surface-normal detection helper.

/**
 * Casts a real 3D downward ray against the active Rapier world.
 * Returns normalized surface normal, hit point, distance (toi), and slope angle.
 */
export function probeGroundWithRapier(rapier, world, x, y, z, maxDistance = 240, excludeRigidBody = null) {
  if (!rapier || !world) {
    return { hit: false, toi: maxDistance, point: null, normal: null, slopeAngle: 0 };
  }
  try {
    const ray = new rapier.Ray({ x, y, z }, { x: 0, y: -1, z: 0 });
    const result = world.castRayAndGetNormal(
      ray,
      maxDistance,
      true,
      undefined,
      undefined,
      undefined,
      excludeRigidBody || undefined,
    );
    if (!result) {
      return { hit: false, toi: maxDistance, point: null, normal: null, slopeAngle: 0 };
    }
    const toi = result.timeOfImpact ?? result.toi ?? maxDistance;
    const hitNormal = result.normal || { x: 0, y: 1, z: 0 };
    const mag = Math.hypot(hitNormal.x, hitNormal.y, hitNormal.z) || 1;
    const nx = hitNormal.x / mag;
    const ny = hitNormal.y / mag;
    const nz = hitNormal.z / mag;
    const slopeAngle = Math.acos(Math.max(-1, Math.min(1, ny)));
    return {
      hit: true,
      toi,
      point: { x, y: y - toi, z },
      normal: { x: nx, y: ny, z: nz },
      slopeAngle,
    };
  } catch {
    return { hit: false, toi: maxDistance, point: null, normal: null, slopeAngle: 0 };
  }
}
