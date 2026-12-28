import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  buildDownhillStructures,
  buildTerrainGeometry,
  buildTrackGeometry,
  buildWedgeGeometry,
  lakePlaneY,
  mulberry32,
  scatterScenery,
  hashString,
  terrainHeightAt,
  TAU,
} from "./builders.js";

// ---------- shared geometries / textures (created lazily, reused by preset) ----------

let cachedTreeGeometry = null;
let cachedWedgeGeometry = null;
let cachedCheckerTexture = null;

function treeGeometry() {
  if (cachedTreeGeometry) return cachedTreeGeometry;
  const layers = [
    { y: 5, radius: 7.2, height: 13 },
    { y: 12.5, radius: 5.4, height: 11.5 },
    { y: 19, radius: 3.5, height: 9.5 },
  ];
  const trunk = new THREE.CylinderGeometry(1.2, 1.7, 5.5, 6).translate(0, 2.75, 0);
  const cones = layers.map((layer) => new THREE.ConeGeometry(layer.radius, layer.height, 7, 1).translate(0, layer.y, 0));
  cachedTreeGeometry = mergeGeometries([trunk, ...cones]);
  cachedTreeGeometry.computeVertexNormals();
  return cachedTreeGeometry;
}

function wedgeGeometry() {
  if (!cachedWedgeGeometry) cachedWedgeGeometry = buildWedgeGeometry(82, 52, 16);
  return cachedWedgeGeometry;
}

function checkerTexture() {
  if (cachedCheckerTexture) return cachedCheckerTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillRect(32, 32, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  cachedCheckerTexture = texture;
  return texture;
}

function useDispose(resource) {
  useEffect(() => () => resource?.dispose?.(), [resource]);
}

// ---------- terrain, ribbon and lake ----------

function Terrain({ map, geometry, quality }) {
  const terrainGeometry = useMemo(
    () => buildTerrainGeometry(map, geometry, quality.terrainSegments),
    [map, geometry, quality.terrainSegments],
  );
  useDispose(terrainGeometry);
  return (
    <mesh geometry={terrainGeometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.96} metalness={0} />
    </mesh>
  );
}

function TrackRibbon({ map, geometry }) {
  const ribbon = useMemo(() => buildTrackGeometry(map, geometry), [map, geometry]);
  useDispose(ribbon);
  return (
    <mesh geometry={ribbon} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.58} metalness={0.04} side={THREE.DoubleSide} />
    </mesh>
  );
}

function LakePlane({ map }) {
  const y = lakePlaneY();
  if (map.envType !== "lake") return null;
  return (
    <group position={[0, y, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4200, 4200, 1, 1]} />
        <meshStandardMaterial
          color="#6fcdf5"
          roughness={0.14}
          metalness={0.55}
          transparent
          opacity={0.78}
          emissive="#1c6ea8"
          emissiveIntensity={0.28}
        />
      </mesh>
      {/* Bright ice patches drifting under the surface to break up the mirror. */}
      {[
        [-620, -240, 260, 110],
        [420, 310, 340, 140],
        [140, -520, 220, 90],
        [-260, 540, 300, 120],
      ].map(([x, z, w, d], index) => (
        <mesh key={index} position={[x, 0.3, z]} rotation={[-Math.PI / 2, 0, index * 0.7]} receiveShadow>
          <circleGeometry args={[Math.max(w, d) * 0.5, 18]} />
          <meshStandardMaterial color="#d9f5ff" roughness={0.08} metalness={0.2} transparent opacity={0.42} />
        </mesh>
      ))}
    </group>
  );
}

// ---------- obstacle props ----------

function PineProp({ obstacle, map, shadows }) {
  return (
    <group position={[obstacle.x, obstacle.y + 0.2, obstacle.z]} rotation={[0, obstacle.offset * 0.37, 0]} scale={obstacle.radius / 21}>
      <mesh position={[0, 5, 0]}>
        <cylinderGeometry args={[2.2, 2.9, 10, 7]} />
        <meshStandardMaterial color="#5b3a22" roughness={0.9} />
      </mesh>
      <mesh position={[0, 15, 0]} castShadow={shadows}>
        <coneGeometry args={[11.5, 18, 8]} />
        <meshStandardMaterial color={map.theme.tree} roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 25, 0]} castShadow={shadows}>
        <coneGeometry args={[8.4, 15, 8]} />
        <meshStandardMaterial color={map.theme.tree} roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 33.5, 0]} castShadow={shadows}>
        <coneGeometry args={[5.6, 12, 8]} />
        <meshStandardMaterial color="#eef7ff" roughness={0.8} flatShading />
      </mesh>
    </group>
  );
}

function RockProp({ obstacle, map, shadows }) {
  const radius = obstacle.radius;
  return (
    <group position={[obstacle.x, obstacle.y + radius * 0.62, obstacle.z]} rotation={[0.3, obstacle.offset, 0.15]}>
      <mesh castShadow={shadows} receiveShadow={shadows}>
        <dodecahedronGeometry args={[radius * 0.92, 0]} />
        <meshStandardMaterial color={map.envType === "cave" ? "#4b6488" : "#7d8ea8"} roughness={0.92} flatShading />
      </mesh>
      <mesh position={[radius * 0.12, radius * 0.62, -radius * 0.1]} scale={[0.72, 0.36, 0.72]}>
        <dodecahedronGeometry args={[radius * 0.92, 0]} />
        <meshStandardMaterial color="#f4faff" roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

function IceProp({ obstacle, map }) {
  const radius = obstacle.radius;
  return (
    <group position={[obstacle.x, obstacle.y + radius * 1.05, obstacle.z]}>
      <mesh castShadow>
        <octahedronGeometry args={[radius, 0]} />
        <meshStandardMaterial
          color="#a5f3fc"
          emissive="#22d3ee"
          emissiveIntensity={map.weather?.night ? 1.15 : 0.65}
          roughness={0.12}
          metalness={0.25}
          transparent
          opacity={0.86}
          flatShading
        />
      </mesh>
      <mesh position={[radius * 0.5, -radius * 0.35, radius * 0.25]} scale={0.5}>
        <octahedronGeometry args={[radius, 0]} />
        <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.7} roughness={0.14} transparent opacity={0.8} flatShading />
      </mesh>
    </group>
  );
}

function CrystalProp({ obstacle, map }) {
  const radius = obstacle.radius;
  return (
    <group position={[obstacle.x, obstacle.y + radius * 0.9, obstacle.z]}>
      <mesh castShadow>
        <coneGeometry args={[radius * 0.6, radius * 1.9, 5]} />
        <meshStandardMaterial
          color={map.envType === "cave" ? "#c4b5fd" : "#a5f3fc"}
          emissive={map.envType === "cave" ? "#7c3aed" : "#38bdf8"}
          emissiveIntensity={1.1}
          roughness={0.15}
          transparent
          opacity={0.88}
          flatShading
        />
      </mesh>
      <mesh position={[radius * 0.5, -radius * 0.2, radius * 0.2]} rotation={[0.35, 0, -0.3]}>
        <coneGeometry args={[radius * 0.38, radius * 1.25, 5]} />
        <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={1.1} roughness={0.15} transparent opacity={0.85} flatShading />
      </mesh>
    </group>
  );
}

function SnowmanProp({ obstacle }) {
  return (
    <group position={[obstacle.x, obstacle.y, obstacle.z]} rotation={[0, obstacle.offset * 0.2, 0]} scale={obstacle.radius / 21}>
      <mesh position={[0, 8, 0]} castShadow>
        <sphereGeometry args={[8, 14, 10]} />
        <meshStandardMaterial color="#f6fbff" roughness={0.85} />
      </mesh>
      <mesh position={[0, 20, 0]} castShadow>
        <sphereGeometry args={[6, 14, 10]} />
        <meshStandardMaterial color="#f6fbff" roughness={0.85} />
      </mesh>
      <mesh position={[0, 29.4, 0]} castShadow>
        <sphereGeometry args={[4.4, 14, 10]} />
        <meshStandardMaterial color="#f6fbff" roughness={0.85} />
      </mesh>
      <mesh position={[4.2, 29.2, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[1.1, 4.2, 6]} />
        <meshStandardMaterial color="#fb923c" roughness={0.5} />
      </mesh>
      <mesh position={[0, 34.4, 0]}>
        <cylinderGeometry args={[3, 3, 4.6, 10]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 32, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[5.4, 5.4, 0.8, 12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Obstacles({ map, geometry, quality }) {
  const shadows = Boolean(quality.shadows);
  return (
    <group>
      {geometry.obstacles.map((obstacle) => {
        if (obstacle.kind === "pine") return <PineProp key={obstacle.id} obstacle={obstacle} map={map} shadows={shadows} />;
        if (obstacle.kind === "ice") return <IceProp key={obstacle.id} obstacle={obstacle} map={map} />;
        if (obstacle.kind === "crystal") return <CrystalProp key={obstacle.id} obstacle={obstacle} map={map} />;
        if (obstacle.kind === "snowman") return <SnowmanProp key={obstacle.id} obstacle={obstacle} />;
        return <RockProp key={obstacle.id} obstacle={obstacle} map={map} shadows={shadows} />;
      })}
    </group>
  );
}

// ---------- boost pads, ramps, gates ----------

function BoostPad({ pad, index }) {
  const ringRef = useRef(null);
  const glowRef = useRef(null);
  const phase = index * 1.7;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + phase);
    if (glowRef.current) {
      glowRef.current.opacity = 0.34 + pulse * 0.32;
      glowRef.current.scale.setScalar(0.88 + pulse * 0.16);
    }
    if (ringRef.current) ringRef.current.rotation.z = t * 0.9 + phase;
  });
  return (
    <group position={[pad.x, pad.y + 0.6, pad.z]} rotation={[0, -pad.heading, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[pad.radius, 28]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[pad.radius - 4, pad.radius, 32]} />
        <meshBasicMaterial color="#fff7c2" transparent opacity={0.85} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[pad.radius * 0.5, pad.radius * 0.62, 24, 1, 0, Math.PI * 1.35]} />
        <meshBasicMaterial color="#fef08a" transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {[-12, 8].map((offset) => (
        <mesh key={offset} position={[offset, 0.6, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[8, 13, 3]} />
          <meshBasicMaterial color="#fffbeb" transparent opacity={0.86} toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={glowRef} position={[0, 1.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[pad.radius * 0.82, 24]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Ramps({ geometry }) {
  const wedge = wedgeGeometry();
  return (
    <group>
      {geometry.ramps.map((ramp) => (
        <group key={ramp.id} position={[ramp.x, ramp.y + 0.4, ramp.z]} rotation={[0, -ramp.heading + Math.PI, 0]}>
          <mesh geometry={wedge} castShadow receiveShadow>
            <meshStandardMaterial color="#dbeafe" roughness={0.38} metalness={0.08} flatShading />
          </mesh>
          <mesh geometry={wedge} scale={[0.94, 1.03, 0.86]} position={[0, 0.05, 0]}>
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.45} roughness={0.3} flatShading transparent opacity={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function GateArch({ geometry, s, type }) {
  const point = useMemo(() => geometry.pointAt(s, 0), [geometry, s]);
  const halfWidth = geometry.halfWidth + 9;
  // Arches must clear the chase camera (about 46 above the snow, plus bob and
  // airborne lift) so the camera never clips through the crossbeam mid-race.
  const postHeight = type === "finish" ? 60 : type === "start" ? 56 : 54;
  const isStart = type === "start";
  const isFinish = type === "finish";
  const accent = isStart ? "#f8fafc" : isFinish ? "#fde047" : type === "lap" ? "#fde047" : "#67e8f9";
  const bannerW = halfWidth * 2 + 8;
  const textures = useMemo(() => {
    if (!isStart && !isFinish) return null;
    const source = checkerTexture();
    const banner = source.clone();
    banner.repeat.set(Math.max(2, Math.round(bannerW / 24)), 1);
    banner.needsUpdate = true;
    const strip = source.clone();
    strip.repeat.set(isFinish ? 3 : 2, Math.max(4, Math.round((halfWidth * 2) / 6)));
    strip.needsUpdate = true;
    return { banner, strip };
  }, [isStart, isFinish, bannerW, halfWidth]);
  useEffect(() => () => {
    textures?.banner.dispose();
    textures?.strip.dispose();
  }, [textures]);
  return (
    <group position={[point.x, point.y + 0.2, point.z]} rotation={[0, -point.heading, 0]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * halfWidth]}>
          <mesh position={[0, postHeight / 2, 0]} castShadow>
            <boxGeometry args={[4.6, postHeight, 4.6]} />
            <meshStandardMaterial color={isStart ? "#e2e8f0" : "#1e293b"} roughness={0.5} metalness={0.3} />
          </mesh>
          <mesh position={[0, postHeight + 3, 0]}>
            <sphereGeometry args={[3.6, 12, 10]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} roughness={0.2} />
          </mesh>
        </group>
      ))}
      {/* Top beam */}
      <mesh position={[0, postHeight + 9, 0]} castShadow>
        <boxGeometry args={[5.5, 9, bannerW]} />
        <meshStandardMaterial color={isStart ? "#0f172a" : "#0b1b36"} roughness={0.5} metalness={0.25} />
      </mesh>
      {isStart ? (
        <>
          <mesh position={[3.2, postHeight + 9, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[bannerW - 8, 7.4]} />
            <meshBasicMaterial map={textures.banner} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position={[-3.2, postHeight + 9, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[bannerW - 8, 7.4]} />
            <meshBasicMaterial map={textures.banner} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          {/* Checkered start strip painted on the snow ribbon */}
          <mesh position={[0, 0.55, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[11, halfWidth * 2]} />
            <meshBasicMaterial
              map={textures.strip}
              toneMapped={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
          {/* Flags */}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0, postHeight + 18, side * halfWidth]} rotation={[0, 0, 0]}>
              <coneGeometry args={[3.2, 9, 4]} />
              <meshStandardMaterial color="#ff5a36" emissive="#ff5a36" emissiveIntensity={0.5} roughness={0.4} flatShading />
            </mesh>
          ))}
        </>
      ) : isFinish ? (
        <>
          <mesh position={[3.2, postHeight + 9, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[bannerW - 8, 7.4]} />
            <meshBasicMaterial map={textures.banner} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position={[-3.2, postHeight + 9, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[bannerW - 8, 7.4]} />
            <meshBasicMaterial map={textures.banner} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          {/* Gold trim rails frame the checkered finish banner without hiding it. */}
          {[-1, 1].map((edge) => (
            <mesh key={edge} position={[0, postHeight + 9 + edge * 5.2, 0]} castShadow>
              <boxGeometry args={[6.8, 1.3, bannerW + 4]} />
              <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={0.9} roughness={0.28} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0, 0.55, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[14, halfWidth * 2]} />
            <meshBasicMaterial map={textures.strip} toneMapped={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, postHeight + 18, side * halfWidth]}>
              <mesh>
                <sphereGeometry args={[4.6, 12, 10]} />
                <meshStandardMaterial color="#fde047" emissive="#fde047" emissiveIntensity={1.7} roughness={0.2} />
              </mesh>
              <mesh position={[0, -12, 0]}>
                <coneGeometry args={[5.2, 15, 4]} />
                <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.7} roughness={0.35} flatShading />
              </mesh>
            </group>
          ))}
        </>
      ) : (
        <>
          <mesh position={[0, postHeight + 9, 0]}>
            <boxGeometry args={[5.8, 3.2, bannerW - 2]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.35} roughness={0.25} toneMapped={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0, postHeight - 10, side * (halfWidth - 3)]}>
              <sphereGeometry args={[2.4, 10, 8]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} roughness={0.2} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}

function Gates({ geometry }) {
  if (geometry.downhill) {
    const checkpoints = geometry.checkpoints || [];
    return (
      <group>
        <GateArch geometry={geometry} s={geometry.startLineS ?? 0.06} type="start" />
        {checkpoints.map((s, index) => (
          <GateArch key={`checkpoint-${index}`} geometry={geometry} s={s} type="checkpoint" />
        ))}
        <GateArch geometry={geometry} s={geometry.finishLineS ?? 0.975} type="finish" />
      </group>
    );
  }
  return (
    <group>
      <GateArch geometry={geometry} s={0} type="start" />
      <GateArch geometry={geometry} s={0.25} type="checkpoint" />
      <GateArch geometry={geometry} s={0.5} type="lap" />
      <GateArch geometry={geometry} s={0.75} type="checkpoint" />
    </group>
  );
}

// ---------- downhill landmarks: lake, bridges, cabins, finish stadium ----------

function DownhillLake({ lake }) {
  if (!lake) return null;
  const rng = mulberry32(hashString("frozen-valley-lake"));
  const patches = Array.from({ length: 9 }, () => ({
    x: (rng() - 0.5) * lake.width * 0.72,
    z: (rng() - 0.5) * lake.depth * 0.68,
    rx: 50 + rng() * 110,
    rz: 22 + rng() * 55,
    rot: rng() * Math.PI,
    tone: rng() > 0.5 ? "#d9f5ff" : "#7dd3fc",
  }));
  const cracks = Array.from({ length: 12 }, () => ({
    x: (rng() - 0.5) * lake.width * 0.6,
    z: (rng() - 0.5) * lake.depth * 0.55,
    len: 40 + rng() * 100,
    rot: rng() * Math.PI,
  }));
  return (
    <group position={[lake.x, lake.y, lake.z]} rotation={[0, -lake.heading, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[lake.width, lake.depth]} />
        <meshStandardMaterial
          color="#63c7f2"
          roughness={0.1}
          metalness={0.55}
          transparent
          opacity={0.86}
          emissive="#1d6fb0"
          emissiveIntensity={0.34}
        />
      </mesh>
      {patches.map((patch, index) => (
        <mesh
          key={`patch-${index}`}
          position={[patch.x, 0.25, patch.z]}
          rotation={[-Math.PI / 2, 0, patch.rot]}
          scale={[patch.rx, patch.rz, 1]}
        >
          <circleGeometry args={[1, 22]} />
          <meshStandardMaterial color={patch.tone} roughness={0.07} metalness={0.2} transparent opacity={0.4} />
        </mesh>
      ))}
      {cracks.map((crack, index) => (
        <mesh key={`crack-${index}`} position={[crack.x, 0.35, crack.z]} rotation={[0, crack.rot, 0]}>
          <boxGeometry args={[crack.len, 0.12, 1.1]} />
          <meshBasicMaterial color="#e8f8ff" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function WoodenBridge({ bridge }) {
  const railPosts = useMemo(() => {
    const posts = [];
    const step = 6.5;
    const start = -bridge.length / 2;
    for (let x = start; x <= bridge.length / 2 + 0.1; x += step) {
      posts.push(x);
    }
    return posts;
  }, [bridge.length]);
  const halfW = bridge.width / 2;
  return (
    <group position={[bridge.x, bridge.y + 0.32, bridge.z]} rotation={[0, -bridge.heading, 0]}>
      {/* timber deck */}
      <mesh receiveShadow castShadow>
        <boxGeometry args={[bridge.length, 0.7, bridge.width]} />
        <meshStandardMaterial color="#7c4a2c" roughness={0.86} />
      </mesh>
      {[-0.28, 0, 0.28].map((offset) => (
        <mesh key={offset} position={[0, 0.4, offset * bridge.width]}>
          <boxGeometry args={[bridge.length * 0.96, 0.12, 2.2]} />
          <meshStandardMaterial color="#a97142" roughness={0.82} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * (halfW - 1.4)]}>
          <mesh position={[0, 3.4, 0]} castShadow>
            <boxGeometry args={[bridge.length + 2, 1.6, 1.6]} />
            <meshStandardMaterial color="#8a5631" roughness={0.84} />
          </mesh>
          {railPosts.map((x) => (
            <mesh key={x} position={[x, 2.1, 0]} castShadow>
              <boxGeometry args={[1.5, 5.4, 1.5]} />
              <meshStandardMaterial color="#5f3820" roughness={0.88} />
            </mesh>
          ))}
          {railPosts.slice(0, -1).map((x) => (
            <mesh key={`brace-${x}`} position={[x + 3.25, 2.4, 0]} rotation={[0, 0, x % 13 === 0 ? 0.55 : -0.55]}>
              <boxGeometry args={[8.2, 0.9, 0.9]} />
              <meshStandardMaterial color="#9b6639" roughness={0.85} />
            </mesh>
          ))}
          {/* support piers */}
          {[-0.34, 0.34].map((offset) => (
            <mesh key={`pier-${offset}`} position={[offset * bridge.length, -16, 0]}>
              <boxGeometry args={[3.2, 34, 3.2]} />
              <meshStandardMaterial color="#4f301c" roughness={0.92} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function DownhillCabin({ cabin }) {
  return (
    <group position={[cabin.x, cabin.groundY, cabin.z]} rotation={[0, -cabin.heading, 0]} scale={cabin.scale}>
      <mesh position={[0, 7, 0]} castShadow receiveShadow>
        <boxGeometry args={[20, 14, 15]} />
        <meshStandardMaterial color="#6b4228" roughness={0.9} />
      </mesh>
      {/* stacked log courses */}
      {[2.2, 6.2, 10.2].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[20.6, 0.7, 15.5]} />
          <meshStandardMaterial color="#4c2e1b" roughness={0.92} />
        </mesh>
      ))}
      {/* pitched snow-laden roof */}
      <mesh position={[0, 17.4, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[16.4, 10.5, 4]} />
        <meshStandardMaterial color="#5a3520" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[0, 20.2, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[15.2, 7.6, 4]} />
        <meshStandardMaterial color="#f3f9ff" roughness={0.85} flatShading />
      </mesh>
      {/* chimney */}
      <mesh position={[6.2, 21.5, -2]} castShadow>
        <boxGeometry args={[2.4, 8, 2.4]} />
        <meshStandardMaterial color="#6e7b8c" roughness={0.9} />
      </mesh>
      <mesh position={[6.2, 25.8, -2]}>
        <boxGeometry args={[3, 0.8, 3]} />
        <meshStandardMaterial color="#f4faff" roughness={0.85} />
      </mesh>
      {/* door and warm lit windows */}
      <mesh position={[-3.5, 4.7, 7.65]}>
        <boxGeometry args={[3.8, 8.2, 0.5]} />
        <meshStandardMaterial color="#3e2414" roughness={0.8} />
      </mesh>
      {[
        { position: [3.6, 8.2, 7.65], rotation: [0, 0, 0] },
        { position: [-5.8, 8.2, 7.65], rotation: [0, 0, 0] },
        { position: [10.15, 8.2, 0.5], rotation: [0, Math.PI / 2, 0] },
      ].map((pane, index) => (
        <mesh key={index} position={pane.position} rotation={pane.rotation}>
          <planeGeometry args={[3.4, 3.4]} />
          <meshStandardMaterial
            color="#ffd78a"
            emissive="#ffb347"
            emissiveIntensity={1.7}
            roughness={0.3}
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* snow drift along the base */}
      <mesh position={[0, 0.6, 8.4]} scale={[1.25, 0.45, 0.7]}>
        <sphereGeometry args={[9, 12, 8]} />
        <meshStandardMaterial color="#eaf4ff" roughness={0.92} />
      </mesh>
    </group>
  );
}

function DownhillStand({ stand }) {
  const crowd = useMemo(() => {
    const rng = mulberry32(hashString(stand.id));
    const palette = ["#ff5a36", "#38bdf8", "#fde047", "#f8fafc", "#7dd3fc", "#fb923c", "#a7f3d0"];
    const people = [];
    for (let row = 0; row < stand.rows; row += 1) {
      const count = Math.floor(stand.length / 4.6);
      for (let i = 0; i < count; i += 1) {
        if (rng() < 0.28) continue;
        people.push({
          x: -stand.length / 2 + 2.4 + i * 4.6,
          y: 2.7 + row * 2.4 + 1.5,
          z: stand.side * (1.4 + row * 3.2),
          color: palette[Math.floor(rng() * palette.length)],
          height: 3.1 + rng() * 0.8,
        });
      }
    }
    return people;
  }, [stand]);
  return (
    <group position={[stand.x, stand.y + 0.2, stand.z]} rotation={[0, -stand.heading, 0]}>
      <mesh position={[0, 1, 0]} receiveShadow>
        <boxGeometry args={[stand.length + 8, 1.8, stand.depth]} />
        <meshStandardMaterial color="#10325c" roughness={0.7} metalness={0.15} />
      </mesh>
      {Array.from({ length: stand.rows }, (_, row) => {
        const z = stand.side * (1.4 + row * 3.2);
        return (
          <group key={row} position={[0, 2.4 + row * 2.4, z]}>
            <mesh position={[0, -1.1, 0]} castShadow>
              <boxGeometry args={[stand.length, 2.2, 3.1]} />
              <meshStandardMaterial color={row % 2 === 0 ? "#1c4d8c" : "#163e73"} roughness={0.66} />
            </mesh>
            <mesh position={[0, 0.4, -stand.side * 1.2]}>
              <boxGeometry args={[stand.length, 0.8, 0.7]} />
              <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.55} roughness={0.4} />
            </mesh>
          </group>
        );
      })}
      {crowd.map((person, index) => (
        <mesh key={index} position={[person.x, person.y, person.z]}>
          <boxGeometry args={[1.5, person.height, 1.5]} />
          <meshStandardMaterial color={person.color} roughness={0.7} />
        </mesh>
      ))}
      {/* canopy and light bars */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (stand.length / 2 - 1), 16, 0]} castShadow>
          <boxGeometry args={[2, 30, 2]} />
          <meshStandardMaterial color="#2c4a70" roughness={0.5} metalness={0.45} />
        </mesh>
      ))}
      <mesh position={[0, 30, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <boxGeometry args={[stand.length + 3, 1.4, stand.depth + 5]} />
        <meshStandardMaterial color="#0f2f57" roughness={0.55} metalness={0.25} />
      </mesh>
      <mesh position={[0, 28.8, 0]}>
        <boxGeometry args={[stand.length - 4, 0.7, 1.6]} />
        <meshStandardMaterial color="#fff3c4" emissive="#ffd27a" emissiveIntensity={1.6} roughness={0.3} toneMapped={false} />
      </mesh>
    </group>
  );
}

function DownhillFlag({ flag }) {
  return (
    <group position={[flag.x, flag.y, flag.z]}>
      <mesh position={[0, 13, 0]}>
        <cylinderGeometry args={[0.55, 0.8, 26, 6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.5} metalness={0.35} />
      </mesh>
      <mesh position={[0, 24.5, 0]}>
        <sphereGeometry args={[1.9, 10, 8]} />
        <meshStandardMaterial color="#fde047" emissive="#fde047" emissiveIntensity={1.1} roughness={0.3} />
      </mesh>
      <mesh position={[0, 19, 0]} rotation={[0, 0, 0]}>
        <coneGeometry args={[3.2, 9, 4]} />
        <meshStandardMaterial color={flag.color} emissive={flag.color} emissiveIntensity={0.45} roughness={0.42} flatShading />
      </mesh>
    </group>
  );
}

function FinishPlaza({ plaza }) {
  if (!plaza) return null;
  return (
    <group position={[plaza.x, plaza.y + 0.16, plaza.z]} rotation={[0, -plaza.heading, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[plaza.radius, 48]} />
        <meshStandardMaterial color="#bfe6ff" roughness={0.28} metalness={0.18} emissive="#2b7fc4" emissiveIntensity={0.22} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        <ringGeometry args={[plaza.radius * 0.52, plaza.radius * 0.6, 48]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.9} roughness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.24, 0]}>
        <ringGeometry args={[plaza.radius * 0.24, plaza.radius * 0.29, 40]} />
        <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={0.9} roughness={0.25} />
      </mesh>
    </group>
  );
}

function DownhillStructures({ map, geometry }) {
  const structures = useMemo(() => buildDownhillStructures(map, geometry), [map, geometry]);
  if (!geometry.downhill) return null;
  return (
    <group>
      <DownhillLake lake={structures.lake} />
      {structures.bridges.map((bridge) => (
        <WoodenBridge key={bridge.id} bridge={bridge} />
      ))}
      {structures.cabins.map((cabin) => (
        <DownhillCabin key={cabin.id} cabin={cabin} />
      ))}
      {structures.stands.map((stand) => (
        <DownhillStand key={stand.id} stand={stand} />
      ))}
      {structures.flags.map((flag) => (
        <DownhillFlag key={flag.id} flag={flag} />
      ))}
      <FinishPlaza plaza={structures.finishPlaza} />
    </group>
  );
}

// ---------- instanced scenery ----------

function transformForPine(dummy, tree) {
  dummy.position.set(tree.x, tree.y - 0.5, tree.z);
  dummy.rotation.set(0, tree.rotation, 0);
  dummy.scale.set(tree.scale * 1.15, tree.scale * (0.9 + (tree.tint - 0.8) * 1.2), tree.scale * 1.15);
}

function transformForRock(dummy, rock) {
  dummy.position.set(rock.x, rock.y + rock.scale * 4, rock.z);
  dummy.rotation.set(rock.tilt, rock.rotation, rock.tilt * 0.6);
  dummy.scale.set(rock.scale * 12, rock.scale * 8.5, rock.scale * 10.5);
}

function transformForCrystal(dummy, crystal) {
  dummy.position.set(crystal.x, crystal.y + crystal.scale * 10, crystal.z);
  dummy.rotation.set(crystal.tilt, crystal.rotation, crystal.tilt * 0.5);
  dummy.scale.set(crystal.scale * 6.5, crystal.scale * 18, crystal.scale * 6.5);
}

function transformForBush(dummy, bush) {
  dummy.position.set(bush.x, bush.y + 3.2, bush.z);
  dummy.rotation.set(0, bush.rotation, 0);
  dummy.scale.set(bush.scale * 8.5, bush.scale * 4.2, bush.scale * 8.5);
}

function transformForIceSpike(dummy, spike) {
  dummy.position.set(spike.x, spike.y + spike.scale * 12, spike.z);
  dummy.rotation.set(spike.tilt, spike.rotation, spike.tilt * 0.7);
  dummy.scale.set(spike.scale * 6.5, spike.scale * 26, spike.scale * 6.5);
}

function transformForMountain(dummy, mountain) {
  dummy.position.set(mountain.x, mountain.y + mountain.height * 0.5, mountain.z);
  dummy.rotation.set(0, mountain.rotation, 0);
  dummy.scale.set(mountain.radius, mountain.height, mountain.radius);
}

function transformForSnowCap(dummy, mountain) {
  dummy.position.set(mountain.x, mountain.y + mountain.height * 0.82, mountain.z);
  dummy.rotation.set(0, mountain.rotation + 0.3, 0);
  dummy.scale.set(mountain.radius * 0.36, mountain.height * 0.36, mountain.radius * 0.36);
}

function transformForLampPost(dummy, lamp) {
  const height = Math.max(12, lamp.topY - lamp.baseY + 4);
  dummy.position.set(lamp.x, lamp.baseY + height / 2, lamp.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, height, 1);
}

function transformForLampOrb(dummy, lamp) {
  dummy.position.set(lamp.x, Math.max(lamp.topY, lamp.baseY + 16) + 2, lamp.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
}

function setInstances(mesh, items, apply) {
  if (!mesh) return;
  const dummy = new THREE.Object3D();
  items.forEach((item, index) => {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    apply(dummy, item, index);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.computeBoundingSphere?.();
}

function Scenery({ map, geometry, quality }) {
  const scenery = useMemo(
    () => scatterScenery(map, geometry, Math.max(0.25, quality.scenery)),
    [map, geometry, quality.scenery],
  );
  const pinesRef = useRef(null);
  const rocksRef = useRef(null);
  const crystalsRef = useRef(null);
  const bushesRef = useRef(null);
  const iceRef = useRef(null);
  const mountainsRef = useRef(null);
  const capsRef = useRef(null);
  const postsRef = useRef(null);
  const orbsRef = useRef(null);

  useLayoutEffect(() => {
    setInstances(pinesRef.current, scenery.pines, transformForPine);
    setInstances(rocksRef.current, scenery.rocks, transformForRock);
    setInstances(crystalsRef.current, scenery.crystals, transformForCrystal);
    setInstances(bushesRef.current, scenery.bushes, transformForBush);
    setInstances(iceRef.current, scenery.iceSpikes, transformForIceSpike);
    setInstances(mountainsRef.current, scenery.mountains, transformForMountain);
    setInstances(capsRef.current, scenery.mountains.filter((mountain) => mountain.snow), transformForSnowCap);
    setInstances(postsRef.current, scenery.lamps, transformForLampPost);
    setInstances(orbsRef.current, scenery.lamps, transformForLampOrb);
  }, [scenery]);

  const tree = treeGeometry();
  const isCave = map.envType === "cave";
  const mountainColor = isCave ? "#22385c" : new THREE.Color(map.theme.edge).lerp(new THREE.Color(map.sky.horizon), 0.55).getStyle();
  const snowCaps = scenery.mountains.filter((mountain) => mountain.snow);

  return (
    <group>
      {scenery.pines.length > 0 && (
        <instancedMesh ref={pinesRef} args={[tree, null, scenery.pines.length]} castShadow={Boolean(quality.shadows)}>
          <meshStandardMaterial color={map.theme.tree} roughness={0.86} flatShading />
        </instancedMesh>
      )}
      {scenery.rocks.length > 0 && (
        <instancedMesh ref={rocksRef} args={[null, null, scenery.rocks.length]} castShadow={Boolean(quality.shadows)}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={isCave ? "#46608a" : "#8093ad"} roughness={0.93} flatShading />
        </instancedMesh>
      )}
      {scenery.crystals.length > 0 && (
        <instancedMesh ref={crystalsRef} args={[null, null, scenery.crystals.length]}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color={isCave ? "#c4b5fd" : "#a5f3fc"}
            emissive={isCave ? "#7c3aed" : "#22d3ee"}
            emissiveIntensity={map.weather?.night ? 1.15 : 0.8}
            roughness={0.16}
            transparent
            opacity={0.86}
            flatShading
          />
        </instancedMesh>
      )}
      {scenery.bushes.length > 0 && (
        <instancedMesh ref={bushesRef} args={[null, null, scenery.bushes.length]} castShadow={Boolean(quality.shadows)}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color={new THREE.Color(map.theme.tree).lerp(new THREE.Color("#e2efff"), 0.55).getStyle()} roughness={0.9} flatShading />
        </instancedMesh>
      )}
      {scenery.iceSpikes.length > 0 && (
        <instancedMesh ref={iceRef} args={[null, null, scenery.iceSpikes.length]}>
          <coneGeometry args={[1, 2, 5]} />
          <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.4} roughness={0.12} transparent opacity={0.86} flatShading />
        </instancedMesh>
      )}
      {scenery.mountains.length > 0 && (
        <instancedMesh ref={mountainsRef} args={[null, null, scenery.mountains.length]}>
          <coneGeometry args={[1, 1, 6, 3]} />
          <meshStandardMaterial color={mountainColor} roughness={0.95} flatShading />
        </instancedMesh>
      )}
      {snowCaps.length > 0 && (
        <instancedMesh ref={capsRef} args={[null, null, snowCaps.length]}>
          <coneGeometry args={[1, 1, 6, 2]} />
          <meshStandardMaterial color="#f1f8ff" roughness={0.85} flatShading />
        </instancedMesh>
      )}
      {scenery.lamps.length > 0 && (
        <>
          <instancedMesh ref={postsRef} args={[null, null, scenery.lamps.length]}>
            <cylinderGeometry args={[0.55, 0.8, 1, 6]} />
            <meshStandardMaterial color="#27364f" roughness={0.6} metalness={0.4} />
          </instancedMesh>
          <instancedMesh ref={orbsRef} args={[null, null, scenery.lamps.length]}>
            <sphereGeometry args={[2.6, 12, 10]} />
            <meshBasicMaterial color={isCave ? "#67e8f9" : "#ffd58a"} toneMapped={false} />
          </instancedMesh>
        </>
      )}
    </group>
  );
}

// ---------- dynamic sun that follows the camera for crisp shadows ----------

function SunLight({ map, quality }) {
  const lightRef = useRef(null);
  const sunDir = useMemo(() => new THREE.Vector3(...map.sky.sunDir).normalize(), [map]);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const light = lightRef.current;
    if (!light) return undefined;
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useFrame((state) => {
    const light = lightRef.current;
    if (!light) return;
    const cam = state.camera.position;
    light.position.set(cam.x + sunDir.x * 420, cam.y + sunDir.y * 420, cam.z + sunDir.z * 420);
    light.target.position.set(cam.x, cam.y - 20, cam.z);
    light.target.updateMatrixWorld();
  });

  const shadows = Boolean(quality.shadows);
  const mapSize = quality.shadowMap || 1024;
  return (
    <directionalLight
      ref={lightRef}
      color={map.sky.sun}
      intensity={map.weather?.night ? 2.1 : 2.7}
      castShadow={shadows}
      shadow-mapSize-width={mapSize}
      shadow-mapSize-height={mapSize}
      shadow-camera-left={-210}
      shadow-camera-right={210}
      shadow-camera-top={210}
      shadow-camera-bottom={-210}
      shadow-camera-near={40}
      shadow-camera-far={1100}
      shadow-bias={-0.0007}
      shadow-normalBias={0.7}
    />
  );
}

/** Static world for one race map: terrain, ribbon, props, pads, ramps, gates and scenery. */
export function TrackWorld({ map, geometry, quality }) {
  const sunDir = useMemo(() => new THREE.Vector3(...map.sky.sunDir).normalize(), [map]);
  return (
    <group>
      <hemisphereLight args={[map.sky.ambient, map.theme.edge, 1.05]} />
      <ambientLight intensity={map.weather?.night ? 0.42 : 0.3} color={map.sky.ambient} />
      <directionalLight
        position={[-sunDir.x * 260, 180, -sunDir.z * 260]}
        intensity={map.weather?.night ? 0.4 : 0.55}
        color={map.sky.horizon}
      />
      <SunLight map={map} quality={quality} />
      <Terrain map={map} geometry={geometry} quality={quality} />
      <TrackRibbon map={map} geometry={geometry} />
      <LakePlane map={map} />
      <DownhillStructures map={map} geometry={geometry} />
      <Obstacles map={map} geometry={geometry} quality={quality} />
      <Ramps geometry={geometry} />
      {geometry.boostPads.map((pad, index) => (
        <BoostPad key={pad.id} pad={pad} index={index} />
      ))}
      <Gates geometry={geometry} />
      <Scenery map={map} geometry={geometry} quality={quality} />
    </group>
  );
}

export { terrainHeightAt, hashString, TAU };
