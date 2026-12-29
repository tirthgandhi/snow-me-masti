import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { hashString, mulberry32 } from "./builders.js";
import { getSoftDiscTexture } from "./pbrTextures.js";
import { shaderTime } from "./materials.js";

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uClouds;
  uniform float uNight;
  varying vec3 vDir;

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
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.02 + 9.1;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float y = dir.y;
    float h = clamp(y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(uHorizon, uTop, pow(smoothstep(0.47, 1.0, h), 0.82));

    // low horizon haze that warms toward the sun
    vec3 sunDir = normalize(uSunDir);
    float sunAmt = max(dot(dir, sunDir), 0.0);
    float horizonBand = exp(-abs(y) * 11.0);
    col += uSunColor * horizonBand * 0.12 * (0.35 + 0.65 * sunAmt) * (1.0 - uNight * 0.55);

    // procedural cloud deck projected on the upper dome
    float cloudMix = 0.0;
    if (uClouds > 0.001 && y > 0.015) {
      vec2 cuv = dir.xz / (y + 0.22) * 0.62 + vec2(uTime * 0.0055, uTime * 0.0022);
      float c1 = fbm(cuv * 1.25);
      float c2 = fbm(cuv * 2.7 + vec2(4.1, -2.3) + uTime * 0.004);
      float density = c1 * 0.72 + c2 * 0.4;
      float cover = smoothstep(0.78 - uClouds * 0.3, 0.98, density);
      float lit = smoothstep(0.28, 0.9, c1 * 0.6 + c2 * 0.5);
      vec3 cloudLit = mix(uHorizon * 1.2, uSunColor * 1.28, 0.32 + 0.55 * sunAmt);
      vec3 cloudShade = mix(uTop * 1.35, uHorizon * 0.72, 0.42);
      vec3 cloudCol = mix(cloudShade, cloudLit, lit);
      cloudCol = mix(cloudCol, cloudCol * vec3(0.52, 0.64, 0.92), uNight * 0.65);
      cloudCol += uSunColor * pow(sunAmt, 8.0) * 0.35;
      float fade = smoothstep(0.015, 0.2, y);
      cloudMix = cover * fade * (0.55 + uClouds * 0.3);
      col = mix(col, cloudCol, cloudMix);
    }

    // stars peeking through night gaps
    if (uNight > 0.5 && y > 0.0) {
      vec2 suv = dir.xz / (y + 0.35) * 190.0;
      vec2 sid = floor(suv);
      float sh = hash21(sid);
      float star = step(0.9955, sh) * pow(max(0.0, sin(uTime * (0.6 + sh * 2.2) + sh * 50.0)), 6.0);
      col += vec3(0.86, 0.94, 1.0) * star * (1.0 - cloudMix * 0.85) * smoothstep(0.0, 0.12, y);
    }

    // sun / moon glow + crisp disc
    float halo = pow(sunAmt, 140.0) * 1.7 + pow(sunAmt, 14.0) * 0.3;
    col += uSunColor * halo * (1.0 - uNight * 0.35);
    float disc = smoothstep(0.99935, 0.99975, sunAmt);
    col = mix(col, uSunColor * (uNight > 0.5 ? 1.4 : 2.1), disc * (1.0 - cloudMix * 0.55));

    // below the horizon: soft ground haze
    col = mix(col, uHorizon * 0.8, smoothstep(0.02, -0.22, y));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const AURORA_VERTEX = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.y += sin(uv.x * 22.0 + uTime * 0.55) * 26.0 * (0.3 + uv.y);
    p.z += sin(uv.x * 11.0 - uTime * 0.32) * 46.0 * (0.4 + uv.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const AURORA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float streakA = sin(vUv.x * 74.0 + uTime * 0.55 + sin(vUv.x * 13.0 + uTime * 0.2) * 3.0);
    float streakB = sin(vUv.x * 31.0 - uTime * 0.37 + 1.7);
    float streak = 0.5 + 0.32 * streakA + 0.18 * streakB;
    float band = pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.14, vUv.y);
    float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    float alpha = band * edge * (0.28 + 0.72 * streak) * uOpacity;
    vec3 col = mix(uColorA, uColorB, clamp(vUv.y * 1.1, 0.0, 1.0));
    col += vec3(0.1, 0.25, 0.18) * streak * band;
    gl_FragColor = vec4(col * (0.75 + streak * 0.55), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function buildAuroraGeometry() {
  const rows = 8;
  const cols = 72;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let ix = 0; ix <= cols; ix += 1) {
    const u = ix / cols;
    const x = (u - 0.5) * 4400;
    const wave = Math.sin(u * Math.PI * 3.2) * 130 + Math.sin(u * Math.PI * 7.1 + 1) * 55;
    for (let iy = 0; iy <= rows; iy += 1) {
      const v = iy / rows;
      const height = 130 + v * 680 + Math.sin(u * Math.PI * 5 + v * 2.2) * 70 * v;
      positions.push(x, height + wave * (0.3 + v * 0.7), Math.sin(u * Math.PI * 2.4) * 280);
      uvs.push(u, v);
    }
  }
  for (let ix = 0; ix < cols; ix += 1) {
    for (let iy = 0; iy < rows; iy += 1) {
      const a = ix * (rows + 1) + iy;
      const b = a + rows + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Infinite gradient sky dome plus sun/moon disc, stars and aurora ribbons. */
export function SkyAndWeather({ map, quality }) {
  const sky = map.sky;
  const weather = map.weather || {};
  const domeRef = useRef(null);
  const bodyRef = useRef(null);
  const starsRef = useRef(null);
  const auroraRef = useRef(null);
  const isNight = Boolean(weather.night);
  const isCave = map.envType === "cave";
  const cloudAmount = weather.clouds && !isCave ? (weather.type === "blizzard" ? 0.9 : 0.62) : 0;

  const uniforms = useMemo(() => ({
    uTop: { value: new THREE.Color(sky.top) },
    uHorizon: { value: new THREE.Color(sky.horizon) },
    uSunColor: { value: new THREE.Color(sky.sun) },
    uSunDir: { value: new THREE.Vector3(...sky.sunDir).normalize() },
    uTime: shaderTime,
    uClouds: { value: cloudAmount },
    uNight: { value: isNight ? 1 : 0 },
  }), [sky, cloudAmount, isNight]);

  const sunDir = useMemo(() => new THREE.Vector3(...sky.sunDir).normalize(), [sky]);

  const starsGeometry = useMemo(() => {
    if (!isNight || isCave) return null;
    const rng = mulberry32(1337);
    const count = Math.round(900 * Math.max(0.6, quality.snowflakes || 1));
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(rng() * 0.9);
      const r = 3150;
      positions[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r + 140;
      positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
      const tint = 0.72 + rng() * 0.28;
      color.setHSL(0.55 + rng() * 0.12, 0.45, 0.72 * tint);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [isNight, isCave, quality.snowflakes]);

  useEffect(() => () => starsGeometry?.dispose(), [starsGeometry]);

  const aurora = useMemo(() => {
    if (!weather.aurora) return null;
    const geometry = buildAuroraGeometry();
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shaderTime,
        uColorA: { value: new THREE.Color("#22f5a8") },
        uColorB: { value: new THREE.Color("#8b5cf6") },
        uOpacity: { value: 0.62 },
      },
      vertexShader: AURORA_VERTEX,
      fragmentShader: AURORA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    return { geometry, material };
  }, [weather.aurora]);

  useEffect(() => () => {
    aurora?.geometry.dispose();
    aurora?.material.dispose();
  }, [aurora]);

  const discMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    color: sky.sun,
    fog: false,
    toneMapped: false,
  }), [sky.sun]);
  const haloMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    color: sky.sun,
    transparent: true,
    opacity: isNight ? 0.12 : 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }), [sky.sun, isNight]);
  useEffect(() => () => {
    discMaterial.dispose();
    haloMaterial.dispose();
  }, [discMaterial, haloMaterial]);

  useFrame((state, delta) => {
    const camera = state.camera;
    domeRef.current?.position.copy(camera.position);
    bodyRef.current?.position.copy(camera.position);
    starsRef.current?.position.copy(camera.position);
    if (starsRef.current) starsRef.current.rotation.y += delta * 0.008;
    if (auroraRef.current && aurora?.material) {
      auroraRef.current.position.x = camera.position.x;
      auroraRef.current.position.z = camera.position.z - 1400;
      const pulse = 0.52 + Math.sin(state.clock.elapsedTime * 0.4) * 0.12;
      aurora.material.uniforms.uOpacity.value = pulse;
    }
  });

  return (
    <group>
      <mesh ref={domeRef} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[3600, 48, 28]} />
        <shaderMaterial
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>

      <group ref={bodyRef}>
        <mesh position={sunDir.clone().multiplyScalar(3000)} renderOrder={-9} material={discMaterial}>
          <sphereGeometry args={[isNight ? 78 : 108, 24, 16]} />
        </mesh>
        <mesh position={sunDir.clone().multiplyScalar(2960)} renderOrder={-9} material={haloMaterial}>
          <sphereGeometry args={[isNight ? 210 : 290, 24, 16]} />
        </mesh>
      </group>

      {starsGeometry && (
        <points ref={starsRef} geometry={starsGeometry} frustumCulled={false} renderOrder={-8}>
          <pointsMaterial
            vertexColors
            map={getSoftDiscTexture()}
            size={5.2}
            sizeAttenuation={false}
            transparent
            opacity={0.95}
            alphaTest={0.05}
            depthWrite={false}
            fog={false}
            toneMapped={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      )}

      {aurora && (
        <group ref={auroraRef} position={[0, 420, -1400]}>
          <mesh geometry={aurora.geometry} material={aurora.material} frustumCulled={false} renderOrder={-7} />
          <mesh
            geometry={aurora.geometry}
            material={aurora.material}
            position={[420, 160, -520]}
            rotation={[0, 0.22, 0.06]}
            scale={[0.82, 0.78, 1]}
            frustumCulled={false}
            renderOrder={-7}
          />
        </group>
      )}
    </group>
  );
}

// ---------- GPU-driven weather particles ----------

const WEATHER_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uFall;
  uniform float uSwirl;
  uniform vec2 uWind;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3 uCam;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec3 p = position;
    float speed = 0.55 + aSeed * 0.9;
    p.y -= uTime * uFall * speed;
    p.x += uTime * uWind.x * (0.65 + aSeed * 0.7)
      + sin(uTime * 1.15 + aSeed * 40.0) * uSwirl;
    p.z += uTime * uWind.y * (0.65 + aSeed * 0.7)
      + cos(uTime * 0.92 + aSeed * 33.0) * uSwirl * 0.8;
    p.y += sin(uTime * 2.0 + aSeed * 21.0) * uSwirl * 0.35;

    vec3 box = vec3(700.0, 260.0, 700.0);
    vec3 origin = uCam - vec3(350.0, 80.0, 350.0);
    vec3 world = origin + mod(p - origin, box);

    vec4 mv = viewMatrix * vec4(world, 1.0);
    float dist = max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uSize * uPixelRatio * (340.0 / dist), 1.0, 46.0);

    float nearFade = smoothstep(2.0, 14.0, dist);
    float farFade = 1.0 - smoothstep(260.0, 420.0, dist);
    vAlpha = nearFade * farFade * (0.62 + 0.38 * sin(uTime * 2.0 + aSeed * 50.0));
    vSeed = aSeed;
  }
`;

const WEATHER_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uFlicker;
  uniform float uTime;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float alpha = tex.a * vAlpha * uOpacity;
    if (uFlicker > 0.5) {
      alpha *= 0.68 + 0.32 * sin(uTime * 5.0 + vSeed * 40.0);
    }
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Falling snow, blizzard streaks or drifting cave embers as one GPU Points cloud. */
export function WeatherParticles({ map, geometry, quality }) {
  const weather = map.weather || {};
  const pointsRef = useRef(null);
  const gl = useThree((state) => state.gl);
  const envType = map.envType;
  const isCave = envType === "cave";
  const isBlizzard = weather.type === "blizzard";
  const isClear = weather.type === "clear";
  const reducedMotion = Boolean(quality.reducedMotion);

  const count = Math.max(
    160,
    Math.round(
      2600
      * Math.max(0.12, weather.snowfall ?? 0.5)
      * (quality.snowflakes || 1)
      * (isBlizzard ? 1.45 : 1),
    ),
  );

  const built = useMemo(() => {
    const seed = map.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const rng = mulberry32(seed + 31);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (rng() - 0.5) * 700;
      positions[i * 3 + 1] = rng() * 260;
      positions[i * 3 + 2] = (rng() - 0.5) * 700;
      seeds[i] = rng();
      sizes[i] = 0.55 + rng() * rng() * 1.5;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

    const wind = geometry?.wind || { x: 0, z: 0, strength: 0 };
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shaderTime,
        uFall: { value: isCave ? -(5 + (weather.wind || 0) * 4) : isClear ? 13 : isBlizzard ? 34 : 24 },
        uSwirl: { value: isBlizzard ? 30 : isCave ? 8 : 15 },
        uWind: {
          value: new THREE.Vector2(
            (wind.x || 0) * (isBlizzard ? 230 : 65),
            (wind.z || 0) * (isBlizzard ? 155 : 42),
          ),
        },
        uSize: { value: isCave ? 1.35 : isBlizzard ? 1.45 : isClear ? 0.95 : 1.15 },
        uPixelRatio: { value: 1 },
        uCam: { value: new THREE.Vector3() },
        uMap: { value: getSoftDiscTexture() },
        uColor: { value: new THREE.Color(isCave ? "#7fe9ff" : isClear ? "#eef8ff" : "#ffffff") },
        uOpacity: { value: isCave ? 0.7 : isBlizzard ? 0.88 : isClear ? 0.58 : 0.84 },
        uFlicker: { value: isCave ? 1 : 0 },
      },
      vertexShader: WEATHER_VERTEX,
      fragmentShader: WEATHER_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: isCave ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    return { geom, material };
  }, [map.id, count, isCave, isBlizzard, isClear, geometry, weather.wind]);

  useEffect(() => () => {
    built.geom.dispose();
    built.material.dispose();
  }, [built]);

  useLayoutEffect(() => {
    pointsRef.current?.geometry.computeBoundingSphere();
  }, []);

  useFrame((state) => {
    const material = built.material;
    const cam = state.camera.position;
    material.uniforms.uCam.value.copy(cam);
    material.uniforms.uPixelRatio.value = gl.getPixelRatio();
    // Gentle reduced-motion fallback: calm the swirl, keep the flakes alive.
    if (reducedMotion) material.uniforms.uSwirl.value = isBlizzard ? 12 : 6;
  });

  return (
    <points
      ref={pointsRef}
      geometry={built.geom}
      material={built.material}
      frustumCulled={false}
      renderOrder={5}
    />
  );
}

// ---------- wind-blown ground snow (low spindrift streaks) ----------

const DRIFT_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform vec3 uCam;
  uniform vec2 uWind;
  uniform vec3 uBox;
  uniform float uSize;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float speed = 0.7 + aSeed * 0.9;
    p.x += uTime * uWind.x * speed;
    p.z += uTime * uWind.y * speed;
    p.y += sin(uTime * 1.7 + aSeed * 43.0) * 1.5;

    vec3 origin = vec3(uCam.x - uBox.x * 0.5, uCam.y - 46.0, uCam.z - uBox.z * 0.5);
    vec3 world = origin + mod(p - origin, uBox);

    vec4 mv = viewMatrix * vec4(world, 1.0);
    float dist = max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uSize * uPixelRatio * (250.0 / dist), 2.0, 34.0);

    float nearFade = smoothstep(7.0, 22.0, dist);
    float farFade = 1.0 - smoothstep(150.0, 250.0, dist);
    vAlpha = nearFade * farFade * (0.55 + 0.45 * sin(uTime * 2.3 + aSeed * 61.0));
  }
`;

const DRIFT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;

  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float streak = smoothstep(0.5, 0.0, abs(q.y) * 11.0) * smoothstep(0.5, 0.06, abs(q.x));
    float alpha = streak * vAlpha * uOpacity;
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Low snow spindrift racing across the track, driven entirely on the GPU. */
export function WindDrift({ map, quality }) {
  const weather = map.weather || {};
  const gl = useThree((state) => state.gl);
  const pointsRef = useRef(null);
  const enabled = map.envType !== "cave" && quality.mist !== false && (weather.wind || 0) > 0.05;
  const isBlizzard = weather.type === "blizzard";
  const isNight = Boolean(weather.night);
  const count = Math.max(
    18,
    Math.min(
      220,
      Math.round(
        110
        * (weather.wind || 0)
        * (isBlizzard ? 1.55 : 1)
        * (quality.particles || 1),
      ),
    ),
  );

  const built = useMemo(() => {
    const rng = mulberry32(hashString(`${map.id}-drift`));
    const box = new THREE.Vector3(340, 24, 340);
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = rng() * box.x;
      positions[i * 3 + 1] = rng() * box.y;
      positions[i * 3 + 2] = rng() * box.z;
      seeds[i] = rng();
      sizes[i] = 0.6 + rng() * 1.1;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geom.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

    const dir = Number.isFinite(weather.windDir) ? weather.windDir : 0.8;
    const windSpeed = (isBlizzard ? 210 : 78) * (0.35 + (weather.wind || 0) * 1.1);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shaderTime,
        uCam: { value: new THREE.Vector3() },
        uWind: { value: new THREE.Vector2(Math.cos(dir) * windSpeed, Math.sin(dir) * windSpeed) },
        uBox: { value: box },
        uSize: { value: isBlizzard ? 1.5 : 1.05 },
        uPixelRatio: { value: 1 },
        uColor: { value: new THREE.Color(isNight ? "#cfe4ff" : "#f6fbff") },
        uOpacity: { value: isNight ? 0.3 : isBlizzard ? 0.58 : 0.42 },
      },
      vertexShader: DRIFT_VERTEX,
      fragmentShader: DRIFT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });
    return { geom, material };
  }, [count, isBlizzard, isNight, map.id, weather.wind, weather.windDir]);

  useEffect(() => () => {
    built.geom.dispose();
    built.material.dispose();
  }, [built]);

  useFrame((state) => {
    if (!enabled) return;
    built.material.uniforms.uCam.value.copy(state.camera.position);
    built.material.uniforms.uPixelRatio.value = gl.getPixelRatio();
  });

  if (!enabled) return null;

  return (
    <points
      ref={pointsRef}
      geometry={built.geom}
      material={built.material}
      frustumCulled={false}
      renderOrder={4}
    />
  );
}
