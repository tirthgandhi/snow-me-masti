import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  buildBoulderGeometry,
  buildCliffGeometry,
  buildDownhillStructures,
  buildMountainGeometry,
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
import {
  pbrMaterial,
  snowTerrainMaterial,
  snowTrackMaterial,
  createIceMaterial,
  crystalMaterial,
  glowSpriteMaterial,
  glowPointsMaterial,
  tickShaderTime,
} from "./materials.js";

// ---------- shared geometries / textures (created lazily, reused by preset) ----------

let cachedPineFar = null;
let cachedPineDetailed = null;
let cachedWedgeGeometry = null;
let cachedCheckerTexture = null;
let cachedBoulder = null;
let cachedSnowDome = null;

/** Low-detail pine used for distant forest instances. */
function pineFarGeometry() {
  if (cachedPineFar) return cachedPineFar;
  const layers = [
    { y: 5, radius: 7.2, height: 13 },
    { y: 12.5, radius: 5.4, height: 11.5 },
    { y: 19, radius: 3.5, height: 9.5 },
  ];
  const trunk = new THREE.CylinderGeometry(1.2, 1.7, 5.5, 6).translate(0, 2.75, 0);
  const cones = layers.map((layer) => new THREE.ConeGeometry(layer.radius, layer.height, 7, 1).translate(0, layer.y, 0));
  cachedPineFar = mergeGeometries([trunk, ...cones]);
  cachedPineFar.computeVertexNormals();
  return cachedPineFar;
}

/**
 * Detailed five-tier alpine pine for trees close to the race line. Returns the
 * trunk/needle mesh plus a matching snow-load shell mesh for the tier tops.
 */
function pineDetailedGeometries() {
  if (cachedPineDetailed) return cachedPineDetailed;
  const tiers = [
    { y: 5.2, r: 7.9, h: 9.6, seg: 10 },
    { y: 9.4, r: 6.7, h: 9.2, seg: 10 },
    { y: 13.6, r: 5.4, h: 8.4, seg: 9 },
    { y: 17.5, r: 3.9, h: 7.2, seg: 9 },
    { y: 21.2, r: 2.5, h: 5.8, seg: 8 },
  ];
  const trunk = new THREE.CylinderGeometry(0.85, 1.5, 6.2, 7, 2).translate(0, 3.1, 0);
  const foliage = tiers.map((tier, index) => {
    const cone = new THREE.ConeGeometry(tier.r, tier.h, tier.seg, 2);
    cone.rotateY(index * 0.55);
    cone.translate(0, tier.y, 0);
    return cone;
  });
  const snowCaps = tiers.map((tier, index) => {
    const cone = new THREE.ConeGeometry(tier.r * 0.56, tier.h * 0.46, Math.max(6, tier.seg - 2), 1);
    cone.rotateY(index * 0.55 + 0.32);
    cone.translate(0, tier.y + tier.h * 0.27, 0);
    return cone;
  });
  const mergedFoliage = mergeGeometries([trunk, ...foliage]);
  mergedFoliage.computeVertexNormals();
  const mergedSnow = mergeGeometries(snowCaps);
  mergedSnow.computeVertexNormals();
  cachedPineDetailed = { foliage: mergedFoliage, snow: mergedSnow };
  return cachedPineDetailed;
}

function boulderGeometry() {
  if (!cachedBoulder) cachedBoulder = buildBoulderGeometry(3);
  return cachedBoulder;
}

/** Upper hemisphere unit dome used as a snow cap on boulders and peaks. */
function snowDomeGeometry() {
  if (!cachedSnowDome) {
    cachedSnowDome = new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI * 0.5);
  }
  return cachedSnowDome;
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

/** Additive halo sprite reused from the shared glow material cache. */
function GlowSprite({ color, opacity = 0.6, size = 20, position = [0, 0, 0] }) {
  return (
    <sprite position={position} scale={[size, size, 1]} material={glowSpriteMaterial(color, opacity)} />
  );
}

// ---------- terrain, ribbon and lake ----------

function Terrain({ map, geometry, quality }) {
  const terrainGeometry = useMemo(
    () => buildTerrainGeometry(map, geometry, quality.terrainSegments),
    [map, geometry, quality.terrainSegments],
  );
  useDispose(terrainGeometry);
  return <mesh geometry={terrainGeometry} material={snowTerrainMaterial()} receiveShadow />;
}

function TrackRibbon({ map, geometry }) {
  const ribbon = useMemo(() => buildTrackGeometry(map, geometry), [map, geometry]);
  useDispose(ribbon);
  return <mesh geometry={ribbon} material={snowTrackMaterial()} receiveShadow />;
}

function LakePlane({ map }) {
  const isLake = map.envType === "lake";
  const material = useMemo(
    () => (isLake
      ? createIceMaterial({
        sky: map.sky,
        weather: map.weather,
        fogDensity: map.weather?.fogDensity || 0.00055,
        frosted: false,
        deep: "#0a3f68",
        shallow: "#7fd3f7",
      })
      : null),
    [isLake, map],
  );
  useDispose(material);
  if (!isLake) return null;
  const patches = [
    [-620, -240, 260, 110, "#d9f5ff"],
    [420, 310, 340, 140, "#bdeaff"],
    [140, -520, 220, 90, "#d9f5ff"],
    [-260, 540, 300, 120, "#a9def7"],
  ];
  return (
    <group position={[0, lakePlaneY(), 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={material}>
        <planeGeometry args={[4200, 4200, 1, 1]} />
      </mesh>
      {patches.map(([x, z, w, d, tint], index) => (
        <mesh key={index} position={[x, 0.3, z]} rotation={[-Math.PI / 2, 0, index * 0.7]}>
          <circleGeometry args={[Math.max(w, d) * 0.5, 20]} />
          <meshBasicMaterial color={tint} transparent opacity={0.16} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

// ---------- obstacle props ----------

function PineProp({ obstacle, map, shadows }) {
  const bark = pbrMaterial("bark");
  const needles = pbrMaterial("pine", {
    color: new THREE.Color(map.theme.tree).lerp(new THREE.Color("#ffffff"), 0.35).getStyle(),
    flatShading: true,
    repeatX: 2,
    repeatY: 2,
  });
  const cap = pbrMaterial("roofSnow", { flatShading: true, repeatX: 2, repeatY: 2 });
  const tiers = [
    { y: 15, r: 11.5, h: 17, seg: 10 },
    { y: 22, r: 9.1, h: 14.5, seg: 9 },
    { y: 28, r: 6.7, h: 11.5, seg: 9 },
    { y: 32.6, r: 4.1, h: 8, seg: 8 },
  ];
  return (
    <group position={[obstacle.x, obstacle.y + 0.2, obstacle.z]} rotation={[0, obstacle.offset * 0.37, 0]} scale={obstacle.radius / 21}>
      <mesh position={[0, 5, 0]} material={bark}>
        <cylinderGeometry args={[2.0, 2.9, 11, 8, 2]} />
      </mesh>
      {tiers.map((tier, index) => (
        <group key={index} rotation={[0, index * 0.5, 0]}>
          <mesh position={[0, tier.y, 0]} castShadow={shadows} material={needles}>
            <coneGeometry args={[tier.r, tier.h, tier.seg, 2]} />
          </mesh>
          <mesh position={[0, tier.y + tier.h * 0.27, 0]} castShadow={shadows} material={cap}>
            <coneGeometry args={[tier.r * 0.55, tier.h * 0.46, Math.max(6, tier.seg - 2)]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function RockProp({ obstacle, map, shadows }) {
  const radius = obstacle.radius;
  const rock = pbrMaterial("rock", {
    color: map.envType === "cave" ? "#b3c4e2" : "#cfdcef",
    flatShading: true,
  });
  const snow = pbrMaterial("roofSnow", { color: "#f4faff", flatShading: true, repeatX: 2, repeatY: 2 });
  return (
    <group position={[obstacle.x, obstacle.y + radius * 0.58, obstacle.z]} rotation={[0, obstacle.offset, 0]}>
      <mesh castShadow={shadows} receiveShadow={shadows} material={rock} rotation={[0.25, obstacle.offset, 0.12]} scale={[radius * 0.98, radius * 0.86, radius * 0.9]} geometry={boulderGeometry()} />
      <mesh castShadow={shadows} receiveShadow={shadows} material={rock} position={[radius * 0.56, -radius * 0.16, radius * 0.24]} rotation={[0.6, obstacle.offset + 1.4, 0.4]} scale={radius * [0.52, 0.46, 0.5]} geometry={boulderGeometry()} />
      <mesh material={snow} position={[radius * 0.02, radius * 0.6, -radius * 0.04]} rotation={[0.12, obstacle.offset, -0.06]} scale={[radius * 0.62, radius * 0.2, radius * 0.54]} geometry={snowDomeGeometry()} />
    </group>
  );
}

function IceProp({ obstacle, map }) {
  const radius = obstacle.radius;
  const night = Boolean(map.weather?.night);
  const ice = crystalMaterial({
    color: "#a5f3fc",
    emissive: "#22d3ee",
    emissiveIntensity: night ? 1.5 : 0.8,
    opacity: 0.86,
    roughness: 0.12,
    metalness: 0.25,
  });
  const small = crystalMaterial({
    color: "#bae6fd",
    emissive: "#38bdf8",
    emissiveIntensity: night ? 1.3 : 0.7,
    opacity: 0.8,
    roughness: 0.14,
    metalness: 0.2,
  });
  return (
    <group position={[obstacle.x, obstacle.y + radius * 1.05, obstacle.z]}>
      <mesh castShadow material={ice}>
        <octahedronGeometry args={[radius, 0]} />
      </mesh>
      <mesh position={[radius * 0.5, -radius * 0.35, radius * 0.25]} scale={0.5} material={small}>
        <octahedronGeometry args={[radius, 0]} />
      </mesh>
      <GlowSprite color="#38bdf8" opacity={night ? 0.4 : 0.22} size={radius * 5.2} position={[0, 0, 0]} />
    </group>
  );
}

function CrystalProp({ obstacle, map }) {
  const radius = obstacle.radius;
  const cave = map.envType === "cave";
  const main = crystalMaterial({
    color: cave ? "#c4b5fd" : "#a5f3fc",
    emissive: cave ? "#7c3aed" : "#38bdf8",
    emissiveIntensity: 1.25,
    opacity: 0.88,
    roughness: 0.15,
    metalness: 0.15,
  });
  const secondary = crystalMaterial({
    color: "#67e8f9",
    emissive: "#22d3ee",
    emissiveIntensity: 1.25,
    opacity: 0.85,
    roughness: 0.15,
    metalness: 0.15,
  });
  return (
    <group position={[obstacle.x, obstacle.y + radius * 0.9, obstacle.z]}>
      <mesh castShadow material={main}>
        <coneGeometry args={[radius * 0.6, radius * 1.9, 5]} />
      </mesh>
      <mesh position={[radius * 0.5, -radius * 0.2, radius * 0.2]} rotation={[0.35, 0, -0.3]} material={secondary}>
        <coneGeometry args={[radius * 0.38, radius * 1.25, 5]} />
      </mesh>
      <GlowSprite color={cave ? "#a78bfa" : "#22d3ee"} opacity={0.34} size={radius * 5.4} position={[0, 0, 0]} />
    </group>
  );
}

function SnowmanProp({ obstacle }) {
  const snow = pbrMaterial("snow", { color: "#f6fbff" });
  const nose = pbrMaterial("wood", { color: "#fb923c" });
  const coal = pbrMaterial("rock", { color: "#101827" });
  return (
    <group position={[obstacle.x, obstacle.y, obstacle.z]} rotation={[0, obstacle.offset * 0.2, 0]} scale={obstacle.radius / 21}>
      <mesh position={[0, 8, 0]} castShadow material={snow}>
        <sphereGeometry args={[8, 16, 12]} />
      </mesh>
      <mesh position={[0, 20, 0]} castShadow material={snow}>
        <sphereGeometry args={[6, 16, 12]} />
      </mesh>
      <mesh position={[0, 29.4, 0]} castShadow material={snow}>
        <sphereGeometry args={[4.4, 16, 12]} />
      </mesh>
      <mesh position={[4.2, 29.2, 0]} rotation={[0, 0, -Math.PI / 2]} material={nose}>
        <coneGeometry args={[1.1, 4.2, 6]} />
      </mesh>
      <mesh position={[0, 34.4, 0]} material={coal}>
        <cylinderGeometry args={[3, 3, 4.6, 10]} />
      </mesh>
      <mesh position={[0, 32, 0]} rotation={[Math.PI / 2, 0, 0]} material={coal}>
        <cylinderGeometry args={[5.4, 5.4, 0.8, 12]} />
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
        if (obstacle.kind === "snowman") return <SnowmanProp key={obstacle.id} obstacle={obstacle} map={map} />;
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
      <GlowSprite color="#fde047" opacity={0.13} size={pad.radius * 1.7} position={[0, 4, 0]} />
    </group>
  );
}

function Ramps({ geometry }) {
  const wedge = wedgeGeometry();
  const snow = pbrMaterial("snow", { color: "#dbeafe", flatShading: true, repeatX: 2, repeatY: 2 });
  const glaze = crystalMaterial({
    color: "#7dd3fc",
    emissive: "#0ea5e9",
    emissiveIntensity: 0.55,
    opacity: 0.42,
    roughness: 0.3,
    metalness: 0.15,
  });
  return (
    <group>
      {geometry.ramps.map((ramp) => (
        <group key={ramp.id} position={[ramp.x, ramp.y + 0.4, ramp.z]} rotation={[0, -ramp.heading + Math.PI, 0]}>
          <mesh geometry={wedge} castShadow receiveShadow material={snow} />
          <mesh geometry={wedge} scale={[0.94, 1.03, 0.86]} position={[0, 0.05, 0]} material={glaze} />
        </group>
      ))}
    </group>
  );
}

function GateArch({ geometry, s, type, map }) {
  const point = useMemo(() => geometry.pointAt(s, 0), [geometry, s]);
  const halfWidth = geometry.halfWidth + 9;
  // Arches must clear the chase camera (about 46 above the snow, plus bob and
  // airborne lift) so the camera never clips through the crossbeam mid-race.
  const postHeight = type === "finish" ? 60 : type === "start" ? 56 : 54;
  const isStart = type === "start";
  const isFinish = type === "finish";
  const accent = isStart ? "#f8fafc" : isFinish ? "#fde047" : type === "lap" ? "#fde047" : "#67e8f9";
  const bannerW = halfWidth * 2 + 8;
  const night = Boolean(map?.weather?.night);
  const postMat = pbrMaterial("metal", {
    color: isStart ? "#eef3fa" : "#3a4a63",
    roughness: 0.9,
    metalness: 1,
    repeatX: 1,
    repeatY: 2,
  });
  const beamMat = pbrMaterial("metal", {
    color: isStart ? "#1a2436" : "#16304f",
    roughness: 0.9,
    metalness: 1,
    repeatX: 2,
    repeatY: 1,
  });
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
          <mesh position={[0, postHeight / 2, 0]} castShadow material={postMat}>
            <boxGeometry args={[4.6, postHeight, 4.6]} />
          </mesh>
          <mesh position={[0, postHeight + 3, 0]}>
            <sphereGeometry args={[3.6, 14, 10]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} roughness={0.2} toneMapped={false} />
          </mesh>
          <GlowSprite color={accent} opacity={0.5} size={22} position={[0, postHeight + 3, 0]} />
        </group>
      ))}
      {/* Top beam */}
      <mesh position={[0, postHeight + 9, 0]} castShadow material={beamMat}>
        <boxGeometry args={[5.5, 9, bannerW]} />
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
              <meshStandardMaterial color="#ff5a36" emissive="#ff5a36" emissiveIntensity={0.75} roughness={0.4} flatShading />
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
              <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={1.1} roughness={0.28} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0, 0.55, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[14, halfWidth * 2]} />
            <meshBasicMaterial map={textures.strip} toneMapped={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, postHeight + 18, side * halfWidth]}>
              <mesh>
                <sphereGeometry args={[4.6, 14, 10]} />
                <meshStandardMaterial color="#fde047" emissive="#fde047" emissiveIntensity={1.8} roughness={0.2} toneMapped={false} />
              </mesh>
              <mesh position={[0, -12, 0]}>
                <coneGeometry args={[5.2, 15, 4]} />
                <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.85} roughness={0.35} flatShading />
              </mesh>
              <GlowSprite color="#fde047" opacity={0.55} size={30} position={[0, 0, 0]} />
            </group>
          ))}
        </>
      ) : (
        <>
          <mesh position={[0, postHeight + 9, 0]}>
            <boxGeometry args={[5.8, 3.2, bannerW - 2]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={night ? 1.5 : 1.35}
              roughness={0.25}
              toneMapped={false}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, postHeight - 10, side * (halfWidth - 3)]}>
              <mesh>
                <sphereGeometry args={[2.4, 12, 8]} />
                <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} roughness={0.2} />
              </mesh>
              <GlowSprite color={accent} opacity={0.4} size={14} />
            </group>
          ))}
        </>
      )}
    </group>
  );
}

function Gates({ geometry, map }) {
  if (geometry.downhill) {
    const checkpoints = geometry.checkpoints || [];
    return (
      <group>
        <GateArch geometry={geometry} s={geometry.startLineS ?? 0.06} type="start" map={map} />
        {checkpoints.map((s, index) => (
          <GateArch key={`checkpoint-${index}`} geometry={geometry} s={s} type="checkpoint" map={map} />
        ))}
        <GateArch geometry={geometry} s={geometry.finishLineS ?? 0.975} type="finish" map={map} />
      </group>
    );
  }
  return (
    <group>
      <GateArch geometry={geometry} s={0} type="start" map={map} />
      <GateArch geometry={geometry} s={0.25} type="checkpoint" map={map} />
      <GateArch geometry={geometry} s={0.5} type="lap" map={map} />
      <GateArch geometry={geometry} s={0.75} type="checkpoint" map={map} />
    </group>
  );
}

// ---------- downhill landmarks: lake, bridges, cabins, finish stadium ----------

function DownhillLake({ lake, map }) {
  const material = useMemo(
    () => (lake
      ? createIceMaterial({
        sky: map.sky,
        weather: map.weather,
        fogDensity: map.weather?.fogDensity || 0.00062,
        frosted: true,
        deep: "#124f7c",
        shallow: "#cdeeff",
      })
      : null),
    [lake, map],
  );
  useDispose(material);
  const patches = useMemo(() => {
    if (!lake) return [];
    const rng = mulberry32(hashString("frozen-valley-lake"));
    return Array.from({ length: 9 }, () => ({
      x: (rng() - 0.5) * lake.width * 0.72,
      z: (rng() - 0.5) * lake.depth * 0.68,
      rx: 50 + rng() * 110,
      rz: 22 + rng() * 55,
      rot: rng() * Math.PI,
      tone: rng() > 0.5 ? "#d9f5ff" : "#7dd3fc",
    }));
  }, [lake]);
  if (!lake) return null;
  return (
    <group position={[lake.x, lake.y, lake.z]} rotation={[0, -lake.heading, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={material}>
        <planeGeometry args={[lake.width, lake.depth]} />
      </mesh>
      {patches.map((patch, index) => (
        <mesh
          key={`patch-${index}`}
          position={[patch.x, 0.25, patch.z]}
          rotation={[-Math.PI / 2, 0, patch.rot]}
          scale={[patch.rx, patch.rz, 1]}
        >
          <circleGeometry args={[1, 22]} />
          <meshBasicMaterial color={patch.tone} transparent opacity={0.13} depthWrite={false} />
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
  const deckMat = pbrMaterial("wood", { repeatX: 4, repeatY: 1 });
  const plankMat = pbrMaterial("wood", { color: "#f1d7b8", repeatX: 8, repeatY: 1 });
  const railMat = pbrMaterial("wood", { color: "#f5e3cd", repeatX: 3, repeatY: 1 });
  const postMat = pbrMaterial("wood", { color: "#c9a888", repeatX: 1, repeatY: 2 });
  const snowMat = pbrMaterial("roofSnow", { repeatX: 4, repeatY: 1, color: "#f6fbff" });
  return (
    <group position={[bridge.x, bridge.y + 0.32, bridge.z]} rotation={[0, -bridge.heading, 0]}>
      {/* timber deck */}
      <mesh receiveShadow castShadow material={deckMat}>
        <boxGeometry args={[bridge.length, 0.7, bridge.width]} />
      </mesh>
      {[-0.28, 0, 0.28].map((offset) => (
        <mesh key={offset} position={[0, 0.4, offset * bridge.width]} material={plankMat}>
          <boxGeometry args={[bridge.length * 0.96, 0.12, 2.2]} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * (halfW - 1.4)]}>
          <mesh position={[0, 3.4, 0]} castShadow material={railMat}>
            <boxGeometry args={[bridge.length + 2, 1.6, 1.6]} />
          </mesh>
          {/* windblown snow resting on the handrail */}
          <mesh position={[0, 4.35, 0]} material={snowMat}>
            <boxGeometry args={[bridge.length + 2, 0.5, 1.9]} />
          </mesh>
          {railPosts.map((x) => (
            <mesh key={x} position={[x, 2.1, 0]} castShadow material={postMat}>
              <boxGeometry args={[1.5, 5.4, 1.5]} />
            </mesh>
          ))}
          {railPosts.slice(0, -1).map((x) => (
            <mesh key={`brace-${x}`} position={[x + 3.25, 2.4, 0]} rotation={[0, 0, x % 13 === 0 ? 0.55 : -0.55]} material={railMat}>
              <boxGeometry args={[8.2, 0.9, 0.9]} />
            </mesh>
          ))}
          {/* support piers */}
          {[-0.34, 0.34].map((offset) => (
            <mesh key={`pier-${offset}`} position={[offset * bridge.length, -16, 0]} material={postMat}>
              <boxGeometry args={[3.2, 34, 3.2]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function DownhillCabin({ cabin }) {
  const wallMat = pbrMaterial("wood", { color: "#e8c8a6", repeatX: 2, repeatY: 1 });
  const logMat = pbrMaterial("bark", { color: "#b98f6a", repeatX: 2, repeatY: 1 });
  const roofMat = pbrMaterial("roofSnow", { repeatX: 2, repeatY: 2 });
  const stoneMat = pbrMaterial("rock", { color: "#d7e2f1", repeatX: 1, repeatY: 1 });
  const doorMat = pbrMaterial("wood", { color: "#8a5d3b", repeatX: 1, repeatY: 1 });
  const windowMat = pbrMaterial("window", {
    useEmissive: true,
    emissive: "#ffffff",
    emissiveIntensity: 2.1,
    roughness: 1,
    metalness: 0,
    repeatX: 1,
    repeatY: 1,
  });
  return (
    <group position={[cabin.x, cabin.groundY, cabin.z]} rotation={[0, -cabin.heading, 0]} scale={cabin.scale}>
      <mesh position={[0, 7, 0]} castShadow receiveShadow material={wallMat}>
        <boxGeometry args={[20, 14, 15]} />
      </mesh>
      {/* stacked log courses */}
      {[2.2, 6.2, 10.2].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={logMat}>
          <boxGeometry args={[20.6, 0.7, 15.5]} />
        </mesh>
      ))}
      {/* pitched snow-laden roof */}
      <mesh position={[0, 17.4, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={logMat}>
        <coneGeometry args={[16.4, 10.5, 4]} />
      </mesh>
      <mesh position={[0, 20.2, 0]} rotation={[0, Math.PI / 4, 0]} material={roofMat}>
        <coneGeometry args={[15.2, 7.6, 4]} />
      </mesh>
      {/* chimney */}
      <mesh position={[6.2, 21.5, -2]} castShadow material={stoneMat}>
        <boxGeometry args={[2.4, 8, 2.4]} />
      </mesh>
      <mesh position={[6.2, 25.8, -2]} material={roofMat}>
        <boxGeometry args={[3, 0.8, 3]} />
      </mesh>
      {/* door and warm lit windows */}
      <mesh position={[-3.5, 4.7, 7.65]} material={doorMat}>
        <boxGeometry args={[3.8, 8.2, 0.5]} />
      </mesh>
      {[
        { position: [3.6, 8.2, 7.65], rotation: [0, 0, 0] },
        { position: [-5.8, 8.2, 7.65], rotation: [0, 0, 0] },
        { position: [10.15, 8.2, 0.5], rotation: [0, Math.PI / 2, 0] },
      ].map((pane, index) => (
        <group key={index} position={pane.position} rotation={pane.rotation}>
          <mesh material={windowMat}>
            <planeGeometry args={[3.4, 3.4]} />
          </mesh>
          <GlowSprite color="#ffb347" opacity={0.5} size={12} position={[0, 0, 0.5]} />
        </group>
      ))}
      {/* snow drift along the base */}
      <mesh position={[0, 0.6, 8.4]} scale={[1.25, 0.45, 0.7]} material={roofMat}>
        <sphereGeometry args={[9, 12, 8]} />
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
  const baseMat = pbrMaterial("metal", { color: "#31527d", roughness: 0.85, metalness: 1, repeatX: 2, repeatY: 1 });
  const stepMatA = pbrMaterial("metal", { color: "#3f6ea8", roughness: 0.85, metalness: 1, repeatX: 2, repeatY: 1 });
  const stepMatB = pbrMaterial("metal", { color: "#335c91", roughness: 0.85, metalness: 1, repeatX: 2, repeatY: 1 });
  const trimMat = pbrMaterial("metal", { color: "#9cc9ff", roughness: 0.7, metalness: 1, repeatX: 2, repeatY: 1 });
  const roofMat = pbrMaterial("roofSnow", { repeatX: 3, repeatY: 1 });
  return (
    <group position={[stand.x, stand.y + 0.2, stand.z]} rotation={[0, -stand.heading, 0]}>
      <mesh position={[0, 1, 0]} receiveShadow material={baseMat}>
        <boxGeometry args={[stand.length + 8, 1.8, stand.depth]} />
      </mesh>
      {Array.from({ length: stand.rows }, (_, row) => {
        const z = stand.side * (1.4 + row * 3.2);
        return (
          <group key={row} position={[0, 2.4 + row * 2.4, z]}>
            <mesh position={[0, -1.1, 0]} castShadow material={row % 2 === 0 ? stepMatA : stepMatB}>
              <boxGeometry args={[stand.length, 2.2, 3.1]} />
            </mesh>
            <mesh position={[0, 0.4, -stand.side * 1.2]} material={trimMat}>
              <boxGeometry args={[stand.length, 0.8, 0.7]} />
            </mesh>
          </group>
        );
      })}
      {crowd.map((person, index) => (
        <mesh key={index} position={[person.x, person.y, person.z]}>
          <boxGeometry args={[1.5, person.height, 1.5]} />
          <meshStandardMaterial color={person.color} roughness={0.72} />
        </mesh>
      ))}
      {/* canopy and light bars */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (stand.length / 2 - 1), 16, 0]} castShadow material={baseMat}>
          <boxGeometry args={[2, 30, 2]} />
        </mesh>
      ))}
      <mesh position={[0, 30, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={stepMatB}>
        <boxGeometry args={[stand.length + 3, 1.4, stand.depth + 5]} />
      </mesh>
      <mesh position={[0, 31, 0]} rotation={[Math.PI / 2, 0, 0]} material={roofMat}>
        <boxGeometry args={[stand.length + 3, 0.45, stand.depth + 4.4]} />
      </mesh>
      <mesh position={[0, 28.8, 0]}>
        <boxGeometry args={[stand.length - 4, 0.7, 1.6]} />
        <meshStandardMaterial color="#fff3c4" emissive="#ffd27a" emissiveIntensity={1.6} roughness={0.3} toneMapped={false} />
      </mesh>
      <GlowSprite color="#ffd27a" opacity={0.35} size={stand.length * 0.8} position={[0, 28.6, 0]} />
    </group>
  );
}

function DownhillFlag({ flag }) {
  const poleMat = pbrMaterial("metal", { color: "#eef3fa", roughness: 0.8, metalness: 1, repeatX: 1, repeatY: 2 });
  return (
    <group position={[flag.x, flag.y, flag.z]}>
      <mesh position={[0, 13, 0]} material={poleMat}>
        <cylinderGeometry args={[0.55, 0.8, 26, 8]} />
      </mesh>
      <mesh position={[0, 24.5, 0]}>
        <sphereGeometry args={[1.9, 12, 8]} />
        <meshStandardMaterial color="#fde047" emissive="#fde047" emissiveIntensity={1.2} roughness={0.3} />
      </mesh>
      <mesh position={[0, 19, 0]} rotation={[0, 0, 0]}>
        <coneGeometry args={[3.2, 9, 4]} />
        <meshStandardMaterial color={flag.color} emissive={flag.color} emissiveIntensity={0.55} roughness={0.42} flatShading />
      </mesh>
    </group>
  );
}

function FinishPlaza({ plaza }) {
  const plazaMat = crystalMaterial({
    kind: "ice",
    color: "#c4e9ff",
    emissive: "#2b7fc4",
    emissiveIntensity: 0.24,
    opacity: 0.94,
    roughness: 0.24,
    metalness: 0.18,
    flatShading: false,
    transparent: false,
  });
  if (!plaza) return null;
  return (
    <group position={[plaza.x, plaza.y + 0.16, plaza.z]} rotation={[0, -plaza.heading, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={plazaMat}>
        <circleGeometry args={[plaza.radius, 56]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        <ringGeometry args={[plaza.radius * 0.52, plaza.radius * 0.6, 48]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.0} roughness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.24, 0]}>
        <ringGeometry args={[plaza.radius * 0.24, plaza.radius * 0.29, 40]} />
        <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={1.0} roughness={0.25} />
      </mesh>
    </group>
  );
}

function DownhillStructures({ map, geometry }) {
  const structures = useMemo(() => buildDownhillStructures(map, geometry), [map, geometry]);
  if (!geometry.downhill) return null;
  return (
    <group>
      <DownhillLake lake={structures.lake} map={map} />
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
  dummy.position.set(rock.x, rock.y + rock.scale * 3.4, rock.z);
  dummy.rotation.set(rock.tilt * 0.6, rock.rotation, rock.tilt * 0.4);
  dummy.scale.set(rock.scale * 8.4, rock.scale * 6.6, rock.scale * 7.6);
}

function transformForRockCap(dummy, rock) {
  dummy.position.set(rock.x, rock.y + rock.scale * 8.5, rock.z);
  dummy.rotation.set(rock.tilt * 0.35, rock.rotation, rock.tilt * 0.25);
  dummy.scale.set(rock.scale * 5.3, rock.scale * 2.3, rock.scale * 4.6);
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

function transformForCliff(dummy, cliff) {
  dummy.position.set(cliff.x, cliff.y, cliff.z);
  dummy.rotation.set(0, cliff.rotation, 0);
  dummy.scale.set(cliff.radius, cliff.height, cliff.radius);
}

function transformForMountain(dummy, mountain) {
  dummy.position.set(mountain.x, mountain.y, mountain.z);
  dummy.rotation.set(0, mountain.rotation, 0);
  dummy.scale.set(mountain.radius, mountain.height, mountain.radius);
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

function transformForSnowBank(dummy, bank) {
  dummy.position.set(bank.x, bank.y, bank.z);
  dummy.rotation.set(bank.tilt, bank.rot, bank.tilt * 0.5);
  dummy.scale.set(bank.sx, bank.sy, bank.sz);
}

function setInstances(mesh, items, apply, colorFor) {
  if (!mesh) return;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach((item, index) => {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    apply(dummy, item, index);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    if (colorFor) {
      colorFor(color, item, index);
      mesh.setColorAt(index, color);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  if (colorFor && mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
    mesh.instanceColor.setUsage(THREE.StaticDrawUsage);
  }
  mesh.frustumCulled = false;
  mesh.computeBoundingSphere?.();
}

/** Rounded wind-blown drifts hugging both shoulders of the snow ribbon. */
function SnowBanks({ map, geometry, quality }) {
  const banks = useMemo(() => {
    if (map.envType === "cave") return [];
    const rng = mulberry32(hashString(`${map.id}-banks`));
    const list = [];
    const step = geometry.sampleCount > 300 ? 4 : 3;
    for (let i = 0; i < geometry.sampleCount; i += step) {
      const sm = geometry.samples[i];
      if (!sm) continue;
      for (const side of [-1, 1]) {
        if (rng() < 0.2) continue;
        const lateral = side * (geometry.halfWidth + 6 + rng() * 12);
        list.push({
          x: sm.x + sm.normalX * lateral,
          y: sm.y - 0.7 + (rng() - 0.5) * 0.6,
          z: sm.z + sm.normalZ * lateral,
          sx: 9 + rng() * 11,
          sy: 2.1 + rng() * 2.8 * Math.max(0.7, quality.scenery || 1),
          sz: 13 + rng() * 17,
          rot: rng() * Math.PI,
          tilt: (rng() - 0.5) * 0.28,
        });
      }
    }
    return list;
  }, [map.id, map.envType, geometry, quality.scenery]);
  const ref = useRef(null);
  useLayoutEffect(() => {
    setInstances(ref.current, banks, transformForSnowBank);
  }, [banks]);
  const material = useMemo(
    () => pbrMaterial("roofSnow", { repeatX: 3, repeatY: 2, color: "#f7fbff", envMapIntensity: 0.9 }),
    [],
  );
  if (banks.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[null, null, banks.length]} receiveShadow={Boolean(quality.shadows)} material={material}>
      <sphereGeometry args={[1, 10, 6]} />
    </instancedMesh>
  );
}

function Scenery({ map, geometry, quality }) {
  const scenery = useMemo(
    () => scatterScenery(map, geometry, Math.max(0.25, quality.scenery)),
    [map, geometry, quality.scenery],
  );
  const pinesNearRef = useRef(null);
  const pineSnowRef = useRef(null);
  const pinesFarRef = useRef(null);
  const rocksRef = useRef(null);
  const rockCapsRef = useRef(null);
  const cliffsRef = useRef([]);
  const crystalsRef = useRef(null);
  const bushesRef = useRef(null);
  const iceRef = useRef(null);
  const mountainsRef = useRef([]);
  const postsRef = useRef(null);
  const orbsRef = useRef(null);

  const nearPines = useMemo(() => scenery.pines.filter((pine) => pine.near), [scenery]);
  const farPines = useMemo(() => scenery.pines.filter((pine) => !pine.near), [scenery]);
  const mountainsByVariant = useMemo(
    () => [0, 1, 2].map((variant) => scenery.mountains.filter((mountain) => mountain.variant === variant)),
    [scenery],
  );
  const cliffsByVariant = useMemo(
    () => [0, 1].map((variant) => scenery.cliffs.filter((cliff) => cliff.variant === variant)),
    [scenery],
  );

  useLayoutEffect(() => {
    const tintPine = (color, pine) => {
      const v = 0.8 + (pine.tint - 0.82) * 0.6;
      color.setRGB(v * 0.97, v, v * 1.03);
    };
    const tintRock = (color, rock) => {
      const v = 0.78 + (rock.tint - 0.78) * 0.55;
      color.setRGB(v * 0.98, v, v * 1.04);
    };
    setInstances(pinesNearRef.current, nearPines, transformForPine, tintPine);
    setInstances(pineSnowRef.current, nearPines, transformForPine);
    setInstances(pinesFarRef.current, farPines, transformForPine, tintPine);
    setInstances(rocksRef.current, scenery.rocks, transformForRock, tintRock);
    setInstances(rockCapsRef.current, scenery.rocks, transformForRockCap);
    cliffsByVariant.forEach((list, index) => setInstances(cliffsRef.current[index], list, transformForCliff));
    setInstances(crystalsRef.current, scenery.crystals, transformForCrystal);
    setInstances(bushesRef.current, scenery.bushes, transformForBush);
    setInstances(iceRef.current, scenery.iceSpikes, transformForIceSpike);
    mountainsByVariant.forEach((list, index) => setInstances(mountainsRef.current[index], list, transformForMountain));
    setInstances(postsRef.current, scenery.lamps, transformForLampPost);
    setInstances(orbsRef.current, scenery.lamps, transformForLampOrb);
  }, [scenery, nearPines, farPines, mountainsByVariant, cliffsByVariant]);

  const lampGlow = useMemo(() => {
    if (scenery.lamps.length === 0) return null;
    const positions = new Float32Array(scenery.lamps.length * 3);
    scenery.lamps.forEach((lamp, index) => {
      positions[index * 3] = lamp.x;
      positions[index * 3 + 1] = Math.max(lamp.topY, lamp.baseY + 16) + 2;
      positions[index * 3 + 2] = lamp.z;
    });
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geom;
  }, [scenery]);
  useDispose(lampGlow);

  const pinesNearGeo = pineDetailedGeometries();
  const pinesFarGeo = pineFarGeometry();
  const isCave = map.envType === "cave";
  const night = Boolean(map.weather?.night);
  const treeTint = new THREE.Color(map.theme.tree).lerp(new THREE.Color("#ffffff"), 0.35).getStyle();
  const bushTint = new THREE.Color(map.theme.tree).lerp(new THREE.Color("#e2efff"), 0.55).getStyle();

  // Per-map procedural peak / cliff geometries (instanced, three peak variants).
  const mountainGeoms = useMemo(() => {
    const rock = new THREE.Color(isCave ? "#8fa5c8" : "#6b7f9e")
      .lerp(new THREE.Color(map.theme.edge), 0.35)
      .getStyle();
    const snow = isCave ? "#dbe7ff" : "#f5faff";
    return [11, 29, 47].map((seed) => buildMountainGeometry({ seed, rockColor: rock, snowColor: snow }));
  }, [isCave, map.theme.edge]);
  useEffect(() => () => mountainGeoms.forEach((geo) => geo.dispose()), [mountainGeoms]);

  const cliffGeoms = useMemo(() => {
    const rock = new THREE.Color(isCave ? "#7c8fb3" : "#566a88")
      .lerp(new THREE.Color(map.theme.edge), 0.22)
      .getStyle();
    const snow = isCave ? "#dbe7ff" : "#f3f9ff";
    return [61, 97].map((seed) => buildCliffGeometry({ seed, rockColor: rock, snowColor: snow }));
  }, [isCave, map.theme.edge]);
  useEffect(() => () => cliffGeoms.forEach((geo) => geo.dispose()), [cliffGeoms]);

  const nearShadows = Boolean(quality.shadows);
  const pineMat = useMemo(
    () => pbrMaterial("pine", { color: treeTint, flatShading: true, repeatX: 2, repeatY: 2 }),
    [treeTint],
  );
  const pineSnowMat = useMemo(
    () => pbrMaterial("roofSnow", { color: "#f4faff", flatShading: true, repeatX: 2, repeatY: 2 }),
    [],
  );
  const rockMat = useMemo(
    () => pbrMaterial("rock", { color: isCave ? "#b7c8e5" : "#d9e3f2", flatShading: true, repeatX: 2, repeatY: 2 }),
    [isCave],
  );
  const bushMat = useMemo(
    () => pbrMaterial("pine", { color: bushTint, flatShading: true, repeatX: 1, repeatY: 1 }),
    [bushTint],
  );
  const mountainMat = useMemo(
    () => pbrMaterial("rock", {
      color: "#ffffff",
      vertexColors: true,
      flatShading: false,
      repeatX: 2,
      repeatY: 3,
      roughness: 1,
      metalness: 0.7,
      envMapIntensity: 0.45,
    }),
    [],
  );
  const cliffMat = useMemo(
    () => pbrMaterial("rock", {
      color: "#ffffff",
      vertexColors: true,
      flatShading: true,
      repeatX: 1.5,
      repeatY: 3,
      roughness: 1,
      metalness: 0.8,
      envMapIntensity: 0.5,
    }),
    [],
  );
  const lampMat = useMemo(
    () => pbrMaterial("metal", { color: "#4f6484", roughness: 0.9, metalness: 1, repeatX: 1, repeatY: 3 }),
    [],
  );
  const crystalMat = useMemo(() => crystalMaterial({
    color: isCave ? "#c4b5fd" : "#a5f3fc",
    emissive: isCave ? "#7c3aed" : "#22d3ee",
    emissiveIntensity: night ? 1.35 : 0.9,
    opacity: 0.86,
    roughness: 0.16,
    metalness: 0.2,
  }), [isCave, night]);
  const iceMat = useMemo(() => crystalMaterial({
    color: "#bae6fd",
    emissive: "#38bdf8",
    emissiveIntensity: night ? 1.1 : 0.55,
    opacity: 0.86,
    roughness: 0.12,
    metalness: 0.2,
  }), [night]);

  return (
    <group>
      {nearPines.length > 0 && (
        <>
          <instancedMesh
            ref={pinesNearRef}
            args={[pinesNearGeo.foliage, pineMat, nearPines.length]}
            castShadow={nearShadows}
          />
          <instancedMesh
            ref={pineSnowRef}
            args={[pinesNearGeo.snow, pineSnowMat, nearPines.length]}
            castShadow={nearShadows}
          />
        </>
      )}
      {farPines.length > 0 && (
        <instancedMesh ref={pinesFarRef} args={[pinesFarGeo, pineMat, farPines.length]} castShadow={false} />
      )}
      {scenery.rocks.length > 0 && (
        <>
          <instancedMesh
            ref={rocksRef}
            args={[boulderGeometry(), rockMat, scenery.rocks.length]}
            castShadow={nearShadows}
          />
          <instancedMesh
            ref={rockCapsRef}
            args={[snowDomeGeometry(), pineSnowMat, scenery.rocks.length]}
            castShadow={false}
          />
        </>
      )}
      {cliffsByVariant.map((list, index) => (
        list.length > 0 ? (
          <instancedMesh
            key={`cliffs-${index}`}
            ref={(mesh) => { cliffsRef.current[index] = mesh; }}
            args={[cliffGeoms[index], cliffMat, list.length]}
            castShadow={false}
          />
        ) : null
      ))}
      {scenery.crystals.length > 0 && (
        <instancedMesh ref={crystalsRef} args={[null, crystalMat, scenery.crystals.length]}>
          <octahedronGeometry args={[1, 0]} />
        </instancedMesh>
      )}
      {scenery.bushes.length > 0 && (
        <instancedMesh ref={bushesRef} args={[null, bushMat, scenery.bushes.length]} castShadow={Boolean(quality.shadows)}>
          <icosahedronGeometry args={[1, 1]} />
        </instancedMesh>
      )}
      {scenery.iceSpikes.length > 0 && (
        <instancedMesh ref={iceRef} args={[null, iceMat, scenery.iceSpikes.length]}>
          <coneGeometry args={[1, 2, 5]} />
        </instancedMesh>
      )}
      {mountainsByVariant.map((list, index) => (
        list.length > 0 ? (
          <instancedMesh
            key={`mountains-${index}`}
            ref={(mesh) => { mountainsRef.current[index] = mesh; }}
            args={[mountainGeoms[index], mountainMat, list.length]}
            castShadow={false}
          />
        ) : null
      ))}
      {scenery.lamps.length > 0 && (
        <>
          <instancedMesh ref={postsRef} args={[null, lampMat, scenery.lamps.length]}>
            <cylinderGeometry args={[0.55, 0.8, 1, 6]} />
          </instancedMesh>
          <instancedMesh ref={orbsRef} args={[null, null, scenery.lamps.length]}>
            <sphereGeometry args={[2.6, 12, 10]} />
            <meshBasicMaterial color={isCave ? "#67e8f9" : "#ffd58a"} toneMapped={false} />
          </instancedMesh>
          {lampGlow && (
            <points
              geometry={lampGlow}
              material={glowPointsMaterial(isCave ? "#67e8f9" : "#ffd58a", 34, 0.85)}
              frustumCulled={false}
              renderOrder={6}
            />
          )}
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
    tickShaderTime(state.clock.elapsedTime);
    const cam = state.camera.position;
    // Slow, continuous solar drift sweeps shadows across the snowfield.
    const drift = Math.sin(state.clock.elapsedTime * 0.015) * 0.05;
    const cos = Math.cos(drift);
    const sin = Math.sin(drift);
    const sx = sunDir.x * cos - sunDir.z * sin;
    const sz = sunDir.x * sin + sunDir.z * cos;
    // Snap the shadow focus to a grid so texels do not shimmer as the camera moves.
    const snap = 4;
    const tx = Math.round(cam.x / snap) * snap;
    const tz = Math.round(cam.z / snap) * snap;
    light.position.set(tx + sx * 420, cam.y + sunDir.y * 420, tz + sz * 420);
    light.target.position.set(tx, cam.y - 20, tz);
    light.target.updateMatrixWorld();
  });

  const shadows = Boolean(quality.shadows);
  const mapSize = quality.shadowMap || 1024;
  const extent = mapSize >= 2048 ? 260 : 200;
  const night = Boolean(map.weather?.night);
  const cave = map.envType === "cave";
  return (
    <directionalLight
      ref={lightRef}
      color={map.sky.sun}
      intensity={cave ? 1.25 : night ? 1.4 : 2.5}
      castShadow={shadows}
      shadow-mapSize-width={mapSize}
      shadow-mapSize-height={mapSize}
      shadow-camera-left={-extent}
      shadow-camera-right={extent}
      shadow-camera-top={extent}
      shadow-camera-bottom={-extent}
      shadow-camera-near={40}
      shadow-camera-far={1200}
      shadow-bias={-0.0006}
      shadow-normalBias={0.75}
    />
  );
}

/** Static world for one race map: terrain, ribbon, props, pads, ramps, gates and scenery. */
export function TrackWorld({ map, geometry, quality }) {
  const sunDir = useMemo(() => new THREE.Vector3(...map.sky.sunDir).normalize(), [map]);
  const envOn = quality.environment !== false;
  const night = Boolean(map.weather?.night);
  return (
    <group>
      <hemisphereLight args={[map.sky.ambient, map.theme.edge, envOn ? 0.42 : 0.95]} />
      <ambientLight intensity={night ? 0.26 : envOn ? 0.08 : 0.28} color={map.sky.ambient} />
      <directionalLight
        position={[-sunDir.x * 260, 180, -sunDir.z * 260]}
        intensity={night ? 0.28 : 0.42}
        color={map.sky.horizon}
      />
      <SunLight map={map} quality={quality} />
      <Terrain map={map} geometry={geometry} quality={quality} />
      <TrackRibbon map={map} geometry={geometry} />
      <LakePlane map={map} />
      <SnowBanks map={map} geometry={geometry} quality={quality} />
      <DownhillStructures map={map} geometry={geometry} />
      <Obstacles map={map} geometry={geometry} quality={quality} />
      <Ramps geometry={geometry} />
      {geometry.boostPads.map((pad, index) => (
        <BoostPad key={pad.id} pad={pad} index={index} />
      ))}
      <Gates geometry={geometry} map={map} />
      <Scenery map={map} geometry={geometry} quality={quality} />
    </group>
  );
}

export { terrainHeightAt, hashString, TAU };
