import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getMapById } from "@snow-me-masti/shared";
import { SkyAndWeather } from "../../game3d/SkyAndWeather.jsx";
import { mulberry32 } from "../../game3d/builders.js";
import IntroSkater from "./IntroSkater.jsx";

const DURATION = 7.2;
const DRIFT_START = 1.85;
const DRIFT_END = 3.55;

// Skater path from uphill far background, carving toward camera then exiting right.
const PATH = [
  new THREE.Vector3(-34, 0, -108),
  new THREE.Vector3(-22, 0, -76),
  new THREE.Vector3(-6, 0, -44),
  new THREE.Vector3(14, 0, -8),
  new THREE.Vector3(34, 0, 32),
  new THREE.Vector3(52, 0, 72),
  new THREE.Vector3(58, 0, 92),
];

// Camera offsets relative to the skater: [right, up, ahead] in skater-local space.
// Positive "ahead" places the camera in front of the skater so they carve toward it.
const CAMERA_OFFSETS = [
  { t: 0, off: [14, 6.0, 48] },
  { t: 1.7, off: [-16, 5.4, 31] },
  { t: 2.9, off: [-26, 6.0, 6] },
  { t: 3.8, off: [-22, 5.6, -7] },
  { t: 4.9, off: [11, 7.2, -28] },
  { t: 6.1, off: [17, 5.6, 25] },
  { t: DURATION + 0.6, off: [14, 5.4, 29] },
];

function terrainY(x, z) {
  const slope = -0.15 * (z + 108);
  const rolling = 2.4 * Math.sin(x * 0.05 + 0.8) * Math.cos(z * 0.04 - 0.3) + 1.1 * Math.sin(x * 0.11 + z * 0.07);
  const hillL = 14 * Math.exp(-((x + 88) ** 2 + (z + 120) ** 2) / 5200);
  const hillR = 12 * Math.exp(-((x - 96) ** 2 + (z + 90) ** 2) / 4800);
  const edge = 0.0009 * x * x;
  return slope + rolling + hillL + hillR + edge;
}

function snowHeight(x, z) {
  // Flatten a groomed run corridor around the path so the board sits cleanly.
  let nearest = 0;
  let nearestDist = Infinity;
  const sampleCount = 90;
  for (let i = 0; i <= sampleCount; i += 1) {
    const t = i / sampleCount;
    const p = samplePoint(t);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < nearestDist) {
      nearestDist = d;
      nearest = terrainY(p.x, p.z);
    }
  }
  const corridor = Math.exp(-nearestDist / 900);
  return terrainY(x, z) * (1 - corridor * 0.82) + nearest * corridor * 0.82;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function skaterProgress(t) {
  // Accelerates into the drift, carries speed out, then eases to a stop.
  const accel = smoothstep(0, 1.5, t);
  const stop = 1 - smoothstep(4.7, DURATION - 0.35, t) * 0.96;
  return Math.min(1, (t / DURATION) * (0.28 + 0.72 * accel) * stop * 1.34);
}

function samplePoint(t) {
  const curve = new THREE.CatmullRomCurve3(PATH, false, "catmullrom", 0.35);
  return curve.getPointAt(Math.min(1, Math.max(0, t)));
}

function buildRibbon(points, width, lift, color) {
  const positions = [];
  const indices = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tangent = new THREE.Vector3().subVectors(next, prev);
    tangent.y = 0;
    tangent.normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const halfW = width * 0.5;
    const lx = p.x + side.x * halfW;
    const lz = p.z + side.z * halfW;
    const rx = p.x - side.x * halfW;
    const rz = p.z - side.z * halfW;
    positions.push(lx, snowHeight(lx, lz) + lift, lz);
    positions.push(rx, snowHeight(rx, rz) + lift, rz);
    if (i < points.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.04 }),
  );
}

function IntroTerrain() {
  const { terrain, run, runEdge, mountains, trees } = useMemo(() => {
    const size = 620;
    const segs = 120;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 40;
      const y = terrainY(x, z);
      pos.setXYZ(i, x, y, z);
      const shade = 0.86 + 0.14 * Math.min(1, Math.max(0, (y + 20) / 70));
      colors.push(0.92 * shade, 0.97 * shade, 1 * shade);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrainMesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 }),
    );
    terrainMesh.receiveShadow = true;

    const curvePts = [];
    for (let i = 0; i <= 90; i += 1) curvePts.push(samplePoint(i / 90));
    const runMesh = buildRibbon(curvePts, 13, 0.08, "#cbe6ff");
    runMesh.receiveShadow = true;
    const edgeA = buildRibbon(curvePts, 14.4, 0.06, "#7fc8f5");
    const edgeB = buildRibbon(curvePts, 11.6, 0.11, "#eaf6ff");

    const rng = mulberry32(20261226);
    const mountainGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: "#6d86a8", roughness: 0.92, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: "#eef7ff", roughness: 0.85, flatShading: true });
    for (let i = 0; i < 22; i += 1) {
      const angle = -Math.PI * 0.95 + (i / 21) * Math.PI * 1.9 + (rng() - 0.5) * 0.12;
      const radius = 190 + rng() * 120;
      const h = 74 + rng() * 95;
      const base = 42 + rng() * 46;
      const mx = Math.cos(angle) * radius;
      const mz = Math.sin(angle) * radius - 70;
      const baseGroup = new THREE.Group();
      baseGroup.position.set(mx, -18, mz);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(base, h, 7, 1), rockMat);
      rock.position.y = h / 2;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(base * 0.58, h * 0.5, 7, 1), snowMat);
      cap.position.y = h * 0.72;
      baseGroup.add(rock, cap);
      baseGroup.rotation.y = rng() * Math.PI;
      mountainGroup.add(baseGroup);
    }

    const treeGroup = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: "#3a2a22", roughness: 0.95 });
    const pineMat = new THREE.MeshStandardMaterial({ color: "#164237", roughness: 0.9, flatShading: true });
    const capMat = new THREE.MeshStandardMaterial({ color: "#e9f5ff", roughness: 0.85, flatShading: true });
    for (let i = 0; i < 46; i += 1) {
      const t = rng();
      const base = samplePoint(t);
      const side = rng() > 0.5 ? 1 : -1;
      const offset = 12 + rng() * 44;
      const tx = base.x + (rng() - 0.5) * 40 + side * offset;
      const tz = base.z + (rng() - 0.5) * 34;
      const scale = 0.8 + rng() * 0.9;
      const tree = new THREE.Group();
      tree.position.set(tx, snowHeight(tx, tz), tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), trunkMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      tree.add(trunk);
      for (let level = 0; level < 3; level += 1) {
        const r = (2.3 - level * 0.55) * scale;
        const hh = (3.5 - level * 0.55) * scale;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 8), pineMat);
        cone.position.y = 2 + level * 1.65 * scale + hh * 0.35;
        cone.castShadow = true;
        tree.add(cone);
        const snowCap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, hh * 0.5, 8), capMat);
        snowCap.position.y = cone.position.y + hh * 0.28;
        tree.add(snowCap);
      }
      tree.scale.setScalar(scale);
      tree.rotation.y = rng() * Math.PI;
      treeGroup.add(tree);
    }

    return { terrain: terrainMesh, run: runMesh, runEdge: [edgeA, edgeB], mountains: mountainGroup, trees: treeGroup };
  }, []);

  return (
    <group>
      <primitive object={terrain} />
      <primitive object={runEdge[0]} />
      <primitive object={runEdge[1]} />
      <primitive object={run} />
      <primitive object={mountains} />
      <primitive object={trees} />
    </group>
  );
}

function SprayParticles() {
  const count = 220;
  const ref = useRef(null);
  const data = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const particles = [];
    for (let i = 0; i < count; i += 1) {
      particles.push({ life: 99, max: 1, vx: 0, vy: 0, vz: 0 });
      positions[i * 3 + 1] = -999;
    }
    return { positions, particles, cursor: 0 };
  }, [count]);

  useFrame((state, delta) => {
    const points = ref.current;
    if (!points) return;
    const t = state.clock.elapsedTime;
    const skaterT = Math.min(DURATION, t);
    const drifting = skaterT > DRIFT_START && skaterT < DRIFT_END;
    const p = samplePoint(skaterProgress(skaterT));
    const y = snowHeight(p.x, p.z) + 0.4;
    const dt = Math.min(0.05, delta);

    if (drifting) {
      const bursts = 3;
      for (let b = 0; b < bursts; b += 1) {
        const idx = data.cursor;
        data.cursor = (data.cursor + 1) % count;
        const part = data.particles[idx];
        const side = (Math.random() - 0.5) * 2;
        part.life = 0;
        part.max = 0.55 + Math.random() * 0.65;
        part.vx = -8 + side * 10 + (Math.random() - 0.5) * 5;
        part.vy = 3.2 + Math.random() * 5.2;
        part.vz = -9 - Math.random() * 7;
        data.positions[idx * 3] = p.x + (Math.random() - 0.5) * 1.6;
        data.positions[idx * 3 + 1] = y + Math.random() * 0.5;
        data.positions[idx * 3 + 2] = p.z + (Math.random() - 0.5) * 1.6;
      }
    }

    for (let i = 0; i < count; i += 1) {
      const part = data.particles[i];
      if (part.life >= part.max) continue;
      part.life += dt;
      if (part.life >= part.max) {
        data.positions[i * 3 + 1] = -999;
        continue;
      }
      const drag = Math.exp(-dt * 1.5);
      part.vx *= drag;
      part.vz *= drag;
      part.vy -= 9.5 * dt;
      data.positions[i * 3] += part.vx * dt;
      data.positions[i * 3 + 1] += part.vy * dt;
      data.positions[i * 3 + 2] += part.vz * dt;
    }
    points.geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={0.95} transparent opacity={0.82} depthWrite={false} sizeAttenuation toneMapped={false} />
    </points>
  );
}

function IntroScene({ onProgress }) {
  const stateRef = useRef({
    t: 0,
    x: PATH[0].x,
    y: snowHeight(PATH[0].x, PATH[0].z),
    z: PATH[0].z,
    heading: 0,
    boardYaw: 0,
    drift: 0,
    speed: 0,
  });
  const camBuilt = useRef(false);
  const lastReport = useRef(0);
  const lastPos = useRef(new THREE.Vector3().copy(PATH[0]));
  const curve = useMemo(() => new THREE.CatmullRomCurve3(PATH, false, "catmullrom", 0.35), []);

  useFrame((state, delta) => {
    const s = stateRef.current;
    const dt = Math.min(0.05, delta);
    s.t = Math.min(DURATION, s.t + dt);
    const progress = skaterProgress(s.t);
    const point = curve.getPointAt(Math.max(0.0001, progress));
    const velocity = point.clone().sub(lastPos.current).divideScalar(Math.max(0.001, dt));
    const speed = velocity.length();
    const heading = Math.atan2(velocity.x, velocity.z);
    const drift = smoothstep(DRIFT_START - 0.25, DRIFT_START + 0.35, s.t) * (1 - smoothstep(DRIFT_END - 0.35, DRIFT_END + 0.25, s.t));
    s.x = point.x;
    s.z = point.z;
    s.y = snowHeight(point.x, point.z);
    s.heading = heading;
    s.boardYaw = heading + drift * 0.95;
    s.drift = drift;
    s.speed = speed;
    lastPos.current.copy(point);

    // Camera rig: orbit offsets relative to the skater so the rider always
    // stays framed while the terrain / fog scrolls past behind them.
    let a = CAMERA_OFFSETS[0];
    let b = CAMERA_OFFSETS[CAMERA_OFFSETS.length - 1];
    for (let i = 0; i < CAMERA_OFFSETS.length - 1; i += 1) {
      if (s.t >= CAMERA_OFFSETS[i].t && s.t <= CAMERA_OFFSETS[i + 1].t) {
        a = CAMERA_OFFSETS[i];
        b = CAMERA_OFFSETS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.t - a.t);
    const k = smoothstep(0, 1, (s.t - a.t) / span);
    const offRight = a.off[0] + (b.off[0] - a.off[0]) * k;
    const offUp = a.off[1] + (b.off[1] - a.off[1]) * k;
    const offAhead = a.off[2] + (b.off[2] - a.off[2]) * k;
    const fwdX = Math.sin(s.heading);
    const fwdZ = Math.cos(s.heading);
    const rightX = Math.cos(s.heading);
    const rightZ = -Math.sin(s.heading);
    const camX = s.x + rightX * offRight + fwdX * offAhead;
    const camZ = s.z + rightZ * offRight + fwdZ * offAhead;
    const camY = Math.max(s.y + offUp, snowHeight(camX, camZ) + 3.2);
    const cam = state.camera;
    if (!camBuilt.current) {
      camBuilt.current = true;
      cam.position.set(camX, camY, camZ);
      cam.userData.look = new THREE.Vector3(s.x, s.y + 2.6, s.z);
    }
    cam.position.x += (camX - cam.position.x) * Math.min(1, dt * 11);
    cam.position.y += (camY - cam.position.y) * Math.min(1, dt * 11);
    cam.position.z += (camZ - cam.position.z) * Math.min(1, dt * 11);

    const targetX = s.x + fwdX * 1.6;
    const targetY = s.y + 3.4;
    const targetZ = s.z + fwdZ * 1.6;
    cam.userData.look.x += (targetX - cam.userData.look.x) * Math.min(1, dt * 12);
    cam.userData.look.y += (targetY - cam.userData.look.y) * Math.min(1, dt * 12);
    cam.userData.look.z += (targetZ - cam.userData.look.z) * Math.min(1, dt * 12);
    cam.lookAt(cam.userData.look);

    const targetFov = 44 + Math.min(16, speed * 0.55) + drift * 4;
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 2.2);
    cam.updateProjectionMatrix();

    if (onProgress && s.t - lastReport.current > 0.05) {
      lastReport.current = s.t;
      onProgress(Math.min(1, s.t / DURATION));
    }
  });

  return (
    <>
      <Suspense fallback={null}>
        <IntroSkater stateRef={stateRef} />
      </Suspense>
      <SprayParticles />
    </>
  );
}

/**
 * Full-screen cinematic opening: a 3D boy skater accelerates out of the
 * mountain fog, throws a sideways carve with snow spray, then settles into an
 * idle loop while the camera follows and the logo reveals. Skippable at any time.
 */
export default function CinematicIntro({ onFinish }) {
  const map = getMapById("alpine-mountain-rush");
  const progressRef = useRef(null);
  const doneRef = useRef(false);

  function finish() {
    if (doneRef.current) return;
    doneRef.current = true;
    onFinish?.();
  }

  function handleProgress(value) {
    if (progressRef.current) progressRef.current.style.transform = `scaleX(${value})`;
    if (value >= 1) finish();
  }

  return (
    <div className="cinematic-intro" role="dialog" aria-label="Snow Me Masti cinematic intro">
      <div className="intro-stage">
        <Canvas
          dpr={[1, 1.75]}
          shadows="soft"
          gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
          camera={{ fov: 46, near: 0.3, far: 900, position: [16, 14, 42] }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.08;
            gl.outputColorSpace = THREE.SRGBColorSpace;
          }}
        >
          <color attach="background" args={["#7fa8d8"]} />
          <fogExp2 attach="fog" args={["#9ec2ea", 0.0062]} />
          <hemisphereLight args={["#d9ecff", "#48628a", 1.05]} />
          <directionalLight
            color="#fff0d2"
            intensity={3.1}
            position={[-70, 110, 50]}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-camera-left={-90}
            shadow-camera-right={90}
            shadow-camera-top={90}
            shadow-camera-bottom={-90}
            shadow-camera-far={400}
            shadow-bias={-0.0004}
          />
          <SkyAndWeather map={map} quality={{ snowflakes: 1, shadows: true }} />
          <IntroTerrain />
          <IntroScene onProgress={handleProgress} />
        </Canvas>
      </div>

      <div className="intro-vignette" aria-hidden="true" />
      <div className="intro-flash" aria-hidden="true" />

      <div className="intro-logo">
        <span className="intro-logo-mark">❄</span>
        <h1>
          SNOW ME <em>MASTI</em>
        </h1>
        <p>3D MULTIPLAYER SNOW RACING</p>
      </div>

      <button type="button" className="intro-skip" onClick={finish}>
        Skip intro
      </button>

      <div className="intro-timeline" aria-hidden="true">
        <div className="intro-progress" ref={progressRef} />
      </div>
      <span className="intro-caption">Alpine Mountain Rush · carving in…</span>
    </div>
  );
}
