import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getMapById, getTrackGeometry } from "@snow-me-masti/shared";
import { SkyAndWeather, WeatherParticles } from "../../game3d/SkyAndWeather.jsx";
import { TrackWorld } from "../../game3d/TrackWorld.jsx";
import { useGameStore } from "../../store/useGameStore.js";
import { resolveQuality } from "../../lib/settings.js";

function OrbitRig({ geometry }) {
  const { camera } = useThree();
  const bounds = geometry.bounds;
  const center = useMemo(() => {
    const samples = geometry.samples;
    let y = 0;
    for (const sample of samples) y += sample.y;
    return {
      x: (bounds.minX + bounds.maxX) / 2,
      z: (bounds.minZ + bounds.maxZ) / 2,
      y: y / Math.max(1, samples.length),
      span: Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ),
    };
  }, [geometry, bounds]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const radius = center.span * 0.46;
    const height = Math.max(70, center.span * 0.2);
    const angle = t * 0.055 + 0.6;
    camera.position.set(
      center.x + Math.cos(angle) * radius,
      center.y + height + Math.sin(t * 0.12) * height * 0.08,
      center.z + Math.sin(angle) * radius * 0.86,
    );
    camera.lookAt(center.x, center.y + 12, center.z);
    if (Math.abs(camera.fov - 46) > 0.01) {
      camera.fov = 46;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

function SceneContents({ map, geometry, quality }) {
  return (
    <>
      <color attach="background" args={[map.sky.horizon]} />
      <fogExp2 attach="fog" args={[map.sky.fog, (map.weather?.fogDensity || 0.0006) * 0.72]} />
      <TrackWorld map={map} geometry={geometry} quality={quality} />
      <SkyAndWeather map={map} geometry={geometry} quality={quality} />
      <WeatherParticles map={map} geometry={geometry} quality={quality} />
      <OrbitRig geometry={geometry} />
    </>
  );
}

/**
 * Cinematic 3D backdrop for the main menu: the selected winter trail slowly
 * orbits with the same world/sky/weather builder used by live racing.
 */
export default function MenuScene({ mapId }) {
  const settings = useGameStore((state) => state.settings);
  const quality = useMemo(() => {
    const base = resolveQuality(settings);
    return { ...base, dpr: Math.min(base.dpr, 1.5) };
  }, [settings]);
  const map = getMapById(mapId);
  const geometry = useMemo(() => getTrackGeometry(mapId), [mapId]);
  const frameRef = useRef(null);

  return (
    <div className="menu-scene" ref={frameRef} aria-hidden="true">
      <Canvas
        dpr={Math.min(quality.dpr, 1.5)}
        shadows={quality.shadows ? "soft" : false}
        gl={{ antialias: false, powerPreference: "high-performance", alpha: false }}
        camera={{ fov: 46, near: 4, far: 7000, position: [0, 240, 520] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.04;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <SceneContents map={map} geometry={geometry} quality={quality} />
      </Canvas>
    </div>
  );
}
