// Shared PBR + custom shader materials for SNOW ME MASTI.
//
// Responsibilities:
//  - cached MeshStandard/MeshPhysical materials backed by pbrTextures.js
//  - snow terrain / track materials with world-space sparkle via onBeforeCompile
//  - a glassy ice/water ShaderMaterial with animated ripples, cracks, fresnel
//    sky reflection, sun glints and exponential fog matching the scene fog
//  - additive glow helpers used by lanterns, crystals, boost pads and cabins

import * as THREE from "three";
import { getPBRSets, pbrProps, getSoftDiscTexture } from "./pbrTextures.js";

/** Shared time uniform driven once per frame by tickShaderTime(). */
export const shaderTime = { value: 0 };

export function tickShaderTime(elapsed) {
  shaderTime.value = elapsed;
}

// ---------- cached PBR materials ----------

const materialCache = new Map();

/**
 * Returns a cached PBR material. By default roughness/metalness/AO are driven by
 * the ORM texture, so `roughness`/`metalness` act as multipliers (default 1).
 */
export function pbrMaterial(kind, options = {}) {
  const key = `${kind}|${JSON.stringify(options)}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const {
    color = "#ffffff",
    roughness = 1,
    metalness = 1,
    emissive,
    emissiveIntensity = 1,
    physical = false,
    clearcoat,
    clearcoatRoughness,
    sheen,
    sheenColor,
    sheenRoughness,
    transmission,
    thickness,
    ior,
    transparent = false,
    opacity = 1,
    side = THREE.FrontSide,
    flatShading = false,
    envMapIntensity = 1,
    normalScale = 1,
    aoMapIntensity = 0.8,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 4,
    vertexColors = false,
    useMap = true,
    useNormal = true,
    useOrm = true,
    useEmissive = false,
    depthWrite = true,
    polygonOffset = false,
    polygonOffsetFactor = 0,
    polygonOffsetUnits = 0,
  } = options;

  const props = pbrProps(kind, {
    repeatX,
    repeatY,
    anisotropy,
    map: useMap,
    normal: useNormal,
    roughness: useOrm,
    metalness: useOrm,
    ao: useOrm,
    emissive: useEmissive,
    normalScale,
    aoMapIntensity,
  });

  const params = {
    color: new THREE.Color(color),
    roughness,
    metalness,
    flatShading,
    transparent,
    opacity,
    side,
    envMapIntensity,
    vertexColors,
    depthWrite,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
    ...props,
  };
  if (emissive) {
    params.emissive = new THREE.Color(emissive);
    params.emissiveIntensity = emissiveIntensity;
  }
  // fall back gracefully when a canvas texture could not be generated
  if (!props.normalMap) delete params.normalScale;
  if (!props.roughnessMap) delete params.roughnessMap;
  if (!props.metalnessMap) delete params.metalnessMap;
  if (!props.aoMap) {
    delete params.aoMap;
    delete params.aoMapIntensity;
  }
  if (!props.emissiveMap) delete params.emissiveMap;

  let material;
  if (physical) {
    material = new THREE.MeshPhysicalMaterial(params);
    if (clearcoat !== undefined) material.clearcoat = clearcoat;
    if (clearcoatRoughness !== undefined) material.clearcoatRoughness = clearcoatRoughness;
    if (sheen !== undefined) material.sheen = sheen;
    if (sheenColor) material.sheenColor = new THREE.Color(sheenColor);
    if (sheenRoughness !== undefined) material.sheenRoughness = sheenRoughness;
    if (transmission !== undefined) material.transmission = transmission;
    if (thickness !== undefined) material.thickness = thickness;
    if (ior !== undefined) material.ior = ior;
  } else {
    material = new THREE.MeshStandardMaterial(params);
  }
  material.name = `pbr-${kind}`;
  materialCache.set(key, material);
  return material;
}

// ---------- snow terrain + track shader injection ----------

const SNOW_VERTEX_DECL = /* glsl */ `
  varying float vSurf;
  varying vec3 vWPos;
`;

const SNOW_FRAGMENT_DECL = /* glsl */ `
  uniform float uTime;
  uniform float uSparkle;
  varying float vSurf;
  varying vec3 vWPos;
`;

const SNOW_HASH_GLSL = /* glsl */ `
  float snowHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
`;

/**
 * Injects world-space micro-sparkle, slope/height variation and an ice glaze
 * response (when the geometry carries an `aSurf` attribute) into a standard
 * material. Shared time uniform keeps animation in sync.
 */
function injectSnowShader(material, { sparkle = 1, usesSurf = true } = {}) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (previous) previous(shader, renderer);
    shader.uniforms.uTime = shaderTime;
    shader.uniforms.uSparkle = { value: sparkle };

    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>\n${SNOW_VERTEX_DECL}`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       ${usesSurf ? "vSurf = aSurf;" : "vSurf = 0.0;"}
       vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    );
    if (usesSurf) {
      shader.vertexShader = "attribute float aSurf;\n" + shader.vertexShader;
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>\n${SNOW_FRAGMENT_DECL}\n${SNOW_HASH_GLSL}`,
    );

    // Ice zones (vSurf → 1) become glassy, fresh powder stays matte.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <roughnessmap_fragment>",
      `#include <roughnessmap_fragment>
       float snowIce = smoothstep(0.42, 0.92, vSurf);
       roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.16 + 0.035, snowIce);`,
    );

    // Subtle world-space snow drift colour variation + sun-facing sparkle.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       float snowGrain = snowHash(floor(vWPos.xz * 0.35)) * 0.06 + 0.97;
       diffuseColor.rgb *= snowGrain;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
       {
         vec2 sCell = floor(vWPos.xz * 0.85 + vWPos.y * 0.12);
         float sH = snowHash(sCell);
         float twinkle = pow(max(0.0, sin(uTime * (1.6 + sH * 4.2) + sH * 37.0)), 22.0);
         float glint = step(0.978, sH) * twinkle;
         vec3 sView = normalize(cameraPosition - vWPos);
         float sFacing = smoothstep(-0.05, 0.55, dot(vec3(0.0, 1.0, 0.0), sView));
         vec3 sColor = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.97, 0.9), snowIce);
         totalEmissiveRadiance += sColor * glint * sFacing * uSparkle * (0.8 + snowIce * 1.4);
       }`,
    );
  };
  material.customProgramCacheKey = () => `snow-${usesSurf ? "track" : "terrain"}-${sparkle}`;
  return material;
}

let terrainMaterial = null;
let trackMaterial = null;

/** Snowfield material with vertex colour tinting, normal map and sparkle. */
export function snowTerrainMaterial() {
  if (terrainMaterial) return terrainMaterial;
  const props = pbrProps("snow", { anisotropy: 4, aoMapIntensity: 0.75 });
  terrainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: "#ffffff",
    roughness: 1,
    metalness: 1,
    envMapIntensity: 0.62,
    normalScale: new THREE.Vector2(0.85, 0.85),
    ...props,
  });
  terrainMaterial.name = "snow-terrain";
  injectSnowShader(terrainMaterial, { sparkle: 0.85, usesSurf: false });
  return terrainMaterial;
}

/** Track ribbon material: vertex colours + snow PBR + aSurf ice glaze. */
export function snowTrackMaterial() {
  if (trackMaterial) return trackMaterial;
  const props = pbrProps("snow", { anisotropy: 8, aoMapIntensity: 0.8 });
  trackMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: "#ffffff",
    roughness: 1,
    metalness: 1,
    envMapIntensity: 0.78,
    normalScale: new THREE.Vector2(0.9, 0.9),
    ...props,
  });
  trackMaterial.name = "snow-track";
  injectSnowShader(trackMaterial, { sparkle: 1.25, usesSurf: true });
  return trackMaterial;
}

// ---------- crystal / ice prop material ----------

const crystalCache = new Map();

export function crystalMaterial({
  color = "#a5f3fc",
  emissive = "#22d3ee",
  emissiveIntensity = 0.8,
  opacity = 0.88,
  roughness = 0.16,
  metalness = 0.25,
  flatShading = true,
  transparent = true,
  kind = "ice",
} = {}) {
  const key = `${kind}|${color}|${emissive}|${emissiveIntensity}|${opacity}|${roughness}|${metalness}|${flatShading}|${transparent}`;
  if (crystalCache.has(key)) return crystalCache.get(key);
  const props = pbrProps(kind, { anisotropy: 4, aoMapIntensity: 0.6 });
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    transparent,
    opacity,
    flatShading,
    envMapIntensity: 1.7,
    depthWrite: !transparent,
    ...props,
  });
  // The ice albedo map is already tinted; drive roughness/metalness directly so
  // crystals keep their sharp specular identity.
  delete material.roughnessMap;
  delete material.metalnessMap;
  material.name = `crystal-${kind}`;
  crystalCache.set(key, material);
  return material;
}

// ---------- ice / water shader ----------

export const ICE_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const ICE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform float uNight;
  uniform float uCrack;
  uniform float uRipple;
  varying vec3 vWorld;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.03 + 11.7;
      a *= 0.5;
    }
    return v;
  }
  float waves(vec2 p) {
    float t = uTime;
    float h = 0.0;
    h += sin(p.x * 0.055 + t * 0.42) * 0.55;
    h += sin(p.y * 0.072 - t * 0.36 + 1.3) * 0.42;
    h += sin((p.x + p.y) * 0.11 + t * 0.28) * 0.28;
    h += sin(p.x * 0.23 - p.y * 0.19 + t * 0.7) * 0.12;
    h += sin(p.x * 0.41 + p.y * 0.37 - t * 0.9) * 0.06;
    return h;
  }

  void main() {
    vec2 p = vWorld.xz;
    float e = 0.75;
    float h0 = waves(p);
    float hx = waves(p + vec2(e, 0.0));
    float hz = waves(p + vec2(0.0, e));
    vec3 N = normalize(vec3(-(hx - h0) / e * uRipple * 1.9, 1.0, -(hz - h0) / e * uRipple * 1.9));

    // wind-driven frost streaks
    float wind = fbm(p * 0.018 + vec2(uTime * 0.012, -uTime * 0.008));
    float frost = fbm(p * 0.09 + wind * 2.2);

    // crack networks (two rotated domains, ridged noise)
    float crackA = 1.0 - smoothstep(0.0, 0.028, abs(fbm(p * 0.02 + vec2(3.1, 7.7)) - 0.5));
    float crackB = 1.0 - smoothstep(0.0, 0.022, abs(fbm(p * 0.031 + vec2(-5.3, 2.1)) - 0.5));
    float crack = clamp(crackA + crackB * 0.7, 0.0, 1.0) * uCrack;

    vec3 V = normalize(cameraPosition - vWorld);
    float ndv = max(dot(N, V), 0.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 4.0);
    vec3 R = reflect(-V, N);
    vec3 skyRef = mix(uSkyHorizon, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.55));
    float sunDot = max(dot(R, normalize(uSunDir)), 0.0);
    float sunSpec = pow(sunDot, 260.0) * 3.0 + pow(sunDot, 18.0) * 0.22;

    vec3 body = mix(uDeep, uShallow, clamp(0.35 + wind * 0.5, 0.0, 1.0));
    body = mix(body, vec3(0.72, 0.9, 1.0), frost * 0.22);
    body += crack * vec3(0.62, 0.86, 1.0) * 0.5;

    vec3 col = mix(body, skyRef, clamp(fresnel * 0.9 + 0.16, 0.0, 1.0));
    col += uSunColor * sunSpec * (1.0 - uNight * 0.45);

    // frozen sparkle points
    vec2 sc = floor(p * 0.9);
    float sh = hash21(sc);
    float tw = pow(max(0.0, sin(uTime * (1.4 + sh * 3.8) + sh * 31.0)), 14.0);
    col += vec3(0.88, 0.96, 1.0) * step(0.986, sh) * tw * 0.9;

    float alpha = mix(0.82, 0.97, clamp(fresnel + frost * 0.12, 0.0, 1.0));

    // exponential-squared fog matching scene.fog
    float dist = length(cameraPosition - vWorld);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createIceMaterial({
  sky,
  weather = {},
  fogDensity = 0.0006,
  deep = "#0a4c7a",
  shallow = "#7fd3f7",
  frosted = false,
} = {}) {
  const sunDir = new THREE.Vector3(...(sky?.sunDir || [0.5, 0.6, 0.4])).normalize();
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shaderTime,
      uSunDir: { value: sunDir },
      uSunColor: { value: new THREE.Color(sky?.sun || "#fff0d4") },
      uSkyTop: { value: new THREE.Color(sky?.top || "#061f46") },
      uSkyHorizon: { value: new THREE.Color(sky?.horizon || "#9fd8ff") },
      uFogColor: { value: new THREE.Color(sky?.fog || "#cbe7ff") },
      uFogDensity: { value: fogDensity },
      uDeep: { value: new THREE.Color(frosted ? "#1f6f9f" : deep) },
      uShallow: { value: new THREE.Color(frosted ? "#cdeeff" : shallow) },
      uNight: { value: weather.night ? 1 : 0 },
      uCrack: { value: frosted ? 1.0 : 0.55 },
      uRipple: { value: frosted ? 0.12 : 0.5 },
    },
    vertexShader: ICE_VERTEX,
    fragmentShader: ICE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// ---------- additive glow helpers ----------

const glowMaterialCache = new Map();

/** Additive radial glow sprite material (colors are cached). */
export function glowSpriteMaterial(color = "#ffffff", opacity = 0.8) {
  const key = `${color}|${opacity}`;
  if (glowMaterialCache.has(key)) return glowMaterialCache.get(key);
  const material = new THREE.SpriteMaterial({
    map: getSoftDiscTexture(),
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  glowMaterialCache.set(key, material);
  return material;
}

export function glowPointsMaterial(color = "#ffd58a", size = 26, opacity = 0.8) {
  const key = `points|${color}|${size}|${opacity}`;
  if (glowMaterialCache.has(key)) return glowMaterialCache.get(key);
  const material = new THREE.PointsMaterial({
    map: getSoftDiscTexture(),
    color: new THREE.Color(color),
    size,
    sizeAttenuation: true,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  glowMaterialCache.set(key, material);
  return material;
}

export { getPBRSets };
