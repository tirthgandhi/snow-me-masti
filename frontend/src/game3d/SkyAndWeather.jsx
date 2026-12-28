import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mulberry32, snowField } from "./builders.js";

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
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y * 0.5 + 0.5;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.46, 0.98, h));
    float sunGlow = pow(max(dot(dir, normalize(uSunDir)), 0.0), 14.0);
    col += uSunColor * sunGlow * 0.42;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Infinite gradient sky dome plus sun/moon disc, stars and aurora ribbons. */
export function SkyAndWeather({ map, quality }) {
  const sky = map.sky;
  const weather = map.weather || {};
  const domeRef = useRef(null);
  const bodyRef = useRef(null);
  const starsRef = useRef(null);
  const auroraRef = useRef(null);

  const uniforms = useMemo(() => ({
    uTop: { value: new THREE.Color(sky.top) },
    uHorizon: { value: new THREE.Color(sky.horizon) },
    uSunColor: { value: new THREE.Color(sky.sun) },
    uSunDir: { value: new THREE.Vector3(...sky.sunDir).normalize() },
  }), [sky]);

  const sunDir = useMemo(() => new THREE.Vector3(...sky.sunDir).normalize(), [sky]);
  const isNight = Boolean(weather.night);

  const starsGeometry = useMemo(() => {
    if (!isNight) return null;
    const rng = mulberry32(1337);
    const count = Math.round(700 * Math.max(0.6, quality.snowflakes));
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(rng() * 0.92);
      const r = 3100;
      positions[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r + 120;
      positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geom;
  }, [isNight, quality.snowflakes]);

  const auroraGeometry = useMemo(() => {
    if (!weather.aurora) return null;
    const rows = 7;
    const cols = 64;
    const positions = [];
    const colors = [];
    const indices = [];
    const bottom = new THREE.Color("#22f5a8");
    const mid = new THREE.Color("#38bdf8");
    const top = new THREE.Color("#a855f7");
    const scratch = new THREE.Color();
    for (let ix = 0; ix <= cols; ix += 1) {
      const u = ix / cols;
      const x = (u - 0.5) * 4200;
      const wave = Math.sin(u * Math.PI * 3.2) * 130 + Math.sin(u * Math.PI * 7.1 + 1) * 55;
      for (let iy = 0; iy <= rows; iy += 1) {
        const v = iy / rows;
        const height = 140 + v * 620 + Math.sin(u * Math.PI * 5 + v * 2.2) * 70 * v;
        positions.push(x, height + wave * (0.3 + v * 0.7), Math.sin(u * Math.PI * 2.4) * 280);
        if (v < 0.45) scratch.copy(bottom).lerp(mid, v / 0.45);
        else scratch.copy(mid).lerp(top, (v - 0.45) / 0.55);
        colors.push(scratch.r, scratch.g, scratch.b);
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
    geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }, [weather.aurora]);

  useFrame((state, delta) => {
    const camera = state.camera;
    domeRef.current?.position.copy(camera.position);
    bodyRef.current?.position.copy(camera.position);
    starsRef.current?.position.copy(camera.position);
    if (starsRef.current) starsRef.current.rotation.y += delta * 0.008;
    if (auroraRef.current) {
      auroraRef.current.position.x = camera.position.x;
      auroraRef.current.position.z = camera.position.z - 1500;
      auroraRef.current.children.forEach((child, index) => {
        const material = child.material;
        if (material) material.opacity = (index === 0 ? 0.4 : 0.28) + Math.sin(state.clock.elapsedTime * 0.45 + index * 1.7) * 0.1;
      });
    }
  });

  return (
    <group>
      <mesh ref={domeRef} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[3600, 32, 20]} />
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
        <mesh position={sunDir.clone().multiplyScalar(3000)} renderOrder={-9}>
          <sphereGeometry args={[isNight ? 85 : 120, 24, 16]} />
          <meshBasicMaterial color={sky.sun} fog={false} toneMapped={false} />
        </mesh>
        <mesh position={sunDir.clone().multiplyScalar(2960)} renderOrder={-9}>
          <sphereGeometry args={[isNight ? 190 : 260, 20, 14]} />
          <meshBasicMaterial
            color={sky.sun}
            transparent
            opacity={isNight ? 0.16 : 0.2}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
            toneMapped={false}
          />
        </mesh>
      </group>

      {starsGeometry && (
        <points ref={starsRef} geometry={starsGeometry} frustumCulled={false} renderOrder={-8}>
          <pointsMaterial color="#e2efff" size={2.4} sizeAttenuation={false} transparent opacity={0.9} depthWrite={false} fog={false} toneMapped={false} />
        </points>
      )}

      {auroraGeometry && (
        <group ref={auroraRef} position={[0, 460, -1500]}>
          <mesh geometry={auroraGeometry} frustumCulled={false}>
            <meshBasicMaterial
              vertexColors
              transparent
              opacity={0.36}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              fog={false}
              toneMapped={false}
            />
          </mesh>
          <mesh geometry={auroraGeometry} position={[380, 150, -520]} rotation={[0, 0.2, 0.08]} scale={[0.82, 0.8, 1]} frustumCulled={false}>
            <meshBasicMaterial
              vertexColors
              transparent
              opacity={0.26}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              fog={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Falling snow, blizzard streaks or drifting cave embers rendered as one Points cloud. */
export function WeatherParticles({ map, geometry, quality }) {
  const weather = map.weather || {};
  const pointsRef = useRef(null);
  const envType = map.envType;
  const isCave = envType === "cave";
  const isBlizzard = weather.type === "blizzard";
  const isClear = weather.type === "clear";

  const count = Math.max(
    160,
    Math.round(
      2400
      * Math.max(0.12, weather.snowfall ?? 0.5)
      * (quality.snowflakes || 1)
      * (isBlizzard ? 1.45 : 1),
    ),
  );

  const { geometry: bufferGeometry, velocities, basePositions } = useMemo(() => {
    const seed = map.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const base = snowField(count, seed);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
    const rng = mulberry32(seed + 77);
    const vels = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      vels[i * 3] = (rng() - 0.5) * (isBlizzard ? 70 : 22);
      vels[i * 3 + 1] = isCave ? -(4 + rng() * 8) : (isClear ? 14 : 24) + rng() * 28;
      vels[i * 3 + 2] = (rng() - 0.5) * (isBlizzard ? 70 : 22);
    }
    return { geometry: geom, velocities: vels, basePositions: base };
  }, [count, isBlizzard, isCave, isClear, map.id]);

  const material = useMemo(() => new THREE.PointsMaterial({
    color: isCave ? "#7fe9ff" : isClear ? "#eef8ff" : "#ffffff",
    size: isCave ? 2.1 : isBlizzard ? 2.8 : 2.3,
    transparent: true,
    opacity: isCave ? 0.7 : isBlizzard ? 0.86 : isClear ? 0.55 : 0.82,
    depthWrite: false,
    sizeAttenuation: true,
    blending: isCave ? THREE.AdditiveBlending : THREE.NormalBlending,
    fog: !isCave,
  }), [isCave, isBlizzard, isClear]);

  useFrame((state, delta) => {
    const points = pointsRef.current;
    if (!points) return;
    const camera = state.camera;
    const attr = bufferGeometry.getAttribute("position");
    const array = attr.array;
    const dt = Math.min(0.05, delta);
    const wind = geometry.wind || { x: 0, z: 0, strength: 0 };
    const gust = isBlizzard ? 1 + Math.sin(state.clock.elapsedTime * 1.6) * 0.35 : 1;
    const windX = (wind.x || 0) * (isBlizzard ? 260 : 80) * gust;
    const windZ = (wind.z || 0) * (isBlizzard ? 160 : 50) * gust;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    for (let i = 0; i < count; i += 1) {
      const idx = i * 3;
      let x = array[idx] + (velocities[idx] + windX) * dt;
      let y = array[idx + 1] - velocities[idx + 1] * dt;
      let z = array[idx + 2] + (velocities[idx + 2] + windZ) * dt;
      const swirl = Math.sin(state.clock.elapsedTime * 1.2 + i * 0.37) * (isCave ? 6 : 14) * dt;
      x += swirl;
      z += swirl * 0.6;

      // Wrap particles in a 700-unit box that travels with the camera.
      if (x - cx > 350) x -= 700; else if (x - cx < -350) x += 700;
      if (z - cz > 350) z -= 700; else if (z - cz < -350) z += 700;
      const floor = cy - 60;
      const ceiling = cy + 190;
      if (y < floor) y += ceiling - floor; else if (y > ceiling) y -= ceiling - floor;
      array[idx] = x;
      array[idx + 1] = y;
      array[idx + 2] = z;
    }
    attr.needsUpdate = true;
    void basePositions;
  });

  useLayoutEffect(() => {
    pointsRef.current?.geometry.computeBoundingSphere();
  }, []);

  return <points ref={pointsRef} geometry={bufferGeometry} material={material} frustumCulled={false} renderOrder={5} />;
}
