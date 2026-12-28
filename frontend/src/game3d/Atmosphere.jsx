// Atmospheric depth: PMREM environment lighting, drifting fog banks and
// camera-aligned volumetric-style sun shafts. Everything is procedural and
// gated by quality flags so low-end GPUs stay smooth.

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mulberry32, hashString } from "./builders.js";
import { shaderTime } from "./materials.js";

// ---------- IBL environment map (HDRI-style reflections without files) ----------

function buildEnvironmentCanvas(map) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { sky, weather, theme, envType } = map;
  const isNight = Boolean(weather?.night);
  const isCave = envType === "cave";

  // Vertical sky gradient: zenith -> horizon -> ground bounce.
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.32, new THREE.Color(sky.top).lerp(new THREE.Color(sky.horizon), 0.55).getStyle());
  grad.addColorStop(0.49, sky.horizon);
  grad.addColorStop(0.54, new THREE.Color(sky.horizon).lerp(new THREE.Color(theme.groundAlt || theme.ground), 0.55).getStyle());
  grad.addColorStop(0.72, theme.groundAlt || theme.ground);
  grad.addColorStop(1, new THREE.Color(theme.ground || "#1a2c44").multiplyScalar(isNight ? 0.4 : 0.7).getStyle());
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Cloud bands generated from a soft radial brush.
  const rng = mulberry32(hashString(`${map.id}-env`));
  if (weather?.clouds && !isCave) {
    for (let i = 0; i < 46; i += 1) {
      const cx = rng() * 512;
      const cy = 44 + rng() * 86;
      const rx = 24 + rng() * 74;
      const ry = 5 + rng() * 13;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      const tint = isNight ? "rgba(120, 150, 200, 0.24)" : "rgba(255, 255, 255, 0.34)";
      g.addColorStop(0, tint);
      g.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = g;
      ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
      ctx.restore();
    }
  }

  // Sun / moon radial source.
  if (!isCave) {
    const dir = new THREE.Vector3(...(sky.sunDir || [0.5, 0.6, 0.4])).normalize();
    const sx = ((Math.atan2(dir.z, dir.x) / (Math.PI * 2) + 0.5) % 1) * 512;
    const sy = (0.5 - Math.asin(Math.max(-1, Math.min(1, dir.y))) / Math.PI) * 256;
    const sunColor = new THREE.Color(sky.sun || "#fff0d4");
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 70);
    g.addColorStop(0, `rgba(255, 255, 255, ${isNight ? 0.85 : 1})`);
    g.addColorStop(0.08, `rgba(${Math.round(sunColor.r * 255)}, ${Math.round(sunColor.g * 255)}, ${Math.round(sunColor.b * 255)}, 0.9)`);
    g.addColorStop(0.35, `rgba(${Math.round(sunColor.r * 255)}, ${Math.round(sunColor.g * 255)}, ${Math.round(sunColor.b * 255)}, 0.28)`);
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - 70, sy - 70, 140, 140);
  }

  if (isNight && weather?.aurora) {
    const g = ctx.createLinearGradient(0, 40, 0, 130);
    g.addColorStop(0, "rgba(56, 189, 248, 0)");
    g.addColorStop(0.45, "rgba(45, 212, 191, 0.26)");
    g.addColorStop(1, "rgba(168, 85, 247, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 30, 512, 110);
  }

  return canvas;
}

export function SkyEnvironment({ map, quality }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const enabled = quality.environment !== false;

  useEffect(() => {
    if (!enabled) {
      scene.environment = null;
      return undefined;
    }
    const canvas = buildEnvironmentCanvas(map);
    if (!canvas) return undefined;
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const target = pmrem.fromEquirectangular(texture);
    scene.environment = target.texture;
    scene.environmentIntensity = map.weather?.night ? 0.34 : 0.56;

    texture.dispose();
    pmrem.dispose();
    return () => {
      if (scene.environment === target.texture) {
        scene.environment = null;
        scene.environmentIntensity = 1;
      }
      target.dispose();
    };
  }, [gl, scene, map, enabled]);

  return null;
}

// ---------- drifting fog / mist banks ----------

const MIST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uSunColor;
  uniform float uOpacity;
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
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 7.3;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vec2(vUv.x * 3.0, vUv.y * 1.15);
    float drift = uTime * 0.028;
    float n1 = fbm(p * 1.55 + vec2(drift, drift * 0.3));
    float n2 = fbm(p * 3.4 - vec2(drift * 1.6, -drift * 0.5) + 4.0);
    float wisp = smoothstep(0.48, 0.9, n1 * 0.72 + n2 * 0.4);
    float vertical = smoothstep(0.0, 0.32, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));
    float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
    float alpha = wisp * vertical * edge * uOpacity;
    if (alpha < 0.008) discard;
    vec3 col = mix(uColor, uSunColor, 0.22 + 0.18 * n1);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function MistBanks({ map, quality, reducedMotion = false }) {
  const groupRef = useRef(null);
  const enabled = quality.mist !== false;
  const weather = map.weather || {};
  const isCave = map.envType === "cave";

  const { geometry, material, planes } = useMemo(() => {
    const geom = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shaderTime,
        uColor: { value: new THREE.Color(map.sky.fog || map.sky.horizon) },
        uSunColor: { value: new THREE.Color(map.sky.sun) },
        uOpacity: { value: isCave ? 0.1 : weather.type === "blizzard" ? 0.2 : 0.11 },
      },
      vertexShader: MIST_VERTEX,
      fragmentShader: MIST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      blending: THREE.NormalBlending,
    });
    const rng = mulberry32(hashString(`${map.id}-mist`));
    const count = 6;
    const list = Array.from({ length: count }, (_, index) => ({
      angle: (index / count) * Math.PI * 2 + rng() * 0.6,
      radius: 1250 + rng() * 900,
      height: 160 + rng() * 130,
      width: 1000 + rng() * 720,
      lift: 20 + rng() * 90,
      speed: (rng() > 0.5 ? 1 : -1) * (0.006 + rng() * 0.008),
    }));
    return { geometry: geom, material: mat, planes: list };
  }, [map, isCave, weather.type]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame((state) => {
    const group = groupRef.current;
    if (!group || !enabled) return;
    const cam = state.camera.position;
    const t = state.clock.elapsedTime;
    group.position.set(cam.x, cam.y, cam.z);
    group.children.forEach((mesh, index) => {
      const info = planes[index];
      if (!info) return;
      if (!reducedMotion) info.angle += info.speed * 0.016;
      const x = Math.cos(info.angle) * info.radius;
      const z = Math.sin(info.angle) * info.radius;
      mesh.position.set(x, info.lift, z);
      const yaw = Math.atan2(cam.x - (cam.x + x), cam.z - (cam.z + z));
      mesh.rotation.set(0, yaw, 0);
      mesh.scale.set(info.width, info.height, 1);
      const sway = reducedMotion ? 0 : Math.sin(t * 0.13 + index * 1.7) * 0.06;
      mesh.position.y += sway * 40;
    });
  });

  if (!enabled) return null;

  return (
    <group ref={groupRef}>
      {planes.map((plane, index) => (
        <mesh key={index} geometry={geometry} material={material} renderOrder={1} frustumCulled={false} />
      ))}
    </group>
  );
}

// ---------- sun shafts / camera glare ----------

const SHAFT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uIntensity;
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
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.07 + 3.1;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float ang = atan(p.y, p.x);
    // radial streaks: angular noise stretched along radius
    float rays = fbm(vec2(ang * 5.0 + uTime * 0.05, r * 2.2 - uTime * 0.08));
    float fine = fbm(vec2(ang * 11.0 - uTime * 0.03, r * 3.0));
    float streak = smoothstep(0.5, 0.86, rays * 0.75 + fine * 0.4);
    float falloff = pow(max(0.0, 1.0 - r), 3.2) * smoothstep(0.0, 0.12, r + 0.06);
    float halo = exp(-r * 6.5) * 0.42;
    float alpha = (falloff * streak * 0.55 + halo) * uIntensity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor * alpha, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function SunShafts({ map, quality }) {
  const meshRef = useRef(null);
  const sunDir = useMemo(() => new THREE.Vector3(...map.sky.sunDir).normalize(), [map]);
  const weather = map.weather || {};
  const isCave = map.envType === "cave";
  const enabled = quality.godRays !== false && !isCave;
  const baseIntensity = weather.night ? 0.07 : weather.type === "blizzard" ? 0.09 : 0.3;

  const { geometry, material, lookAt } = useMemo(() => {
    const geom = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shaderTime,
        uColor: { value: new THREE.Color(map.sky.sun) },
        uIntensity: { value: 0 },
      },
      vertexShader: MIST_VERTEX,
      fragmentShader: SHAFT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: geom, material: mat, lookAt: new THREE.Vector3() };
  }, [map]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!enabled) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const cam = state.camera.position;
    // Fade shafts when the sun is low or hidden behind the camera.
    const camDir = lookAt.set(0, 0, -1).applyQuaternion(state.camera.quaternion);
    const facing = Math.max(0, camDir.dot(sunDir));
    const elevation = THREE.MathUtils.smoothstep(sunDir.y, 0.02, 0.35);
    material.uniforms.uIntensity.value = baseIntensity * elevation * Math.pow(facing, 1.4);
    mesh.position.set(
      cam.x + sunDir.x * 1500,
      cam.y + sunDir.y * 1500,
      cam.z + sunDir.z * 1500,
    );
    mesh.quaternion.copy(state.camera.quaternion);
    mesh.position.addScaledVector(camDir, -2);
    mesh.scale.set(2800, 2800, 1);
  });

  if (!enabled) return null;
  return <mesh ref={meshRef} geometry={geometry} material={material} renderOrder={-5} frustumCulled={false} />;
}
