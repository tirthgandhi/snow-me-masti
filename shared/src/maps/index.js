// Map definitions and deterministic track geometry shared by the server and browser.
// Coordinates use a ground plane: x grows right, z grows toward the camera.
// Heights are periodic so every circuit closes cleanly.

const TRACK_SAMPLES = 260;
const RAW_SPLINE_STEPS = 20;
const GEOMETRY_CACHE = new Map();
const TAU = Math.PI * 2;

function zone(sStart, sEnd, type, extra = {}) {
  return Object.freeze({ sStart, sEnd, type, ...extra });
}

// Five-section point-to-point downhill route from the summit to the valley.
// `s` runs from 0 (top) to 1 (bottom) and never wraps during a run.
export const DOWNHILL_SECTIONS = Object.freeze([
  Object.freeze({
    id: "mountain-summit",
    name: "Mountain Summit",
    from: 0.06,
    to: 0.24,
    difficulty: "easy",
    surface: "packed",
    description: "A wide, gentle glacier plateau beneath the highest peaks. Learn the carve and build speed.",
  }),
  Object.freeze({
    id: "forest-descent",
    name: "Forest Descent",
    from: 0.24,
    to: 0.44,
    difficulty: "medium",
    surface: "fresh",
    description: "Narrower sweeping curves weave between snow-laden pines and rolling powder.",
  }),
  Object.freeze({
    id: "steep-mountain-pass",
    name: "Steep Mountain Pass",
    from: 0.44,
    to: 0.64,
    difficulty: "hard",
    surface: "ice",
    description: "Steep chutes, sharp switchbacks, loose rock and glazed ice demand early, precise turns.",
  }),
  Object.freeze({
    id: "frozen-valley",
    name: "Frozen Valley",
    from: 0.64,
    to: 0.86,
    difficulty: "expert",
    surface: "ice",
    description: "A frozen lake crossing of glassy ice, wooden bridges, jumps and technical obstacles.",
  }),
  Object.freeze({
    id: "mountain-finish",
    name: "Mountain Finish",
    from: 0.86,
    to: 0.975,
    difficulty: "hard",
    surface: "packed",
    description: "A fast, wide valley descent into a lantern-lit finish stadium with a cinematic run-out.",
  }),
]);

export const MAPS = Object.freeze([
  Object.freeze({
    id: "summit-to-valley-descent",
    name: "Summit to Valley Descent",
    tagline: "One epic downhill run through five connected mountain worlds — from the summit to the valley finish.",
    difficulty: "expert",
    route: "downhill",
    laps: 1,
    halfWidth: 86,
    envType: "downhill",
    startLineS: 0.06,
    finishLineS: 0.975,
    checkpoints: Object.freeze([0.24, 0.44, 0.64, 0.86]),
    sections: DOWNHILL_SECTIONS,
    points: [
      [0, -1780],
      [20, -1620],
      [110, -1470],
      [280, -1350],
      [390, -1200],
      [300, -1040],
      [40, -960],
      [-260, -900],
      [-360, -740],
      [-180, -620],
      [120, -560],
      [320, -420],
      [220, -270],
      [-60, -200],
      [-350, -120],
      [-430, 60],
      [-250, 200],
      [60, 220],
      [330, 330],
      [430, 540],
      [220, 690],
      [-150, 750],
      [-420, 900],
      [-260, 1080],
      [90, 1130],
      [370, 1230],
      [480, 1420],
      [300, 1580],
      [20, 1650],
      [-230, 1740],
      [-120, 1860],
    ],
    obstacles: [
      // Forest Descent — medium edge obstacles
      { s: 0.27, offset: 46, radius: 17, kind: "pine" },
      { s: 0.31, offset: -44, radius: 16, kind: "pine" },
      { s: 0.36, offset: 42, radius: 17, kind: "rock" },
      { s: 0.4, offset: -40, radius: 16, kind: "pine" },
      // Steep Mountain Pass — sharp rocks and ice
      { s: 0.48, offset: 38, radius: 17, kind: "rock" },
      { s: 0.53, offset: -36, radius: 17, kind: "ice" },
      { s: 0.58, offset: 34, radius: 18, kind: "rock" },
      { s: 0.62, offset: -34, radius: 17, kind: "ice" },
      // Frozen Valley — obstacles on ice, jump lines stay open
      { s: 0.68, offset: 40, radius: 17, kind: "ice" },
      { s: 0.74, offset: -42, radius: 18, kind: "rock" },
      { s: 0.81, offset: 38, radius: 17, kind: "ice" },
      // Mountain Finish — sparse scenic markers
      { s: 0.9, offset: -38, radius: 17, kind: "pine" },
    ],
    boostPads: [
      { s: 0.1, offset: 0 },
      { s: 0.35, offset: 18 },
      { s: 0.56, offset: -14 },
      { s: 0.71, offset: 0 },
      { s: 0.88, offset: 16 },
    ],
    ramps: [
      { s: 0.3, offset: 0, power: 0.85 },
      { s: 0.5, offset: -10, power: 0.95 },
      { s: 0.67, offset: 0, power: 1.0 },
      { s: 0.78, offset: 12, power: 1.05 },
      { s: 0.9, offset: -8, power: 0.9 },
    ],
    defaultSurface: "packed",
    surfaceZones: [
      zone(0.24, 0.34, "fresh"),
      zone(0.34, 0.44, "packed"),
      zone(0.47, 0.52, "ice"),
      zone(0.56, 0.6, "rough"),
      zone(0.69, 0.72, "packed"),
      zone(0.79, 0.82, "packed"),
      zone(0.64, 0.86, "ice"),
    ],
    elevation: { descent: true, startY: 34, endY: -30, rollAmplitude: 3.4, rollFreq: 3, phase: 0.2 },
    weather: { type: "snowfall", label: "Crisp mountain afternoon", timeOfDay: "Golden afternoon", snowfall: 0.5, fogDensity: 0.00062, wind: 0.22, windDir: 0.8, clouds: true, aurora: false, night: false },
    sky: { top: "#061f46", horizon: "#9fd8ff", sun: "#fff0d4", ambient: "#a8d2ff", fog: "#cbe7ff", sunDir: [0.48, 0.58, 0.5] },
    theme: {
      ground: "#e4f0ff",
      groundAlt: "#bcd6f2",
      surface: "#f6fbff",
      edge: "#7aa4df",
      accent: "#38bdf8",
      tree: "#1f5c50",
      decor: ["pine", "pine", "rock", "crystal", "ice"],
      snowfall: 0.5,
      overlay: "rgba(10, 36, 82, 0.1)",
    },
  }),
  Object.freeze({
    id: "alpine-mountain-rush",
    name: "Alpine Mountain Rush",
    tagline: "Charge down broad glacier slopes beneath towering peaks.",
    difficulty: "easy",
    laps: 3,
    halfWidth: 88,
    envType: "mountain",
    points: [[-560, -340], [-160, -400], [240, -330], [560, -190], [760, 40], [690, 290], [410, 400], [150, 280], [-20, 90], [-230, 250], [-500, 370], [-730, 220], [-750, -100]],
    obstacles: [
      { s: 0.11, offset: 30, radius: 22, kind: "rock" },
      { s: 0.29, offset: -32, radius: 21, kind: "pine" },
      { s: 0.51, offset: 28, radius: 22, kind: "rock" },
      { s: 0.66, offset: -26, radius: 20, kind: "pine" },
      { s: 0.86, offset: 32, radius: 22, kind: "rock" },
    ],
    boostPads: [
      { s: 0.04, offset: -20 },
      { s: 0.43, offset: 20 },
      { s: 0.74, offset: -16 },
    ],
    ramps: [
      { s: 0.2, offset: 0, power: 1 },
      { s: 0.56, offset: -14, power: 0.9 },
      { s: 0.81, offset: 14, power: 1.1 },
    ],
    defaultSurface: "packed",
    surfaceZones: [
      zone(0.34, 0.4, "ice"),
      zone(0.68, 0.74, "fresh"),
    ],
    elevation: { base: 14, amplitude: 27, freq: 2, phase: 0.16, phase2: 0.06 },
    weather: { type: "snowfall", label: "Crisp alpine daylight", timeOfDay: "Midday", snowfall: 0.45, fogDensity: 0.00055, wind: 0.25, windDir: 0.7, clouds: true, aurora: false, night: false },
    sky: { top: "#0a2a55", horizon: "#8ed0ff", sun: "#fff1d6", ambient: "#9bc8ff", fog: "#bbdcff", sunDir: [0.55, 0.72, 0.42] },
    theme: {
      ground: "#dbe9fb",
      groundAlt: "#c5d8f4",
      surface: "#f4f9ff",
      edge: "#84a9e6",
      accent: "#3b82f6",
      tree: "#2f5d8f",
      decor: ["rock", "pine", "pine", "crystal"],
      snowfall: 0.45,
      overlay: "rgba(20, 48, 110, 0.08)",
    },
  }),
  Object.freeze({
    id: "frozen-lake-challenge",
    name: "Frozen Lake Challenge",
    tagline: "Flat-out slides across a mirror of black ice ringed by snowy shores.",
    difficulty: "medium",
    laps: 3,
    halfWidth: 100,
    envType: "lake",
    points: [[-740, -80], [-560, -300], [-200, -380], [140, -300], [430, -370], [730, -260], [810, -20], [700, 240], [380, 350], [40, 290], [-250, 350], [-590, 300], [-780, 120]],
    obstacles: [
      { s: 0.12, offset: -38, radius: 20, kind: "ice" },
      { s: 0.34, offset: 36, radius: 21, kind: "rock" },
      { s: 0.56, offset: -34, radius: 20, kind: "ice" },
      { s: 0.78, offset: 38, radius: 20, kind: "rock" },
    ],
    boostPads: [
      { s: 0.02, offset: 10 },
      { s: 0.41, offset: -24 },
      { s: 0.69, offset: 26 },
    ],
    ramps: [
      { s: 0.22, offset: 12, power: 0.95 },
      { s: 0.6, offset: -12, power: 1 },
    ],
    defaultSurface: "packed",
    surfaceZones: [
      zone(0.06, 0.36, "ice"),
      zone(0.44, 0.82, "ice"),
    ],
    elevation: { base: 7, amplitude: 10, freq: 2, phase: 0.2, phase2: 0.1 },
    weather: { type: "clear", label: "Glittering clear sky", timeOfDay: "Bright afternoon", snowfall: 0.18, fogDensity: 0.00042, wind: 0.16, windDir: 2.1, clouds: true, aurora: false, night: false },
    sky: { top: "#123f73", horizon: "#b7e7ff", sun: "#fff7e6", ambient: "#b7ddff", fog: "#d4efff", sunDir: [0.38, 0.8, 0.46] },
    theme: {
      ground: "#d6ecfb",
      groundAlt: "#b9dff6",
      surface: "#cdeeff",
      edge: "#78c2ee",
      accent: "#0284c7",
      tree: "#3b82c4",
      decor: ["ice", "rock", "pine", "ice"],
      snowfall: 0.2,
      overlay: "rgba(12, 74, 124, 0.08)",
    },
  }),
  Object.freeze({
    id: "snow-forest-adventure",
    name: "Snow Forest Adventure",
    tagline: "Sweeping powder runs through glowing pines and hidden village lights.",
    difficulty: "hard",
    laps: 3,
    halfWidth: 106,
    envType: "forest",
    points: [[-420, -330], [60, -410], [500, -320], [720, -60], [600, 260], [250, 380], [-100, 300], [-300, 150], [-560, 260], [-760, 40], [-700, -220]],
    obstacles: [
      { s: 0.14, offset: 36, radius: 20, kind: "pine" },
      { s: 0.37, offset: -40, radius: 19, kind: "pine" },
      { s: 0.57, offset: 34, radius: 21, kind: "rock" },
      { s: 0.81, offset: -34, radius: 20, kind: "pine" },
      { s: 0.93, offset: 32, radius: 19, kind: "snowman" },
    ],
    boostPads: [
      { s: 0.06, offset: -24 },
      { s: 0.49, offset: 22 },
      { s: 0.73, offset: -18 },
    ],
    ramps: [
      { s: 0.3, offset: 0, power: 1 },
      { s: 0.64, offset: 10, power: 0.9 },
    ],
    defaultSurface: "fresh",
    surfaceZones: [
      zone(0.18, 0.27, "packed"),
      zone(0.74, 0.8, "ice"),
    ],
    elevation: { base: 10, amplitude: 17, freq: 2, phase: 0.42, phase2: 0.14 },
    weather: { type: "snowfall", label: "Soft evening snowfall", timeOfDay: "Golden hour", snowfall: 0.72, fogDensity: 0.00085, wind: 0.22, windDir: 1.4, clouds: true, aurora: false, night: false },
    sky: { top: "#173b5c", horizon: "#f6c4b8", sun: "#ffd9c2", ambient: "#b4d3ef", fog: "#d5e8f4", sunDir: [-0.5, 0.56, 0.3] },
    theme: {
      ground: "#d7efe4",
      groundAlt: "#bfe3d4",
      surface: "#f9fdff",
      edge: "#8fcdb4",
      accent: "#1f9d76",
      tree: "#1f7a5c",
      decor: ["pine", "pine", "bush", "rock"],
      snowfall: 0.72,
      overlay: "rgba(8, 47, 46, 0.1)",
    },
  }),
  Object.freeze({
    id: "ice-cave-extreme",
    name: "Ice Cave Extreme",
    tagline: "Thread a narrow crystal cavern of blue ice, glowing arches and blind bends.",
    difficulty: "hard",
    laps: 3,
    halfWidth: 74,
    envType: "cave",
    points: [[-760, -300], [-440, -400], [-170, -300], [-20, -110], [180, -260], [450, -380], [740, -280], [800, -20], [650, 200], [420, 140], [300, 330], [60, 400], [-160, 280], [-340, 120], [-560, 260], [-780, 160], [-830, -80]],
    obstacles: [
      { s: 0.08, offset: 24, radius: 19, kind: "crystal" },
      { s: 0.21, offset: -24, radius: 18, kind: "rock" },
      { s: 0.36, offset: 25, radius: 19, kind: "crystal" },
      { s: 0.52, offset: -24, radius: 19, kind: "rock" },
      { s: 0.67, offset: 23, radius: 18, kind: "crystal" },
      { s: 0.86, offset: -25, radius: 19, kind: "rock" },
    ],
    boostPads: [
      { s: 0.02, offset: 10 },
      { s: 0.43, offset: -14 },
      { s: 0.76, offset: 14 },
    ],
    ramps: [
      { s: 0.14, offset: 0, power: 1.05 },
      { s: 0.48, offset: -8, power: 0.95 },
      { s: 0.79, offset: 8, power: 1.1 },
    ],
    defaultSurface: "ice",
    surfaceZones: [
      zone(0.28, 0.35, "packed"),
      zone(0.58, 0.66, "rough"),
    ],
    elevation: { base: 5, amplitude: 23, freq: 3, phase: 0.2, phase2: 0.08 },
    weather: { type: "cave", label: "Glowing crystal cavern", timeOfDay: "Polar night", snowfall: 0.08, fogDensity: 0.0015, wind: 0.12, windDir: 0.2, clouds: false, aurora: true, night: true },
    sky: { top: "#030b1d", horizon: "#0b3a63", sun: "#67e8f9", ambient: "#3b6ea8", fog: "#0a1d3b", sunDir: [0.2, 0.9, 0.25] },
    theme: {
      ground: "#163a66",
      groundAlt: "#0f2a4f",
      surface: "#8fe1ff",
      edge: "#4aa8dc",
      accent: "#67e8f9",
      tree: "#2a6090",
      decor: ["crystal", "crystal", "rock", "ice"],
      snowfall: 0.12,
      overlay: "rgba(3, 15, 40, 0.2)",
    },
  }),
  Object.freeze({
    id: "arctic-blizzard-track",
    name: "Arctic Blizzard Extreme",
    tagline: "A long, howling storm circuit for fearless skaters chasing the aurora.",
    difficulty: "hard",
    laps: 3,
    halfWidth: 82,
    envType: "blizzard",
    points: [[-700, -340], [-320, -390], [20, -300], [200, -90], [430, -250], [730, -290], [840, -40], [760, 220], [520, 340], [300, 220], [120, 360], [-180, 400], [-440, 260], [-600, 60], [-800, 40], [-840, -180]],
    obstacles: [
      { s: 0.07, offset: -27, radius: 19, kind: "ice" },
      { s: 0.2, offset: 26, radius: 20, kind: "pine" },
      { s: 0.35, offset: -27, radius: 19, kind: "rock" },
      { s: 0.5, offset: 26, radius: 19, kind: "ice" },
      { s: 0.65, offset: -26, radius: 20, kind: "pine" },
      { s: 0.82, offset: 27, radius: 19, kind: "rock" },
    ],
    boostPads: [
      { s: 0.03, offset: 12 },
      { s: 0.28, offset: -16 },
      { s: 0.58, offset: 16 },
      { s: 0.77, offset: -14 },
    ],
    ramps: [
      { s: 0.18, offset: 0, power: 1 },
      { s: 0.44, offset: 10, power: 0.95 },
      { s: 0.71, offset: -10, power: 1.1 },
    ],
    defaultSurface: "fresh",
    surfaceZones: [
      zone(0.29, 0.36, "ice"),
      zone(0.56, 0.68, "rough"),
    ],
    elevation: { base: 8, amplitude: 29, freq: 2, phase: 0.3, phase2: 0.12 },
    weather: { type: "blizzard", label: "Aurora blizzard", timeOfDay: "Aurora night", snowfall: 1, fogDensity: 0.0021, wind: 0.95, windDir: 0.9, clouds: true, aurora: true, night: true },
    sky: { top: "#030a1f", horizon: "#153b6e", sun: "#9ad8ff", ambient: "#4f7fc0", fog: "#1b3a61", sunDir: [-0.25, 0.72, 0.5] },
    theme: {
      ground: "#c4d2ea",
      groundAlt: "#a9bde0",
      surface: "#e5efff",
      edge: "#8aa5d6",
      accent: "#4f8ff7",
      tree: "#274573",
      decor: ["pine", "rock", "ice", "pine", "crystal"],
      snowfall: 1,
      overlay: "rgba(8, 22, 56, 0.2)",
    },
  }),
]);

export const MAP_BY_ID = Object.freeze(Object.fromEntries(MAPS.map((map) => [map.id, map])));
export const DEFAULT_MAP_ID = MAPS[0].id;

// The four headline trails shown on the landing map cards. The downhill
// descent and Ice Cave Extreme remain selectable in the full map picker.
export const FEATURED_MAP_IDS = Object.freeze([
  "summit-to-valley-descent",
  "alpine-mountain-rush",
  "frozen-lake-challenge",
  "snow-forest-adventure",
]);
export const FEATURED_MAPS = Object.freeze(
  FEATURED_MAP_IDS.map((id) => MAP_BY_ID[id]).filter(Boolean),
);

export function getMapById(mapId) {
  return MAP_BY_ID[mapId] || null;
}

function resolveMap(mapOrId) {
  return typeof mapOrId === "string" ? getMapById(mapOrId) : mapOrId;
}

/** True for point-to-point downhill routes (no lap wrap). */
export function isDownhillMap(mapOrId) {
  const map = resolveMap(mapOrId);
  return Boolean(map && map.route === "downhill");
}

/** Elevation profile: periodic circuits or a one-way summit-to-valley descent. */
export function getElevationAtS(mapOrId, rawS) {
  const map = resolveMap(mapOrId);
  if (!map) return 0;
  const elevation = map.elevation || { base: 0, amplitude: 0, freq: 1, phase: 0 };
  if (elevation.descent || map.route === "downhill") {
    const s = Math.min(1, Math.max(0, Number(rawS) || 0));
    const startY = Number.isFinite(elevation.startY) ? elevation.startY : 30;
    const endY = Number.isFinite(elevation.endY) ? elevation.endY : -24;
    // Smooth monotonic descent with gentle rollers that fade at both ends.
    const eased = s * s * (3 - 2 * s) * 0.35 + s * 0.65;
    const base = startY + (endY - startY) * eased;
    const rollAmp = Number.isFinite(elevation.rollAmplitude) ? elevation.rollAmplitude : 0;
    const rollFreq = Math.max(1, Math.round(elevation.rollFreq || 2));
    const envelope = Math.sin(Math.PI * s);
    const roll = Math.sin(TAU * (rollFreq * s + (elevation.phase || 0))) * rollAmp * envelope;
    return base + roll;
  }
  const s = ((rawS % 1) + 1) % 1;
  const freq = Math.max(1, Math.round(elevation.freq || 1));
  const phase = elevation.phase || 0;
  const phase2 = Number.isFinite(elevation.phase2) ? elevation.phase2 : phase + 0.27;
  const wave = Math.sin(TAU * (freq * s + phase)) * 0.62
    + Math.sin(TAU * ((freq + 1) * s + phase2)) * 0.38;
  return (elevation.base || 0) + (elevation.amplitude || 0) * wave;
}

export function getSlopeAtS(mapOrId, rawS) {
  const map = resolveMap(mapOrId);
  if (!map) return 0;
  const geometry = GEOMETRY_CACHE.get(map.id);
  const length = geometry?.length || 5000;
  const ds = 0.002;
  return (getElevationAtS(map, rawS + ds) - getElevationAtS(map, rawS - ds)) / (ds * 2 * length);
}

/** Which surface covers fraction `s` on the track. */
export function getSurfaceAtS(mapOrId, rawS, distance = 0) {
  const map = resolveMap(mapOrId);
  if (!map) return "packed";
  if (distance > (map.halfWidth || 0) + 2) return "off";
  const s = map.route === "downhill"
    ? Math.min(1, Math.max(0, Number(rawS) || 0))
    : ((rawS % 1) + 1) % 1;
  for (const surfaceZone of map.surfaceZones || []) {
    const { sStart, sEnd, type } = surfaceZone;
    const inside = sStart <= sEnd
      ? s >= sStart && s < sEnd
      : s >= sStart || s < sEnd;
    if (inside) return type;
  }
  return map.defaultSurface || "packed";
}

function catmullRomClosed(points, stepsPerSegment) {
  const n = points.length;
  const result = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let step = 0; step < stepsPerSegment; step += 1) {
      const t = step / stepsPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      result.push({ x, z });
    }
  }
  return result;
}

function catmullRomOpen(points, stepsPerSegment) {
  const n = points.length;
  const result = [];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let step = 0; step < stepsPerSegment; step += 1) {
      const t = step / stepsPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      result.push({ x, z });
    }
  }
  result.push({ x: points[n - 1][0], z: points[n - 1][1] });
  return result;
}

function resampleOpen(polyline, count) {
  const n = polyline.length;
  const cumulative = new Array(n).fill(0);
  for (let i = 1; i < n; i += 1) {
    cumulative[i] = cumulative[i - 1] + Math.hypot(polyline[i].x - polyline[i - 1].x, polyline[i].z - polyline[i - 1].z);
  }
  const total = cumulative[n - 1];
  const result = [];
  let segment = 0;
  for (let k = 0; k < count; k += 1) {
    const target = (k / (count - 1)) * total;
    while (segment < n - 2 && cumulative[segment + 1] < target) segment += 1;
    const a = polyline[segment];
    const b = polyline[segment + 1];
    const segLength = cumulative[segment + 1] - cumulative[segment] || 1;
    const t = Math.min(1, Math.max(0, (target - cumulative[segment]) / segLength));
    result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return { points: result, length: total };
}

function resampleClosed(polyline, count) {
  const n = polyline.length;
  const cumulative = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i += 1) {
    const a = polyline[i];
    const b = polyline[(i + 1) % n];
    cumulative[i + 1] = cumulative[i] + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const total = cumulative[n];
  const result = [];
  let segment = 0;
  for (let k = 0; k < count; k += 1) {
    const target = (k / count) * total;
    while (segment < n - 1 && cumulative[segment + 1] < target) segment += 1;
    const a = polyline[segment];
    const b = polyline[(segment + 1) % n];
    const segLength = cumulative[segment + 1] - cumulative[segment] || 1;
    const t = (target - cumulative[segment]) / segLength;
    result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return { points: result, length: total };
}

function buildGeometry(map) {
  const downhill = map.route === "downhill";
  const sampleTotal = downhill ? TRACK_SAMPLES + 60 : TRACK_SAMPLES;
  const raw = downhill
    ? catmullRomOpen(map.points, RAW_SPLINE_STEPS)
    : catmullRomClosed(map.points, RAW_SPLINE_STEPS);
  const { points, length } = downhill
    ? resampleOpen(raw, sampleTotal)
    : resampleClosed(raw, TRACK_SAMPLES);
  const count = points.length;
  const samples = points.map((point, index) => {
    const prev = points[downhill ? Math.max(0, index - 1) : (index - 1 + count) % count];
    const next = points[downhill ? Math.min(count - 1, index + 1) : (index + 1) % count];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const mag = Math.hypot(tx, tz) || 1;
    const nx = tx / mag;
    const nz = tz / mag;
    const s = downhill ? index / (count - 1) : index / count;
    const ds = 0.002;
    const slope = (getElevationAtS(map, s + ds) - getElevationAtS(map, s - ds)) / (ds * 2 * length);
    return {
      x: point.x,
      z: point.z,
      y: getElevationAtS(map, s),
      slope,
      surface: getSurfaceAtS(map, s, 0),
      tangentX: nx,
      tangentZ: nz,
      normalX: -nz,
      normalZ: nx,
      heading: Math.atan2(nz, nx),
      s,
    };
  });

  const margin = map.halfWidth + 24;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const sample of samples) {
    minX = Math.min(minX, sample.x - margin);
    maxX = Math.max(maxX, sample.x + margin);
    minZ = Math.min(minZ, sample.z - margin);
    maxZ = Math.max(maxZ, sample.z + margin);
    minY = Math.min(minY, sample.y);
    maxY = Math.max(maxY, sample.y);
  }

  const pointAt = (s, lateral = 0) => {
    let index;
    let nextIndex;
    let t;
    if (downhill) {
      const clamped = Math.min(1, Math.max(0, s));
      const exact = clamped * (count - 1);
      index = Math.min(count - 1, Math.floor(exact));
      nextIndex = Math.min(count - 1, index + 1);
      t = exact - Math.floor(exact);
    } else {
      const wrapped = ((s % 1) + 1) % 1;
      const exact = wrapped * count;
      index = Math.floor(exact) % count;
      nextIndex = (index + 1) % count;
      t = exact - Math.floor(exact);
    }
    const a = samples[index];
    const b = samples[nextIndex];
    const y = a.y + (b.y - a.y) * t;
    return {
      x: a.x + (b.x - a.x) * t + (a.normalX + (b.normalX - a.normalX) * t) * lateral,
      z: a.z + (b.z - a.z) * t + (a.normalZ + (b.normalZ - a.normalZ) * t) * lateral,
      y: y + Math.abs(lateral) * 0.02,
      slope: a.slope + (b.slope - a.slope) * t,
      heading: Math.atan2(
        a.tangentZ + (b.tangentZ - a.tangentZ) * t,
        a.tangentX + (b.tangentX - a.tangentX) * t,
      ),
      tangentX: a.tangentX + (b.tangentX - a.tangentX) * t,
      tangentZ: a.tangentZ + (b.tangentZ - a.tangentZ) * t,
      normalX: a.normalX + (b.normalX - a.normalX) * t,
      normalZ: a.normalZ + (b.normalZ - a.normalZ) * t,
    };
  };

  const obstacles = map.obstacles.map((obstacle, index) => {
    const point = pointAt(obstacle.s, obstacle.offset);
    return { ...obstacle, id: `${map.id}-obstacle-${index}`, x: point.x, z: point.z, y: point.y };
  });

  const boostPads = map.boostPads.map((pad, index) => {
    const point = pointAt(pad.s, pad.offset);
    return { ...pad, id: `${map.id}-boost-${index}`, x: point.x, z: point.z, y: point.y, radius: 27, heading: point.heading };
  });

  const ramps = (map.ramps || []).map((ramp, index) => {
    const point = pointAt(ramp.s, ramp.offset || 0);
    return {
      ...ramp,
      id: `${map.id}-ramp-${index}`,
      x: point.x,
      z: point.z,
      y: point.y,
      heading: point.heading,
      radius: 36,
      power: ramp.power || 1,
    };
  });

  const weather = map.weather || {};
  const windDir = Number.isFinite(weather.windDir) ? weather.windDir : 0;
  const windStrength = Number.isFinite(weather.wind) ? weather.wind : 0;
  const wind = {
    x: Math.cos(windDir) * windStrength,
    z: Math.sin(windDir) * windStrength,
    strength: windStrength,
  };

  const geometry = {
    mapId: map.id,
    downhill,
    route: downhill ? "downhill" : "circuit",
    startLineS: downhill ? (map.startLineS ?? 0.06) : 0,
    finishLineS: downhill ? (map.finishLineS ?? 0.975) : 1,
    checkpoints: downhill
      ? (map.checkpoints ? [...map.checkpoints] : [0.24, 0.44, 0.64, 0.86])
      : [0.25, 0.5, 0.75],
    sections: map.sections || null,
    weather,
    sky: map.sky,
    theme: map.theme,
    wind,
    samples,
    sampleCount: count,
    length,
    halfWidth: map.halfWidth,
    bounds: { minX, maxX, minZ, maxZ, minY, maxY },
    center: { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 },
    pointAt,
    heightAtS: (s) => getElevationAtS(map, s),
    slopeAtS: (s) => (getElevationAtS(map, s + 0.002) - getElevationAtS(map, s - 0.002)) / (0.004 * length),
    surfaceAt: (s, distance = 0) => getSurfaceAtS(map, s, distance),
    obstacles,
    boostPads,
    ramps,
    // Ground elevation under any world position (nearest centerline sample).
    heightAt: (x, z) => nearestTrackSample(geometry, x, z).y,
  };
  return geometry;
}

export function getTrackGeometry(mapIdOrMap) {
  const map = resolveMap(mapIdOrMap);
  if (!map) throw new Error(`Unknown map: ${mapIdOrMap}`);
  if (!GEOMETRY_CACHE.has(map.id)) {
    GEOMETRY_CACHE.set(map.id, buildGeometry(map));
  }
  return GEOMETRY_CACHE.get(map.id);
}

export function wrap01(value) {
  return ((value % 1) + 1) % 1;
}

export function wrapAngle(angle) {
  let wrapped = angle;
  while (wrapped > Math.PI) wrapped -= Math.PI * 2;
  while (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}

// Returns the nearest centerline sample. A full scan is cheap for <= 10 racers at 30 Hz.
export function nearestTrackSample(geometry, x, z) {
  let bestIndex = 0;
  let bestDistanceSq = Infinity;
  const { samples, sampleCount } = geometry;
  for (let i = 0; i < sampleCount; i += 1) {
    const dx = samples[i].x - x;
    const dz = samples[i].z - z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq;
      bestIndex = i;
    }
  }
  return {
    index: bestIndex,
    s: geometry.downhill
      ? bestIndex / Math.max(1, sampleCount - 1)
      : bestIndex / sampleCount,
    distance: Math.sqrt(bestDistanceSq),
    y: samples[bestIndex].y,
  };
}

// Circuit: grid sits just behind the start/finish line so the first crossing opens the lap.
// Downhill: grid lines up behind the summit start line and races forward to the valley finish.
export function buildStartingGrid(geometry, count) {
  const grid = [];
  const downhill = Boolean(geometry.downhill);
  for (let i = 0; i < count; i += 1) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const s = downhill
      ? (geometry.startLineS ?? 0.06) - 0.008 - row * 0.009
      : wrap01(0.982 - row * 0.014);
    const lateral = side * Math.min(downhill ? 24 : 30, geometry.halfWidth * (downhill ? 0.24 : 0.28));
    const point = geometry.pointAt(s, lateral);
    grid.push({
      x: point.x,
      z: point.z,
      y: downhill ? point.y : 0,
      heading: point.heading,
      s: wrap01(s),
    });
  }
  return grid;
}
