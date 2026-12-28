// Procedural PBR texture library for SNOW ME MASTI.
//
// All maps are generated locally on offscreen canvases (no network assets) as
// seamless albedo + tangent-space normal + packed ORM (AO / roughness /
// metalness) + optional emissive maps. Textures are cached per material and
// repeat configuration so every prop sharing a material reuses the same GPU
// upload.

import * as THREE from "three";

const TAU = Math.PI * 2;

function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Seamless value noise sampled in tile space (u, v are wrapped by period). */
function tileNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const x0 = ((ix % period) + period) % period;
  const y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Seamless fractal Brownian motion built from tileable value noise octaves. */
function tileFbm(u, v, period, octaves, seed, gain = 0.5) {
  let amplitude = 0.5;
  let total = 0;
  let norm = 0;
  let p = period;
  for (let i = 0; i < octaves; i += 1) {
    total += tileNoise(u, v, p, seed + i * 131) * amplitude;
    norm += amplitude;
    amplitude *= gain;
    p *= 2;
  }
  return total / norm;
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function putPixel(data, index, r, g, b, a = 1) {
  data[index] = Math.round(clamp01(r) * 255);
  data[index + 1] = Math.round(clamp01(g) * 255);
  data[index + 2] = Math.round(clamp01(b) * 255);
  data[index + 3] = Math.round(clamp01(a) * 255);
}

function makeCanvas(size) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

function canvasTexture(canvas, { colorSpace = THREE.NoColorSpace, repeatX = 1, repeatY = 1, anisotropy = 4 } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = colorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function buildNormalCanvas(height, size, strength) {
  const made = makeCanvas(size);
  if (!made) return null;
  const { canvas, ctx } = made;
  const image = ctx.createImageData(size, size);
  const data = image.data;
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const nx = -dx / len;
      const ny = -dy / len;
      const nz = 1 / len;
      const i = (y * size + x) * 4;
      data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Generates one PBR material's textures. Callbacks receive (u, v, pixelIndex)
 * and return scalar/color values. ORM packs AO (R), roughness (G), metalness
 * (B) into one texture to cut texture bandwidth and material samplers.
 */
function buildSet(kind, size, sampler) {
  const albedoMade = makeCanvas(size);
  const ormMade = makeCanvas(size);
  if (!albedoMade || !ormMade) return null;

  const albedoImage = albedoMade.ctx.createImageData(size, size);
  const ormImage = ormMade.ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  let emissiveImage = null;

  const aData = albedoImage.data;
  const oData = ormImage.data;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const i = idx * 4;
      const sample = sampler(u, v, idx, x, y);
      putPixel(aData, i, sample.r, sample.g, sample.b, 1);
      putPixel(oData, i, sample.ao, sample.rough, sample.metal, 1);
      height[idx] = sample.height;
      if (sample.emissive) {
        if (!emissiveImage) emissiveImage = ormMade.ctx.createImageData(size, size);
        putPixel(emissiveImage.data, i, sample.emissive[0], sample.emissive[1], sample.emissive[2], 1);
      }
    }
  }

  albedoMade.ctx.putImageData(albedoImage, 0, 0);
  ormMade.ctx.putImageData(ormImage, 0, 0);
  const normalCanvas = buildNormalCanvas(height, size, sampler.normalStrength ?? 2.4);

  let emissiveCanvas = null;
  if (emissiveImage) {
    const made = makeCanvas(size);
    if (made) {
      made.ctx.putImageData(emissiveImage, 0, 0);
      emissiveCanvas = made.canvas;
    }
  }

  return {
    kind,
    map: canvasTexture(albedoMade.canvas, { colorSpace: THREE.SRGBColorSpace }),
    normalMap: normalCanvas ? canvasTexture(normalCanvas) : null,
    ormMap: canvasTexture(ormMade.canvas),
    emissiveMap: emissiveCanvas ? canvasTexture(emissiveCanvas, { colorSpace: THREE.SRGBColorSpace }) : null,
  };
}

// ---------- Material samplers ----------

function snowSampler(u, v, _idx, x, y) {
  const broad = tileFbm(u, v, 4, 4, 11, 0.55);
  const drift = tileFbm(u + 0.13, v + 0.27, 6, 3, 57, 0.5);
  const grain = tileFbm(u * 3, v * 3, 24, 2, 93, 0.5);
  const sparkleSeed = hash2(x, y, 404);
  const sparkle = sparkleSeed > 0.986 ? 1 : 0;
  const shade = mix(0.86, 1.0, broad * 0.72 + drift * 0.28);
  const blue = 0.94 + broad * 0.06;
  const r = clamp01(shade * 0.94 + sparkle * 0.08);
  const g = clamp01(shade * 0.965 + sparkle * 0.06);
  const b = clamp01(shade * blue + sparkle * 0.04);
  const h = broad * 0.55 + drift * 0.3 + grain * 0.15;
  return {
    r, g, b,
    ao: clamp01(0.82 + drift * 0.18),
    rough: clamp01(0.52 + drift * 0.28 - sparkle * 0.35),
    metal: 0.02,
    height: h,
  };
}
snowSampler.normalStrength = 2.2;

function iceSampler(u, v, _idx, x, y) {
  const broad = tileFbm(u, v, 3, 4, 201, 0.52);
  const frost = tileFbm(u + 0.4, v + 0.1, 12, 3, 233, 0.55);
  // Crack network via ridged noise on two rotated domains.
  const ridgeA = Math.abs(tileFbm(u * 0.8 + v * 0.2, v * 0.8 - u * 0.2, 6, 3, 277, 0.5) - 0.5);
  const ridgeB = Math.abs(tileFbm(u * 0.7 - v * 0.3, v * 0.7 + u * 0.3, 4, 3, 311, 0.5) - 0.5);
  const crack = Math.max(0, 1 - Math.min(ridgeA, ridgeB) * 26);
  const glint = hash2(x, y, 702) > 0.992 ? 1 : 0;
  const base = mix(0.58, 0.86, broad * 0.6 + frost * 0.4);
  const r = clamp01(mix(0.48, 0.78, base) + crack * 0.22 + glint * 0.1);
  const g = clamp01(mix(0.72, 0.94, base) + crack * 0.22 + glint * 0.1);
  const b = clamp01(mix(0.84, 1.0, base) + crack * 0.16 + glint * 0.08);
  return {
    r, g, b,
    ao: clamp01(0.9 + frost * 0.1),
    rough: clamp01(0.05 + frost * 0.22 + crack * 0.25),
    metal: 0.08,
    height: frost * 0.35 - crack * 0.5 + broad * 0.2,
  };
}
iceSampler.normalStrength = 1.8;

function rockSampler(u, v) {
  const broad = tileFbm(u, v, 4, 5, 331, 0.56);
  const detail = tileFbm(u * 1.7, v * 1.7, 9, 3, 373, 0.55);
  const strata = Math.sin((v + broad * 0.18) * TAU * 6) * 0.5 + 0.5;
  const cool = mix(0.32, 0.54, broad * 0.65 + strata * 0.2 + detail * 0.15);
  const r = cool * 0.96;
  const g = cool * 1.0;
  const b = cool * 1.1 + 0.025;
  return {
    r, g, b,
    ao: clamp01(0.66 + broad * 0.34),
    rough: clamp01(0.76 + detail * 0.2),
    metal: 0.02,
    height: broad * 0.55 + detail * 0.3 + strata * 0.15,
  };
}
rockSampler.normalStrength = 4.4;

function woodSampler(u, v) {
  const plank = Math.floor(v * 5);
  const plankU = (u + (plank % 2) * 0.37) % 1;
  const grain = tileFbm(u * 0.6 + plank * 0.17, v * 2.2, 8, 4, 431 + plank * 19, 0.55);
  const fibers = tileNoise(u * 2.4, v * 20, 26, 521 + plank * 7);
  const seam = Math.min(1, Math.min((v * 5) % 1, 1 - ((v * 5) % 1)) * 14);
  const knot = Math.max(0, 1 - Math.hypot((plankU - 0.24) * 2.8, (v * 5 - Math.floor(v * 5) - 0.5) * 3) * 5);
  const tone = mix(0.62, 1.0, grain * 0.7 + fibers * 0.3) * (0.72 + 0.28 * seam) * (1 - knot * 0.35);
  return {
    r: 0.52 * tone,
    g: 0.31 * tone,
    b: 0.17 * tone,
    ao: clamp01(0.66 + seam * 0.3),
    rough: clamp01(0.62 + fibers * 0.25),
    metal: 0.02,
    height: grain * 0.35 + fibers * 0.2 + seam * 0.3 + knot * 0.25,
  };
}
woodSampler.normalStrength = 3.4;

function barkSampler(u, v) {
  const ridges = Math.abs(tileFbm(u * 1.5, v * 0.45, 6, 4, 601, 0.52) - 0.5);
  const crack = 1 - clamp01(ridges * 6);
  const fine = tileNoise(u * 12, v * 4, 24, 641);
  const tone = mix(0.3, 0.62, clamp01(crack * 0.6 + fine * 0.4));
  return {
    r: 0.42 * tone + 0.04,
    g: 0.28 * tone + 0.02,
    b: 0.17 * tone + 0.015,
    ao: clamp01(0.55 + crack * 0.42),
    rough: clamp01(0.82 + fine * 0.14),
    metal: 0,
    height: crack * 0.55 + fine * 0.25,
  };
}
barkSampler.normalStrength = 4.2;

function pineSampler(u, v) {
  const needles = tileFbm(u * 2.4, v * 2.4, 14, 3, 701, 0.55);
  const clumps = tileFbm(u, v, 4, 3, 733, 0.5);
  const snow = smooth(clamp01((tileFbm(u + 0.2, v + 0.4, 5, 3, 769, 0.55) - 0.56) * 5));
  const green = 0.28 + clumps * 0.32;
  const gTone = 0.32 + needles * 0.42;
  const r = mix(0.09 + clumps * 0.07, 0.7, snow * 0.55);
  const g = mix(green * 0.72, 0.82, snow * 0.55);
  const b = mix(0.1 + clumps * 0.06, 0.9, snow * 0.55);
  return {
    r, g,
    b: b * (0.85 + gTone * 0.2),
    ao: clamp01(0.62 + clumps * 0.35),
    rough: clamp01(0.72 + needles * 0.2 + snow * 0.08),
    metal: 0,
    height: needles * 0.45 + clumps * 0.35 + snow * 0.2,
  };
}
pineSampler.normalStrength = 3.0;

function fabricSampler(u, v) {
  const weaveX = Math.sin(u * TAU * 32) * 0.5 + 0.5;
  const weaveY = Math.sin(v * TAU * 32) * 0.5 + 0.5;
  const twill = (Math.sin((u + v) * TAU * 24) * 0.5 + 0.5) * 0.25;
  const thread = clamp01(weaveX * 0.45 + weaveY * 0.45 + twill);
  const wrinkle = tileFbm(u, v, 5, 3, 811, 0.5);
  const tone = mix(0.72, 1.0, thread * 0.6 + wrinkle * 0.4);
  return {
    r: tone, g: tone, b: tone,
    ao: clamp01(0.78 + thread * 0.22),
    rough: clamp01(0.72 + (1 - thread) * 0.22),
    metal: 0,
    height: thread * 0.6 + wrinkle * 0.4,
  };
}
fabricSampler.normalStrength = 2.4;

function furSampler(u, v) {
  const tuft = tileFbm(u * 1.4, v * 1.4, 12, 4, 857, 0.55);
  const strand = tileNoise(u * 4, v * 28, 32, 887);
  const tone = mix(0.78, 1.0, tuft * 0.65 + strand * 0.35);
  return {
    r: tone, g: tone, b: tone,
    ao: clamp01(0.78 + tuft * 0.22),
    rough: clamp01(0.82 + strand * 0.14),
    metal: 0,
    height: tuft * 0.5 + strand * 0.5,
  };
}
furSampler.normalStrength = 2.8;

function deckSampler(u, v) {
  const weave = (Math.sin((u + v) * TAU * 22) * 0.5 + 0.5) * (Math.sin((u - v) * TAU * 22) * 0.5 + 0.5);
  const carbon = tileFbm(u, v, 6, 3, 907, 0.5);
  const scratch = tileNoise(u * 6, v * 22, 20, 929) > 0.93 ? 1 : 0;
  const tone = clamp01(0.74 + weave * 0.2 + carbon * 0.14 - scratch * 0.12);
  return {
    r: tone, g: tone, b: tone,
    ao: clamp01(0.84 + weave * 0.16),
    rough: clamp01(0.28 + carbon * 0.28 + scratch * 0.18),
    metal: clamp01(0.2 + weave * 0.28),
    height: weave * 0.5 + carbon * 0.45,
  };
}
deckSampler.normalStrength = 1.9;

function metalSampler(u, v) {
  const brushed = tileNoise(u * 3, v * 26, 28, 953);
  const wear = tileFbm(u, v, 5, 3, 977, 0.5);
  const tone = mix(0.72, 1.0, wear * 0.5 + brushed * 0.5);
  return {
    r: tone, g: tone, b: tone,
    ao: clamp01(0.85 + wear * 0.15),
    rough: clamp01(0.2 + wear * 0.25 + brushed * 0.12),
    metal: 0.95,
    height: brushed * 0.4 + wear * 0.4,
  };
}
metalSampler.normalStrength = 1.5;

function windowSampler(u, v) {
  const fx = (u * 4) % 1;
  const fy = (v * 3) % 1;
  const frame = Math.min(fx, 1 - fx, fy, 1 - fy) < 0.08;
  const glow = 0.62 + 0.38 * tileFbm(u, v, 4, 3, 1013, 0.5);
  const warm = [1.0 * glow, 0.72 * glow, 0.34 * glow];
  if (frame) {
    return {
      r: 0.08, g: 0.06, b: 0.05,
      ao: 0.75, rough: 0.55, metal: 0.1,
      height: 0.8,
      emissive: [0.02, 0.015, 0.01],
    };
  }
  return {
    r: 0.98, g: 0.76, b: 0.42,
    ao: 0.95, rough: 0.22, metal: 0,
    height: 0.2,
    emissive: warm,
  };
}
windowSampler.normalStrength = 1.2;

function roofSnowSampler(u, v) {
  const s = snowSampler(u, v, 0, Math.floor(u * 256), Math.floor(v * 256));
  return { ...s, r: s.r * 0.98, g: s.g * 0.99, b: s.b };
}

const BUILDERS = {
  snow: () => buildSet("snow", 256, snowSampler),
  ice: () => buildSet("ice", 256, iceSampler),
  rock: () => buildSet("rock", 256, rockSampler),
  wood: () => buildSet("wood", 256, woodSampler),
  bark: () => buildSet("bark", 128, barkSampler),
  pine: () => buildSet("pine", 256, pineSampler),
  fabric: () => buildSet("fabric", 128, fabricSampler),
  fur: () => buildSet("fur", 128, furSampler),
  deck: () => buildSet("deck", 128, deckSampler),
  metal: () => buildSet("metal", 128, metalSampler),
  window: () => buildSet("window", 128, windowSampler),
  roofSnow: () => buildSet("roofSnow", 256, roofSnowSampler),
};

const baseCache = new Map();
const tunedCache = new Map();

function cloneTexture(texture, repeatX, repeatY, anisotropy, channel) {
  if (!texture) return null;
  const clone = texture.clone();
  clone.wrapS = THREE.RepeatWrapping;
  clone.wrapT = THREE.RepeatWrapping;
  clone.repeat.set(repeatX, repeatY);
  clone.anisotropy = anisotropy;
  if (channel !== undefined) clone.channel = channel;
  clone.needsUpdate = true;
  return clone;
}

/** Returns cached base PBR maps for a material kind. */
export function getPBRSet(kind) {
  if (baseCache.has(kind)) return baseCache.get(kind);
  const builder = BUILDERS[kind];
  const set = builder ? builder() : null;
  baseCache.set(kind, set);
  return set;
}

/**
 * Returns a tuned texture set (repeat + anisotropy). All maps are cached so
 * multiple meshes with the same tiling share GPU uploads.
 */
export function getPBRSets(kind, { repeatX = 1, repeatY = 1, anisotropy = 4 } = {}) {
  const ax = Math.max(0.5, Math.min(4, anisotropy));
  const key = `${kind}:${repeatX}:${repeatY}:${ax}`;
  if (tunedCache.has(key)) return tunedCache.get(key);
  const base = getPBRSet(kind);
  if (!base) {
    tunedCache.set(key, null);
    return null;
  }
  const set = {
    kind,
    map: cloneTexture(base.map, repeatX, repeatY, ax),
    normalMap: cloneTexture(base.normalMap, repeatX, repeatY, ax),
    ormMap: cloneTexture(base.ormMap, repeatX, repeatY, ax, 0),
    emissiveMap: cloneTexture(base.emissiveMap, repeatX, repeatY, ax),
  };
  if (set.ormMap) {
    set.ormMap.channel = 0;
  }
  tunedCache.set(key, set);
  return set;
}

/**
 * Convenience props for a MeshStandardMaterial backed by one PBR set.
 * ORM map is wired to AO, roughness and metalness; aoMap uses uv0.
 */
export function pbrProps(kind, options = {}) {
  const {
    repeatX = 1,
    repeatY = 1,
    anisotropy = 4,
    map = true,
    normal = true,
    roughness = true,
    metalness = true,
    ao = true,
    emissive = false,
    normalScale = 1,
    aoMapIntensity = 0.85,
  } = options;
  const set = getPBRSets(kind, { repeatX, repeatY, anisotropy });
  if (!set) return {};
  const props = {};
  if (map && set.map) props.map = set.map;
  if (normal && set.normalMap) {
    props.normalMap = set.normalMap;
    props.normalScale = new THREE.Vector2(normalScale, normalScale);
  }
  if (set.ormMap) {
    if (roughness) props.roughnessMap = set.ormMap;
    if (metalness) props.metalnessMap = set.ormMap;
    if (ao) {
      props.aoMap = set.ormMap;
      props.aoMapIntensity = aoMapIntensity;
    }
  }
  if (emissive && set.emissiveMap) props.emissiveMap = set.emissiveMap;
  return props;
}

// ---------- Small utility textures ----------

let softDiscTexture = null;
let contactShadowTexture = null;

/** Soft radial dot used by snow particles and sparkles. */
export function getSoftDiscTexture() {
  if (softDiscTexture) return softDiscTexture;
  const made = makeCanvas(64);
  if (!made) return null;
  const { canvas, ctx } = made;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(255,255,255,0.82)");
  gradient.addColorStop(0.72, "rgba(255,255,255,0.24)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  softDiscTexture = new THREE.CanvasTexture(canvas);
  softDiscTexture.colorSpace = THREE.NoColorSpace;
  softDiscTexture.needsUpdate = true;
  return softDiscTexture;
}

/** Soft oval contact shadow placed under racers. */
export function getContactShadowTexture() {
  if (contactShadowTexture) return contactShadowTexture;
  const made = makeCanvas(64);
  if (!made) return null;
  const { canvas, ctx } = made;
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, "rgba(8,20,38,0.72)");
  gradient.addColorStop(0.45, "rgba(8,20,38,0.42)");
  gradient.addColorStop(1, "rgba(8,20,38,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  contactShadowTexture = new THREE.CanvasTexture(canvas);
  contactShadowTexture.colorSpace = THREE.NoColorSpace;
  contactShadowTexture.needsUpdate = true;
  return contactShadowTexture;
}
