import { memo, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SkyAndWeather, WeatherParticles, WindDrift } from "./SkyAndWeather.jsx";
import { SkyEnvironment, MistBanks, SunShafts } from "./Atmosphere.jsx";
import { PostProcessing, AdaptiveQuality } from "./PostFX.jsx";
import { TrackWorld } from "./TrackWorld.jsx";
import { RacerNode } from "./Racers.jsx";
import { RaceCamera, SnowSpray, SnowTrails } from "./RaceFx.jsx";
import { RapierWorld } from "./physics/index.js";
import { PhysicsDebug } from "./PhysicsDebug.jsx";

/**
 * Runs before every other useFrame subscriber: decays camera/particle FX and
 * samples all racers once per frame into a Map shared via a ref. Zero React
 * state updates happen at frame rate.
 */
function FrameState({ net, frameRef }) {
  useFrame((_state, delta) => {
    net.decayFx(delta);
    const racers = net.getRacers(performance.now());
    let map = frameRef.current;
    if (!map) {
      map = new Map();
      frameRef.current = map;
    }
    map.clear();
    for (const racer of racers) map.set(racer.id, racer);
  });
  return null;
}

function Racers({ players, playerId, quality, frameRef }) {
  const roster = useMemo(
    () => (players || []).map((player) => ({
      id: player.id,
      name: player.name,
      skaterId: player.skaterId,
      sledId: player.sledId,
      loadout: player.loadout,
      seatNumber: player.seatNumber,
      isMe: player.id === playerId,
    })),
    [players, playerId],
  );
  return (
    <>
      {roster.map((meta) => (
        <RacerNode key={meta.id} meta={meta} quality={quality} frameRef={frameRef} />
      ))}
    </>
  );
}

/**
 * The WebGL race world. Memoized so HUD state updates in the surrounding
 * RaceView never re-render the scene graph.
 */
export const RaceCanvas3D = memo(function RaceCanvas3D({
  map,
  geometry,
  net,
  playerId,
  players,
  settings,
  quality,
  debug = false,
  paused = false,
}) {
  const frameRef = useRef(null);
  const fogDensity = (map.weather?.fogDensity || 0.0006) * (quality.mist === false ? 0.55 : 0.66);
  // Cooler alpine haze: blend the pale fog swatch toward the zenith blue.
  const fogColor = useMemo(() => {
    const base = new THREE.Color(map.sky.fog || "#cbe7ff");
    const zenith = new THREE.Color(map.sky.top || "#123a66");
    return `#${base.lerp(zenith, map.weather?.night ? 0.35 : 0.2).getHexString()}`;
  }, [map]);
  const dpr = typeof window === "undefined" ? 1 : Math.min(quality.dpr, 2);
  const usingPost = Boolean(quality.postprocessing);

  return (
    <Canvas
      className="race-canvas"
      dpr={dpr}
      shadows={quality.shadows ? "soft" : false}
      gl={{
        antialias: Boolean(quality.antialias) && !usingPost,
        powerPreference: "high-performance",
        alpha: false,
      }}
      camera={{ fov: 62, near: 2, far: 5600, position: [0, 140, 260] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 0.95;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
    >
      <color attach="background" args={[map.sky.horizon]} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />
      <FrameState net={net} frameRef={frameRef} />
      <RaceCamera net={net} settings={settings} reducedMotion={Boolean(settings.reducedMotion)} />
      <SkyEnvironment map={map} quality={quality} />
      <TrackWorld map={map} geometry={geometry} quality={quality} />
      <SkyAndWeather map={map} geometry={geometry} quality={quality} />
      <MistBanks map={map} quality={quality} reducedMotion={Boolean(settings.reducedMotion)} />
      <SunShafts map={map} quality={quality} />
      <WeatherParticles map={map} geometry={geometry} quality={quality} />
      <WindDrift map={map} quality={quality} />
      <RapierWorld
        geometry={geometry}
        players={players}
        playerId={playerId}
        frameRef={frameRef}
        net={net}
        debug={debug}
        paused={paused}
      />
      <Racers players={players} playerId={playerId} quality={quality} frameRef={frameRef} />
      <SnowTrails players={players} frameRef={frameRef} />
      <SnowSpray net={net} quality={quality} frameRef={frameRef} />
      <PostProcessing quality={quality} net={net} map={map} />
      <AdaptiveQuality
        baseDpr={dpr}
        active={Boolean(quality.adaptiveResolution) && !debug}
        paused={paused}
      />
      {debug && (
        <PhysicsDebug
          geometry={geometry}
          players={players}
          playerId={playerId}
          frameRef={frameRef}
          net={net}
        />
      )}
    </Canvas>
  );
});
