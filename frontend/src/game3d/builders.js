import * as THREE from "three";
import { SURFACES, getElevationAtS, nearestTrackSample } from "@snow-me-masti/shared";

const TAU = Math.PI * 2;
const TERRAIN_BASE = -34;

export function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedPhases(map) {
  const seed = hashString(map.id);
  return {
    seed,
    a: (seed % 1000) / 1000 * TAU,
    b: ((seed >> 8) % 1000) / 1000 * TAU,
    c: ((seed >> 16) % 1000) / 1000 * TAU,
  };
}

function smoothstepRange(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Approximate centerline x for a downhill route at world z (route z is monotonic). */
function downhillCenterAt(map, z) {
  const points = map.points;
  const firstZ = points[0][1];
  const lastZ = points[points.length - 1][1];
  const s = Math.min(1, Math.max(0, (z - firstZ) / (lastZ - firstZ || 1)));
  let index = 0;
  while (index < points.length - 2 && z > points[index + 1][1]) index += 1;
  const a = points[index];
  const b = points[index + 1];
  const span = b[1] - a[1] || 1;
  const t = Math.min(1, Math.max(0, (z - a[1]) / span));
  return { s, x: a[0] + (b[0] - a[0]) * t };
}

/** Rolling snowfield height used by the terrain mesh, scenery and shoulders. */
export function terrainHeightAt(map, x, z) {
  const { a, b, c, seed } = seedPhases(map);
  if (map.route === "downhill") {
    // The downhill terrain follows the summit-to-valley elevation profile:
    // a mountain shoulder rises on the east side while the west drops away,
    // and the Frozen Valley basin is carved out to hold the frozen lake.
    const profile = downhillCenterAt(map, z);
    const base = getElevationAtS(map, profile.s);
    const lateral = x - profile.x;
    const absLateral = Math.abs(lateral);
    const shoulder = lateral >= 0
      ? Math.min(52, Math.pow(absLateral, 1.08) * 0.062)
      : -Math.min(44, Math.pow(absLateral, 1.06) * 0.054);
    const roughness = smoothstepRange(95, 330, absLateral);
    const hills = (
      10 * Math.sin(x * 0.0042 + a)
      + 8 * Math.cos(z * 0.0036 + b)
      + 5 * Math.sin((x + z) * 0.0028 + c)
      + 2.6 * Math.sin(x * 0.011 + z * 0.008 + (seed % 71))
    ) * roughness;
    const lakeMask = smoothstepRange(0.62, 0.67, profile.s)
      * (1 - smoothstepRange(0.83, 0.88, profile.s))
      * (1 - smoothstepRange(140, 430, absLateral));
    return base - 3.6 + shoulder + hills - lakeMask * 17;
  }
  let k = 0.95;
  if (map.envType === "mountain") k = 1.3;
  else if (map.envType === "lake") k = 0.42;
  else if (map.envType === "cave") k = 0.8;
  else if (map.envType === "blizzard") k = 1.15;
  const s = seed % 97;
  const hills = 9 * Math.sin(x * 0.0021 + a)
    + 7 * Math.cos(z * 0.0026 + b)
    + 5 * Math.sin((x + z) * 0.0016 + c)
    + 3.2 * Math.sin(x * 0.0067 + z * 0.0041 + s);
  return TERRAIN_BASE + k * hills;
}

export function lakePlaneY() {
  return -19;
}

/** Height of the walkable snow ribbon at a point on the track. */
export function trackSurfaceY(geometry, trackS) {
  return geometry.pointAt(trackS, 0).y + 0.1;
}

export function terrainSize(map, geometry) {
  const halfX = (geometry.bounds.maxX - geometry.bounds.minX) / 2 + 780;
  const halfZ = (geometry.bounds.maxZ - geometry.bounds.minZ) / 2 + 780;
  return {
    centerX: geometry.center.x,
    centerZ: geometry.center.z,
    halfX,
    halfZ,
    width: halfX * 2,
    depth: halfZ * 2,
  };
}

export function buildTerrainGeometry(map, geometry, segments = 64) {
  const { centerX, centerZ, width, depth } = terrainSize(map, geometry);
  const cols = segments + 1;
  const count = cols * cols;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = new Uint32Array(segments * segments * 6);
  const TILE = 76;

  const low = new THREE.Color(map.theme.groundAlt);
  const mid = new THREE.Color(map.theme.ground);
  const high = new THREE.Color(map.sky.horizon).lerp(new THREE.Color("#ffffff"), map.weather?.night ? 0.18 : 0.55);
  const scratch = new THREE.Color();

  for (let iz = 0; iz < cols; iz += 1) {
    for (let ix = 0; ix < cols; ix += 1) {
      const x = centerX - width / 2 + (ix / segments) * width;
      const z = centerZ - depth / 2 + (iz / segments) * depth;
      const y = terrainHeightAt(map, x, z);
      const index = iz * cols + ix;
      positions[index * 3] = x;
      positions[index * 3 + 1] = y;
      positions[index * 3 + 2] = z;

      const t = Math.max(0, Math.min(1, (y - (TERRAIN_BASE - 14)) / 34));
      scratch.copy(low).lerp(mid, Math.min(1, t * 1.7));
      if (t > 0.55) scratch.lerp(high, (t - 0.55) / 0.45 * 0.75);
      colors[index * 3] = scratch.r;
      colors[index * 3 + 1] = scratch.g;
      colors[index * 3 + 2] = scratch.b;
      uvs[index * 2] = x / TILE;
      uvs[index * 2 + 1] = z / TILE;
    }
  }

  let cursor = 0;
  for (let iz = 0; iz < segments; iz += 1) {
    for (let ix = 0; ix < segments; ix += 1) {
      const a = iz * cols + ix;
      const b = (iz + 1) * cols + ix;
      const c = iz * cols + ix + 1;
      const d = (iz + 1) * cols + ix + 1;
      // Winding chosen so the normal points up (+Y).
      indices[cursor] = a; indices[cursor + 1] = c; indices[cursor + 2] = b;
      indices[cursor + 3] = c; indices[cursor + 4] = d; indices[cursor + 5] = b;
      cursor += 6;
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  result.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  result.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  result.setIndex(new THREE.BufferAttribute(indices, 1));
  result.computeVertexNormals();
  result.computeBoundingSphere();
  return result;
}

/**
 * Builds the snow ribbon: a detailed surface with ice/powder/rough colouring,
 * dark edge piping and snowy aprons sloping down to the terrain.
 */
export function buildTrackGeometry(map, geometry) {
  const { samples, sampleCount, halfWidth } = geometry;
  const SH = 58; // apron width
  const cols = 6;
  const TILE = 62; // PBR texture tiling in world units
  const positions = new Float32Array(sampleCount * cols * 3);
  const colors = new Float32Array(sampleCount * cols * 3);
  const uvs = new Float32Array(sampleCount * cols * 2);
  const surf = new Float32Array(sampleCount * cols);
  const lateralCols = [
    -(halfWidth + SH), -(halfWidth + 5), -halfWidth,
    halfWidth, halfWidth + 5, halfWidth + SH,
  ];
  const hardness = { ice: 1, rough: 0.62, packed: 0.34, fresh: 0.08 };
  const indices = [];
  let along = 0;
  let lastX = samples[0]?.x || 0;
  let lastZ = samples[0]?.z || 0;

  const edge = new THREE.Color(map.theme.edge);
  const ground = new THREE.Color(map.theme.ground);
  const groundAlt = new THREE.Color(map.theme.groundAlt);
  const surfaceBase = new THREE.Color(map.theme.surface);
  const rng = mulberry32(hashString(`${map.id}-ribbon`));
  const color = new THREE.Color();
  const apron = new THREE.Color();

  const put = (i, c, x, y, z, col, surfValue = 0) => {
    const idx = i * cols + c;
    positions[idx * 3] = x;
    positions[idx * 3 + 1] = y;
    positions[idx * 3 + 2] = z;
    colors[idx * 3] = col.r;
    colors[idx * 3 + 1] = col.g;
    colors[idx * 3 + 2] = col.b;
    uvs[idx * 2] = lateralCols[c] / TILE;
    uvs[idx * 2 + 1] = along / TILE;
    surf[idx] = surfValue;
  };

  for (let i = 0; i < sampleCount; i += 1) {
    const sm = samples[i];
    if (i > 0) {
      along += Math.hypot(sm.x - lastX, sm.z - lastZ);
    }
    lastX = sm.x;
    lastZ = sm.z;
    const hardnessValue = hardness[sm.surface] ?? 0.34;
    const nx = sm.normalX;
    const nz = sm.normalZ;
    const surface = SURFACES[sm.surface] || SURFACES.packed;
    const surfaceColor = new THREE.Color(surface.color);
    const icy = sm.surface === "ice" || sm.surface === "rough";
    color.copy(surfaceBase).lerp(surfaceColor, icy ? 0.85 : 0.38);
    if (sm.surface === "fresh") color.lerp(new THREE.Color("#ffffff"), 0.35);
    if (sm.surface === "ice") color.lerp(new THREE.Color("#6fd4ff"), 0.35);
    const jitter = 0.94 + rng() * 0.1;
    color.multiplyScalar(jitter);

    const edgeCol = edge.clone().lerp(surfaceBase, 0.25).multiplyScalar(0.92);
    const pEdge = edge.clone().lerp(new THREE.Color("#0b1b33"), map.weather?.night ? 0.35 : 0.18);

    // c0 outer left apron → terrain
    const x0 = sm.x - nx * (halfWidth + SH);
    const z0 = sm.z - nz * (halfWidth + SH);
    apron.copy(ground).lerp(groundAlt, 0.5).multiplyScalar(0.9);
    let apronLeftY = terrainHeightAt(map, x0, z0) + 0.7;
    if (geometry.downhill) apronLeftY = Math.max(sm.y - 18, Math.min(sm.y + 6, apronLeftY));
    put(i, 0, x0, apronLeftY, z0, apron, hardnessValue);

    // c1 left shoulder lip
    const x1 = sm.x - nx * (halfWidth + 5);
    const z1 = sm.z - nz * (halfWidth + 5);
    apron.copy(edgeCol);
    put(i, 1, x1, sm.y - 0.45, z1, apron, hardnessValue);

    // c2 / c3 rideable surface
    color.copy(surfaceBase).lerp(new THREE.Color(surface.color), icy ? 0.85 : 0.38);
    if (sm.surface === "fresh") color.lerp(new THREE.Color("#ffffff"), 0.35);
    if (sm.surface === "ice") color.lerp(new THREE.Color("#6fd4ff"), 0.35);
    color.multiplyScalar(jitter);
    put(i, 2, sm.x - nx * halfWidth, sm.y + 0.1, sm.z - nz * halfWidth, color, hardnessValue);
    put(i, 3, sm.x + nx * halfWidth, sm.y + 0.1, sm.z + nz * halfWidth, color, hardnessValue);

    // c4 right shoulder lip
    const x4 = sm.x + nx * (halfWidth + 5);
    const z4 = sm.z + nz * (halfWidth + 5);
    put(i, 4, x4, sm.y - 0.45, z4, edgeCol, Math.min(0.5, hardnessValue));

    // c5 outer right apron → terrain
    const x5 = sm.x + nx * (halfWidth + SH);
    const z5 = sm.z + nz * (halfWidth + SH);
    apron.copy(ground).lerp(groundAlt, 0.5).multiplyScalar(0.9);
    let apronRightY = terrainHeightAt(map, x5, z5) + 0.7;
    if (geometry.downhill) apronRightY = Math.max(sm.y - 18, Math.min(sm.y + 6, apronRightY));
    put(i, 5, x5, apronRightY, z5, apron, hardnessValue);
    void pEdge;
  }

  // Open downhill routes must not connect the finish strip back to the summit.
  const stripCount = geometry.downhill ? sampleCount - 1 : sampleCount;
  for (let i = 0; i < stripCount; i += 1) {
    const next = geometry.downhill ? i + 1 : (i + 1) % sampleCount;
    for (let c = 0; c < cols - 1; c += 1) {
      const a = i * cols + c;
      const b = a + 1;
      const d = next * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  result.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  result.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  result.setAttribute("aSurf", new THREE.BufferAttribute(surf, 1));
  result.setIndex(indices);
  result.computeVertexNormals();
  result.computeBoundingSphere();
  return result;
}

/** Triangular prism wedge pointing along +X (used for ramps and gates). */
export function buildWedgeGeometry(length = 64, width = 36, height = 12) {
  const l = length / 2;
  const w = width / 2;
  const positions = new Float32Array([
    // bottom
    -l, 0, -w, l, 0, -w, l, 0, w, -l, 0, -w, l, 0, w, -l, 0, w,
    // back vertical face (at -l, full height)
    -l, 0, -w, -l, 0, w, -l, height, w, -l, 0, -w, -l, height, w, -l, height, -w,
    // sloped top from back top to front lip
    -l, height, -w, -l, height, w, l, 0, w, -l, height, -w, l, 0, w, l, 0, -w,
    // left side (z = -w)
    -l, 0, -w, -l, height, -w, l, 0, -w,
    // right side (z = +w)
    -l, 0, w, l, 0, w, -l, height, w,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

// ---------- detailed instanced geometry (mountains, cliffs, boulders) ----------

function pushRingGeometry(geomData, radial, ringCount, ringPoint, apexPoint, colorPoint) {
  const { positions, colors, indices } = geomData;
  for (let j = 0; j < ringCount; j += 1) {
    for (let i = 0; i < radial; i += 1) {
      const a = (i / radial) * TAU;
      const t = j / (ringCount - 1);
      const p = ringPoint(a, t, i, j);
      positions.push(p.x, p.y, p.z);
      const c = colorPoint(p, a, t, i, j);
      colors.push(c.r, c.g, c.b);
    }
  }
  const apexIndex = positions.length / 3;
  const apex = apexPoint();
  positions.push(apex.x, apex.y, apex.z);
  const apexColor = colorPoint({ ...apex, apex: true }, 0, 1, 0, ringCount);
  colors.push(apexColor.r, apexColor.g, apexColor.b);

  for (let j = 0; j < ringCount - 1; j += 1) {
    for (let i = 0; i < radial; i += 1) {
      const i1 = (i + 1) % radial;
      const a0 = j * radial + i;
      const a1 = j * radial + i1;
      const b0 = (j + 1) * radial + i;
      const b1 = (j + 1) * radial + i1;
      indices.push(a0, b0, b1, a0, b1, a1);
    }
  }
  const topBase = (ringCount - 1) * radial;
  for (let i = 0; i < radial; i += 1) {
    const i1 = (i + 1) % radial;
    indices.push(topBase + i, apexIndex, topBase + i1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Jagged alpine peak with ridged spurs, asymmetric lean and vertex-coloured snow
 * above a wavy snowline. Unit height (0..1) and roughly unit base radius; scale
 * per instance as radius / height.
 */
export function buildMountainGeometry({
  seed = 1,
  radial = 16,
  rings = 10,
  rockColor = "#6f83a3",
  snowColor = "#f3f8ff",
} = {}) {
  const rng = mulberry32(seed * 7919 + 13);
  const p1 = rng() * TAU;
  const p2 = rng() * TAU;
  const p3 = rng() * TAU;
  const p4 = rng() * TAU;
  const rock = new THREE.Color(rockColor);
  const snow = new THREE.Color(snowColor);
  const shade = new THREE.Color();
  const geomData = { positions: [], colors: [], indices: [] };

  return pushRingGeometry(
    geomData,
    radial,
    rings,
    (a, t) => {
      const profile = Math.pow(1 - t, 1.32) * 1.02 + 0.015;
      const ridge = 1
        + 0.24 * Math.sin(a * 3 + p1 + t * 2.4) * (0.35 + t * 0.9)
        + 0.15 * Math.sin(a * 5 + p2 - t * 3.1)
        + 0.075 * Math.sin(a * 9 + p3 + t * 5.0);
      const jag = 1 + (Math.sin(a * 13 + p4 + t * 17) * 0.5) * 0.1;
      const r = profile * ridge * jag;
      const y = t + Math.sin(a * 4 + p2 + t * 6) * 0.018 * Math.sin(t * Math.PI);
      const lean = 0.12 * t * t;
      return {
        x: Math.cos(a) * r + Math.cos(p4) * lean,
        y,
        z: Math.sin(a) * r + Math.sin(p4) * lean,
      };
    },
    () => ({ x: Math.cos(p4) * 0.1, y: 1.0, z: Math.sin(p4) * 0.1 }),
    (p, a, t) => {
      const snowline = 0.44 + 0.1 * Math.sin(a * 4 + p3) + 0.05 * Math.sin(a * 7 + p2);
      const spurExposure = Math.max(0, Math.sin(a * 3 + p1 + t * 2.4)) * 0.26 * (1 - t * 0.4);
      const snowMix = p.apex
        ? 1
        : Math.min(1, Math.max(0, (t + 0.06 - snowline + 0.12 - spurExposure) / 0.34));
      const smooth = snowMix * snowMix * (3 - 2 * snowMix);
      const strata = 0.82
        + 0.1 * Math.sin(t * 24 + a * 2)
        + 0.09 * Math.sin(a * 6 + p1);
      shade.copy(rock).multiplyScalar(strata).lerp(snow, smooth);
      return shade;
    },
  );
}

/**
 * Sheer rock monolith with stratum banding and a wind-blown snow cap, used for
 * cliff walls flanking the steep pass and the valley finish.
 */
export function buildCliffGeometry({
  seed = 1,
  radial = 10,
  rings = 7,
  rockColor = "#5e718f",
  snowColor = "#f3f8ff",
} = {}) {
  const rng = mulberry32(seed * 6151 + 29);
  const p1 = rng() * TAU;
  const p2 = rng() * TAU;
  const p3 = rng() * TAU;
  const rock = new THREE.Color(rockColor);
  const snow = new THREE.Color(snowColor);
  const shade = new THREE.Color();
  const geomData = { positions: [], colors: [], indices: [] };

  return pushRingGeometry(
    geomData,
    radial,
    rings,
    (a, t) => {
      const profile = (1.04 - 0.58 * Math.pow(t, 0.9))
        * (1 + 0.1 * Math.sin(t * 8 + p1));
      const angular = 1
        + 0.16 * Math.sin(a * 2 + p1 + t * 2.0)
        + 0.1 * Math.sin(a * 4 + p2 - t * 3.0)
        + 0.06 * Math.sin(a * 7 + p3 + t * 5.0);
      const jag = 1 + Math.sin(a * 11 + p3 + t * 15) * 0.05;
      const r = profile * angular * jag;
      return {
        x: Math.cos(a) * r,
        y: t + Math.sin(a * 3 + p2 + t * 5) * 0.018,
        z: Math.sin(a) * r,
      };
    },
    () => ({ x: Math.cos(p2) * 0.12, y: 1.05, z: Math.sin(p2) * 0.12 }),
    (p, a, t) => {
      const capLine = 0.72 + 0.09 * Math.sin(a * 3 + p1) + 0.05 * Math.sin(a * 5 + p3);
      const snowMix = p.apex
        ? 1
        : Math.min(1, Math.max(0, (t - capLine + 0.08) / 0.16));
      const smooth = snowMix * snowMix * (3 - 2 * snowMix);
      const strata = 0.7
        + 0.16 * Math.sin(t * 20 + p1)
        + 0.1 * Math.sin(a * 3 + p2 + t * 4)
        + 0.06 * Math.sin(a * 7 + p3);
      shade.copy(rock).multiplyScalar(strata).lerp(snow, smooth);
      return shade;
    },
  );
}

/** Craggy boulder unit mesh (shared by instanced rocks and obstacle clusters). */
export function buildBoulderGeometry(seed = 1) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const d = 0.84
      + 0.15 * Math.sin(x * 3.1 + seed * 1.7) * Math.cos(z * 2.7 + y * 1.9 + seed)
      + 0.1 * Math.sin(y * 4.3 + x * 2.1 + seed * 0.9)
      + 0.05 * Math.cos(z * 6.1 - x * 3.4);
    pos.setXYZ(i, x * d, y * d * 0.92, z * d);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Deterministic scenery scatter: returns world-space transforms for instanced
 * pine trees, rocks, crystals, bushes, lantern posts, cliff walls and distant
 * peaks.
 */
export function scatterScenery(map, geometry, qualityFactor = 1) {
  const rng = mulberry32(hashString(`${map.id}-scenery`));
  const { centerX, centerZ, halfX, halfZ } = terrainSize(map, geometry);
  const spanX = halfX * 1.55;
  const spanZ = halfZ * 1.55;
  const hw = geometry.halfWidth;
  const envType = map.envType;
  const decor = map.theme.decor || [];

  const envWeights = {
    downhill: { pine: 0.78, rock: 0.48, crystal: 0.14, bush: 0.14, ice: 0.32, mountain: 32 },
    mountain: { pine: 0.72, rock: 0.4, crystal: 0.08, bush: 0.05, ice: 0.06, mountain: 26 },
    lake: { pine: 0.32, rock: 0.35, crystal: 0.14, bush: 0.04, ice: 0.35, mountain: 18 },
    forest: { pine: 1, rock: 0.2, crystal: 0.02, bush: 0.3, ice: 0.02, mountain: 12 },
    cave: { pine: 0.02, rock: 0.45, crystal: 0.9, bush: 0, ice: 0.45, mountain: 22 },
    blizzard: { pine: 0.65, rock: 0.35, crystal: 0.18, bush: 0.05, ice: 0.25, mountain: 22 },
  }[envType] || { pine: 0.5, rock: 0.3, crystal: 0.1, bush: 0.1, ice: 0.1, mountain: 14 };

  // Decor listed in the map theme nudges weights up so each trail feels unique.
  const bump = (key) => (decor.includes(key) ? 1.35 : 1);

  const validGroundPoint = (x, z, clearance) => {
    const nearest = nearestTrackSample(geometry, x, z);
    return nearest.distance > hw + clearance;
  };

  const sampleGround = (spread = 1, clearance = 70) => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      let x;
      let z;
      // On the long downhill route, bias props into a corridor flanking the
      // ribbon so the forest, rocks and ice read densely from the race line.
      if (geometry.downhill && rng() < 0.72) {
        const s = rng();
        const side = rng() < 0.5 ? -1 : 1;
        const lateral = hw + Math.max(18, clearance * 0.55) + Math.pow(rng(), 1.55) * 380;
        const point = geometry.pointAt(s, side * lateral);
        x = point.x;
        z = point.z;
      } else {
        x = centerX + (rng() * 2 - 1) * spanX * spread;
        z = centerZ + (rng() * 2 - 1) * spanZ * spread;
      }
      if (!validGroundPoint(x, z, clearance)) continue;
      if (geometry.downhill) {
        const profile = downhillCenterAt(map, z);
        const absLateral = Math.abs(x - profile.x);
        // Keep the frozen lake basin open water/ice, free of trees and rocks.
        if (profile.s > 0.63 && profile.s < 0.87 && absLateral < 320) continue;
      }
      return { x, z, y: terrainHeightAt(map, x, z) };
    }
    return null;
  };

  const scale = Math.max(0.35, qualityFactor);
  const routeDensity = geometry.downhill ? 3 : 1;
  const pineCount = Math.round(230 * envWeights.pine * bump("pine") * scale * routeDensity);
  const rockCount = Math.round(85 * envWeights.rock * bump("rock") * scale * routeDensity);
  const crystalCount = Math.round(70 * envWeights.crystal * bump("crystal") * scale * routeDensity);
  const bushCount = Math.round(60 * envWeights.bush * bump("bush") * scale * routeDensity);
  const iceCount = Math.round(55 * envWeights.ice * bump("ice") * scale * routeDensity);

  const pines = [];
  for (let i = 0; i < pineCount; i += 1) {
    const p = sampleGround(1, 76);
    if (!p) continue;
    // Trees near the race corridor get the detailed multi-tier LOD; the rest
    // use the cheaper three-tier LOD. Both are instanced.
    const trackDistance = nearestTrackSample(geometry, p.x, p.z).distance;
    pines.push({
      ...p,
      scale: 0.7 + rng() * 0.95,
      rotation: rng() * TAU,
      tint: 0.82 + rng() * 0.36,
      near: trackDistance < hw + 235,
    });
  }

  const rocks = [];
  for (let i = 0; i < rockCount; i += 1) {
    const p = sampleGround(1.08, 68);
    if (!p) continue;
    rocks.push({
      ...p,
      scale: 0.7 + rng() * 1.7,
      rotation: rng() * TAU,
      tilt: (rng() - 0.5) * 0.5,
      tint: 0.78 + rng() * 0.36,
    });
  }

  const crystals = [];
  for (let i = 0; i < crystalCount; i += 1) {
    const p = sampleGround(1.05, 74);
    if (!p) continue;
    crystals.push({
      ...p,
      scale: 0.7 + rng() * 1.6,
      rotation: rng() * TAU,
      tilt: (rng() - 0.5) * 0.35,
      hue: Math.floor(rng() * 3),
    });
  }

  const bushes = [];
  for (let i = 0; i < bushCount; i += 1) {
    const p = sampleGround(1, 66);
    if (!p) continue;
    bushes.push({ ...p, scale: 0.7 + rng() * 0.9, rotation: rng() * TAU });
  }

  const iceSpikes = [];
  for (let i = 0; i < iceCount; i += 1) {
    const p = sampleGround(1.05, 72);
    if (!p) continue;
    iceSpikes.push({
      ...p,
      scale: 0.6 + rng() * 1.8,
      rotation: rng() * TAU,
      tilt: (rng() - 0.5) * 0.5,
    });
  }

  const mountains = [];
  const peakCount = envWeights.mountain;
  for (let i = 0; i < peakCount; i += 1) {
    const angle = (i / peakCount) * TAU + (rng() - 0.5) * 0.28;
    const radiusX = halfX * (0.86 + rng() * 0.28);
    const radiusZ = halfZ * (0.86 + rng() * 0.28);
    const x = centerX + Math.cos(angle) * radiusX;
    const z = centerZ + Math.sin(angle) * radiusZ;
    mountains.push({
      x,
      z,
      y: TERRAIN_BASE - 22,
      height: (envType === "cave" ? 260 : 340) + rng() * (envType === "cave" ? 260 : 360),
      radius: (envType === "cave" ? 90 : 150) + rng() * 150,
      rotation: rng() * TAU,
      variant: i % 3,
      snow: envType !== "cave",
      dark: envType === "cave",
    });
  }

  // Cliff walls and rock outcrops framing the route. On the downhill trail they
  // flank the summit, steep pass and finish straight, leaving the frozen valley
  // basin open. Other arenas get a ring of outcrops around the terrain bowl.
  const cliffs = [];
  if (geometry.downhill) {
    const cliffRanges = [
      { from: 0.03, to: 0.22, count: 8 },
      { from: 0.45, to: 0.635, count: 11 },
      { from: 0.865, to: 0.985, count: 7 },
    ];
    for (const range of cliffRanges) {
      for (let i = 0; i < range.count; i += 1) {
        const s = range.from + ((i + 0.25 + rng() * 0.5) / range.count) * (range.to - range.from);
        const side = i % 2 === 0 ? -1 : 1;
        const lateral = hw + 88 + rng() * 125;
        const point = geometry.pointAt(s, side * lateral);
        const profile = downhillCenterAt(map, point.z);
        const absLateral = Math.abs(point.x - profile.x);
        if (profile.s > 0.635 && profile.s < 0.86 && absLateral < 320) continue;
        cliffs.push({
          x: point.x,
          y: terrainHeightAt(map, point.x, point.z) - 6,
          z: point.z,
          radius: 26 + rng() * 22,
          height: 46 + rng() * 62 + (range.from > 0.4 && range.to < 0.7 ? 28 : 0),
          rotation: rng() * TAU,
          variant: i % 2,
        });
      }
    }
  } else {
    const cliffCount = envType === "cave" ? 10 : 12;
    for (let i = 0; i < cliffCount; i += 1) {
      const angle = (i / cliffCount) * TAU + (rng() - 0.5) * 0.3;
      const radiusX = halfX * (0.62 + rng() * 0.14);
      const radiusZ = halfZ * (0.62 + rng() * 0.14);
      const x = centerX + Math.cos(angle) * radiusX;
      const z = centerZ + Math.sin(angle) * radiusZ;
      if (!validGroundPoint(x, z, 120)) continue;
      cliffs.push({
        x,
        y: terrainHeightAt(map, x, z) - 6,
        z,
        radius: 22 + rng() * 18,
        height: 38 + rng() * 52,
        rotation: rng() * TAU,
        variant: i % 2,
      });
    }
  }

  // Lantern posts along the track edge (more on night trails and long descents).
  const lamps = [];
  const baseLampCount = map.weather?.night ? 20 : (map.route === "downhill" ? 30 : 10);
  const lampCount = Math.round(baseLampCount * Math.max(0.6, scale));
  const phaseOffset = rng() * 0.1;
  for (let i = 0; i < lampCount; i += 1) {
    const s = (i / lampCount + phaseOffset) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    const point = geometry.pointAt(s, side * (hw + 9));
    const gy = terrainHeightAt(map, point.x, point.z);
    const topY = point.y + 15;
    // Posts run from the ground up past the deck edge so they read from every angle.
    lamps.push({
      x: point.x,
      z: point.z,
      baseY: Math.min(gy, point.y - 4),
      topY: Math.max(topY, gy + 20),
      pointY: point.y,
      side,
      warm: envType !== "cave",
    });
  }

  return { pines, rocks, crystals, bushes, iceSpikes, mountains, cliffs, lamps };
}

/**
 * Hand-placed architectural features for the downhill route: wooden bridges
 * across the steep pass and frozen valley, snowbound cabins, the frozen lake
 * basin, the summit start village, and the valley finish stadium. All
 * positions are deterministic and derived from the shared route geometry.
 */
export function buildDownhillStructures(map, geometry) {
  if (!geometry?.downhill) {
    return { bridges: [], cabins: [], stands: [], flags: [], lake: null, finishPlaza: null };
  }
  const rng = mulberry32(hashString(`${map.id}-structures`));
  const hw = geometry.halfWidth || 86;
  const toWorld = (s, lateral = 0) => {
    const point = geometry.pointAt(s, lateral);
    return { x: point.x, y: point.y, z: point.z, heading: point.heading };
  };

  const bridges = [0.335, 0.555, 0.72, 0.845].map((s, index) => {
    const point = toWorld(s, 0);
    return {
      id: `${map.id}-bridge-${index}`,
      s,
      x: point.x,
      y: point.y,
      z: point.z,
      heading: point.heading,
      width: hw * 2 + 16,
      length: index === 2 ? 30 : 22,
    };
  });

  const cabinSpots = [
    { s: 0.085, lateral: -150, scale: 1.25 },
    { s: 0.26, lateral: 146, scale: 1.05 },
    { s: 0.31, lateral: -152, scale: 1.2 },
    { s: 0.4, lateral: 156, scale: 1.05 },
    { s: 0.45, lateral: -156, scale: 0.95 },
    { s: 0.87, lateral: 150, scale: 1.2 },
    { s: 0.92, lateral: -158, scale: 1.15 },
    { s: 0.965, lateral: 168, scale: 1.3 },
  ];
  const cabins = cabinSpots.map((spot, index) => {
    const point = geometry.pointAt(spot.s, spot.lateral);
    const ground = terrainHeightAt(map, point.x, point.z);
    return {
      id: `${map.id}-cabin-${index}`,
      x: point.x,
      y: point.y + 1,
      z: point.z,
      groundY: ground,
      heading: point.heading + (rng() - 0.5) * 0.5,
      scale: spot.scale,
      lit: true,
    };
  });

  // Grandstands flank the finish straight on both sides of the valley.
  const stands = [];
  for (const s of [0.935, 0.955, 0.97]) {
    for (const side of [-1, 1]) {
      const lateral = side * (hw + 28);
      const point = geometry.pointAt(s, lateral);
      stands.push({
        id: `${map.id}-stand-${s}-${side}`,
        x: point.x,
        y: point.y,
        z: point.z,
        heading: point.heading,
        side,
        length: 48,
        depth: 26,
        rows: 5,
      });
    }
  }

  const flags = [];
  const flagStart = geometry.startLineS ?? 0.06;
  for (const s of [flagStart, 0.9, 0.94, 0.965, 0.99]) {
    for (const side of [-1, 1]) {
      const point = geometry.pointAt(s, side * (hw + 12));
      flags.push({
        id: `${map.id}-flag-${s}-${side}`,
        x: point.x,
        y: point.y,
        z: point.z,
        heading: point.heading,
        color: side > 0 ? "#ff5a36" : "#38bdf8",
      });
    }
  }

  const lakePoint = toWorld(0.75, 0);
  const lake = {
    x: lakePoint.x,
    y: getElevationAtS(map, 0.75) - 8.5,
    z: lakePoint.z,
    width: 1080,
    depth: 880,
    heading: lakePoint.heading,
    shoreline: lakePoint.y,
  };

  const finishPoint = toWorld(Math.min(1, geometry.finishLineS + 0.018), 0);
  const finishPlaza = {
    x: finishPoint.x,
    y: finishPoint.y,
    z: finishPoint.z,
    heading: finishPoint.heading,
    radius: hw + 62,
  };

  return { bridges, cabins, stands, flags, lake, finishPlaza };
}

/** Deterministic snow/ember particle seed positions shared with the weather layer. */
export function snowField(count, seed = 1) {
  const rng = mulberry32(seed);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = (rng() - 0.5) * 700;
    data[i * 3 + 1] = rng() * 220;
    data[i * 3 + 2] = (rng() - 0.5) * 700;
  }
  return data;
}

export { TERRAIN_BASE, TAU };
