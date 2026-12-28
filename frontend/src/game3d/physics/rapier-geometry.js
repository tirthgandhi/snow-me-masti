// Pure geometry builders turning shared track geometry into Rapier 3D
// collider descriptors (trimesh ribbon, obstacle primitives, ramp convex hulls,
// boost sensors, and perimeter snowbank walls). Zero WebGL dependency.

import { PHYSICS, RACE_CONFIG, SURFACES } from "@snow-me-masti/shared";

/**
 * Builds vertex & triangle index buffers for the rideable track ribbon + shoulders.
 * Matches the track surface plane used by both server physics and TrackWorld.
 */
export function buildTrackTrimeshData(geometry, shoulderWidth = 58) {
  const { samples, sampleCount, halfWidth } = geometry;
  const cols = 4; // outer-left, inner-left, inner-right, outer-right
  const vertices = new Float32Array(sampleCount * cols * 3);
  const indices = new Uint32Array(sampleCount * (cols - 1) * 6);

  const put = (i, c, x, y, z) => {
    const idx = (i * cols + c) * 3;
    vertices[idx] = x;
    vertices[idx + 1] = y;
    vertices[idx + 2] = z;
  };

  for (let i = 0; i < sampleCount; i += 1) {
    const sm = samples[i];
    const nx = sm.normalX;
    const nz = sm.normalZ;
    put(i, 0, sm.x - nx * (halfWidth + shoulderWidth), sm.y - 6, sm.z - nz * (halfWidth + shoulderWidth));
    put(i, 1, sm.x - nx * halfWidth, sm.y, sm.z - nz * halfWidth);
    put(i, 2, sm.x + nx * halfWidth, sm.y, sm.z + nz * halfWidth);
    put(i, 3, sm.x + nx * (halfWidth + shoulderWidth), sm.y - 6, sm.z + nz * (halfWidth + shoulderWidth));
  }

  let cursor = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const next = (i + 1) % sampleCount;
    for (let c = 0; c < cols - 1; c += 1) {
      const a = i * cols + c;
      const b = a + 1;
      const d = next * cols + c;
      const e = d + 1;
      // Winding oriented so normals point upward (+Y).
      indices[cursor] = a;
      indices[cursor + 1] = b;
      indices[cursor + 2] = d;
      indices[cursor + 3] = b;
      indices[cursor + 4] = e;
      indices[cursor + 5] = d;
      cursor += 6;
    }
  }

  return { vertices, indices, vertexCount: sampleCount * cols, triangleCount: cursor / 3 };
}

/** Builds Rapier collider descriptors for each static obstacle prop on the track. */
export function buildObstacleColliders(geometry) {
  return (geometry.obstacles || []).map((obs) => {
    const radius = obs.radius || 20;
    if (obs.kind === "pine") {
      return {
        id: obs.id,
        kind: obs.kind,
        shape: "cylinder",
        position: [obs.x, (obs.y || 0) + 20, obs.z],
        args: [20, radius * 0.65],
        friction: 0.45,
        restitution: 0.28,
      };
    }
    if (obs.kind === "crystal" || obs.kind === "ice") {
      return {
        id: obs.id,
        kind: obs.kind,
        shape: "cylinder",
        position: [obs.x, (obs.y || 0) + radius * 1.0, obs.z],
        args: [radius, radius * 0.72],
        friction: 0.1,
        restitution: 0.45,
      };
    }
    return {
      id: obs.id,
      kind: obs.kind,
      shape: "ball",
      position: [obs.x, (obs.y || 0) + radius * 0.72, obs.z],
      args: [radius * 0.92],
      friction: 0.35,
      restitution: 0.34,
    };
  });
}

/** Builds convex hull wedge descriptors matching TrackWorld ramp meshes. */
export function buildRampColliders(geometry, length = 82, width = 52, height = 16) {
  const l = length / 2;
  const w = width / 2;
  return (geometry.ramps || []).map((ramp) => {
    const h = height * (ramp.power || 1);
    const points = new Float32Array([
      -l, 0, -w,
      l, 0, -w,
      l, 0, w,
      -l, 0, w,
      -l, h, -w,
      -l, h, w,
    ]);
    return {
      id: ramp.id,
      position: [ramp.x, (ramp.y || 0) + 0.1, ramp.z],
      rotation: [0, -(ramp.heading || 0) + Math.PI, 0],
      points,
      friction: SURFACES.packed.muKinetic,
      restitution: 0,
    };
  });
}

/** Builds sensor cylinders for boost pads so Rapier mirrors trigger volumes. */
export function buildBoostSensors(geometry) {
  return (geometry.boostPads || []).map((pad) => ({
    id: pad.id,
    position: [pad.x, (pad.y || 0) + 4, pad.z],
    args: [4, pad.radius || 27],
  }));
}

/** Builds 4 static perimeter snowbank walls matching ARENA_MARGIN. */
export function buildBoundaryColliders(geometry) {
  const margin = PHYSICS.ARENA_MARGIN;
  const minX = geometry.bounds.minX - margin;
  const maxX = geometry.bounds.maxX + margin;
  const minZ = geometry.bounds.minZ - margin;
  const maxZ = geometry.bounds.maxZ + margin;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const halfW = (maxX - minX) * 0.5;
  const halfD = (maxZ - minZ) * 0.5;
  const wallH = 60;
  const thick = 16;
  const midY = (geometry.bounds.minY + geometry.bounds.maxY) * 0.5 + wallH * 0.5;

  return [
    { id: "wall-north", position: [cx, midY, minZ - thick], args: [halfW + thick * 2, wallH, thick] },
    { id: "wall-south", position: [cx, midY, maxZ + thick], args: [halfW + thick * 2, wallH, thick] },
    { id: "wall-west", position: [minX - thick, midY, cz], args: [thick, wallH, halfD + thick * 2] },
    { id: "wall-east", position: [maxX + thick, midY, cz], args: [thick, wallH, halfD + thick * 2] },
  ];
}

export const RACER_COLLIDER_RADIUS = RACE_CONFIG.PLAYER_RADIUS;
