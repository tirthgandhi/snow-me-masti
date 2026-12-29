import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SURFACES } from "@snow-me-masti/shared";
import { cameraSensitivityFactor } from "../lib/settings.js";
import { resolveRacerLooks } from "./Racers.jsx";

const CAMERA_MODES = [
  // Closer default framing keeps the bunny readable without covering the track ahead.
  { id: "chase", label: "Chase", distance: 96, height: 40, ahead: 60, fov: 62 },
  { id: "far", label: "Wide", distance: 164, height: 80, ahead: 84, fov: 55 },
  { id: "hood", label: "Close", distance: 32, height: 19, ahead: 84, fov: 72 },
];

const TRAIL_PALETTES = {
  mist: ["#ffffff", "#e0f2fe", "#f8fafc"],
  aurora: ["#34d399", "#38bdf8", "#c084fc"],
  gold: ["#fde68a", "#fbbf24", "#fb923c"],
  diamond: ["#ffffff", "#bae6fd", "#7dd3fc"],
};

function cameraFocus(net) {
  const local = net.predictor.visual();
  if (local) {
    const y = net.geometry.heightAt(local.x, local.z);
    return {
      x: local.x,
      z: local.z,
      y,
      heading: local.heading,
      speed: local.speed,
      boostMs: local.boostMs || 0,
      airborne: local.airborne,
      slip: Number(local.slip) || 0,
      drifting: Boolean(local.drifting),
      lean: Number(local.lean) || 0,
    };
  }
  // Countdown before racing: frame our starting-grid slot.
  const me = net.room?.players?.find((player) => player.id === net.playerId);
  const grid = net.gridPosition(me?.seatNumber || 1);
  return {
    x: grid.x,
    z: grid.z,
    y: net.geometry.heightAt(grid.x, grid.z),
    heading: grid.heading,
    speed: 0,
    boostMs: 0,
    airborne: false,
    slip: 0,
    drifting: false,
    lean: 0,
  };
}

function approachAngle(current, target, alpha) {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * alpha;
}

/**
 * Cinematic chase camera: spring-damped follow, smoothed heading, speed-scaled
 * look-ahead, terrain-aware lift, landing compression, drift banking and
 * multi-frequency speed rumble. Free-look yaw/pitch is layered on top.
 */
export function RaceCamera({ net, settings, reducedMotion = false }) {
  const smoothedPos = useRef(new THREE.Vector3());
  const smoothedLook = useRef(new THREE.Vector3());
  const initialized = useRef(false);
  const rig = useRef({
    heading: null,
    airborne: false,
    landOffset: 0,
    landVel: 0,
    bank: 0,
    boostPulse: 0,
  });
  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempLook = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const camera = state.camera;
    const time = state.clock.elapsedTime;
    const focus = cameraFocus(net);
    const settingsNow = settings || net.getSettings();
    const mode = CAMERA_MODES[(net.cameraMode || 0) % CAMERA_MODES.length];
    const sensitivity = cameraSensitivityFactor(settingsNow);
    const speedRatio = Math.max(0, Math.min(1.35, Math.abs(focus.speed) / 370));
    const boosting = focus.boostMs > 0;
    const r = rig.current;

    // Landing compression spring: air -> ground or hard jolt kicks the rig down.
    if (r.airborne && !focus.airborne && net.status === "racing") {
      r.landVel -= 78 + speedRatio * 82 + (net.landFx || 0) * 70;
    }
    r.airborne = Boolean(focus.airborne);
    r.landVel += (-r.landOffset * 150 - r.landVel * 15) * dt;
    r.landOffset = Math.max(-26, Math.min(9, r.landOffset + r.landVel * dt));
    r.boostPulse += ((boosting ? 1 : 0) - r.boostPulse) * (1 - Math.exp(-6 * dt));

    // Smooth heading drives the chase arm so hard carves arc instead of snapping.
    if (r.heading === null) r.heading = focus.heading;
    r.heading = approachAngle(r.heading, focus.heading, 1 - Math.exp(-6.5 * dt));

    let targetX;
    let targetY;
    let targetZ;
    let lookX = focus.x;
    let lookY = focus.y + 13;
    let lookZ = focus.z;

    if (net.status === "countdown") {
      // Slow cinematic crane around the staged racer during the countdown.
      const orbit = r.heading + Math.PI + Math.sin(time * 0.42) * 0.62;
      const radius = 82 + Math.sin(time * 0.31) * 10;
      targetX = focus.x + Math.cos(orbit) * radius;
      targetZ = focus.z + Math.sin(orbit) * radius;
      targetY = focus.y + 29 + Math.sin(time * 0.5) * 5;
    } else {
      // Behind the racer: heading points travel direction, so add PI for behind.
      const behindAngle = r.heading + Math.PI + net.look.yaw;
      const pitchLift = Math.sin(net.look.pitch) * mode.distance;
      const distance = mode.distance + speedRatio * 9 - r.boostPulse * 6;
      targetX = focus.x + Math.cos(behindAngle) * distance;
      targetZ = focus.z + Math.sin(behindAngle) * distance;
      // Terrain-aware floor: keep the camera above ridges behind the rider.
      const floor = net.geometry.heightAt(targetX, targetZ) + 15;
      targetY = Math.max(
        floor,
        focus.y + mode.height + pitchLift - speedRatio * 4 + (focus.airborne ? 4 : 0),
      );
      // Look-ahead pulls into the turn with speed and leans with drift slip.
      const lookHeading = focus.heading + net.look.yaw;
      const ahead = mode.ahead * (1 + speedRatio * 0.3);
      const forwardX = Math.cos(lookHeading);
      const forwardZ = Math.sin(lookHeading);
      const sideX = -forwardZ;
      const sideZ = forwardX;
      const driftLead = Math.max(-1, Math.min(1, focus.slip * 1.6 + (focus.drifting ? focus.slip * 0.8 : 0)));
      lookX = focus.x + forwardX * ahead + sideX * driftLead * 26;
      lookZ = focus.z + forwardZ * ahead + sideZ * driftLead * 26;
      lookY = focus.y + 12 - net.look.pitch * 26 + (focus.airborne ? 4 : 0);
    }

    tempPos.set(targetX, targetY, targetZ);
    tempLook.set(lookX, lookY, lookZ);

    if (!initialized.current) {
      smoothedPos.current.copy(tempPos);
      smoothedLook.current.copy(tempLook);
      initialized.current = true;
    }

    const followRate = (net.status === "countdown" ? 2.6 : 7.5) * (0.72 + sensitivity * 0.4);
    const alpha = 1 - Math.exp(-followRate * dt);
    // Vertical follow is a touch softer, giving the camera weight over crests.
    const alphaY = 1 - Math.exp(-(net.status === "countdown" ? 2.6 : 4.8) * (0.72 + sensitivity * 0.4) * dt);
    smoothedPos.current.x += (tempPos.x - smoothedPos.current.x) * alpha;
    smoothedPos.current.z += (tempPos.z - smoothedPos.current.z) * alpha;
    smoothedPos.current.y += (tempPos.y - smoothedPos.current.y) * alphaY;
    smoothedLook.current.lerp(tempLook, 1 - Math.exp(-(net.status === "countdown" ? 2.6 : 9.2) * dt));

    // Bank into drifts + free-look; reduced-motion dampens tilt heavily.
    const slipNow = Number(net.predictor.state?.slip) || 0;
    const bankTarget = net.status === "racing"
      ? (-net.look.yaw * 0.15 - slipNow * 0.06 - focus.lean * 0.03) * (0.3 + speedRatio * 0.7)
      : 0;
    r.bank += (bankTarget - r.bank) * (1 - Math.exp(-4.2 * dt));

    // Impact / landing impulse decays quickly into the shake amplitude.
    const impact = net.shake || 0;
    const motionScale = reducedMotion ? 0.18 : 1;
    const rumble = speedRatio * speedRatio * 0.36;
    const boostRumble = r.boostPulse * 0.22 + (net.boostFx || 0) * 0.3;
    const amplitude = (rumble + boostRumble + impact * 2.4) * motionScale;
    const shakeX = (Math.sin(time * 47.3) + Math.sin(time * 91.7) * 0.4 + Math.sin(time * 27.1) * 0.25) * amplitude;
    const shakeY = (Math.cos(time * 53.1) * 0.8 + Math.sin(time * 71.9) * 0.3) * amplitude;
    const shakeZ = Math.cos(time * 43.9) * amplitude;

    const dip = r.landOffset;
    camera.position.set(
      smoothedPos.current.x + shakeX,
      smoothedPos.current.y + shakeY + dip,
      smoothedPos.current.z + shakeZ,
    );
    // Landing also pitches the look point slightly down, then springs back.
    tempLook.set(
      smoothedLook.current.x + shakeX * 0.3,
      smoothedLook.current.y + shakeY * 0.3 + dip * 0.35,
      smoothedLook.current.z,
    );
    camera.lookAt(tempLook);
    if (net.status === "racing") {
      camera.rotation.z += r.bank * motionScale;
    }

    const fovTarget =
      mode.fov
      + speedRatio * 12
      + r.boostPulse * 7
      + (net.boostFx || 0) * 6
      - Math.max(0, -dip) * 0.18;
    if (Math.abs(camera.fov - fovTarget) > 0.02) {
      camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-5 * dt));
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

// ---------- snow spray particles ----------

function makeSoftDotTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.42, "rgba(255,255,255,0.66)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

const SPRAY_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (430.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const SPRAY_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r = length(q);
    float soft = texture2D(uMap, gl_PointCoord).a;
    // Soft snow puff core plus a six-point crystal flare.
    float ang = atan(q.y, q.x);
    float arms = pow(abs(cos(ang * 3.0)), 7.0) * smoothstep(0.5, 0.06, r) * smoothstep(0.03, 0.14, r);
    float core = smoothstep(0.48, 0.04, r);
    float mask = clamp(soft * 0.62 + core * 0.32 + arms * 0.34, 0.0, 1.0);
    float alpha = mask * vAlpha;
    if (alpha < 0.012) discard;
    vec3 col = mix(vColor, vec3(1.0), core * 0.22);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const scratchColor = new THREE.Color();

/**
 * Pooled snow spray, carve rooster tails, boost sparks and landing bursts for
 * every racer, emitted from the simulated (predicted/interpolated) frame.
 */
export function SnowSpray({ net, quality, frameRef }) {
  const capacity = Math.max(140, Math.min(1400, Math.round(360 * (quality?.particles || 1))));
  const density = quality?.particles || 1;
  const pointsRef = useRef(null);
  const particleState = useRef(null);

  const built = useMemo(() => {
    const positions = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const sizes = new Float32Array(capacity);
    const alphas = new Float32Array(capacity);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, capacity);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const texture = makeSoftDotTexture();
    const material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture } },
      vertexShader: SPRAY_VERTEX,
      fragmentShader: SPRAY_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 8;
    return { geometry, material, texture, points };
  }, [capacity]);

  useEffect(() => () => {
    built.geometry.dispose();
    built.material.dispose();
    built.texture.dispose();
  }, [built]);

  useEffect(() => {
    particleState.current = {
      pool: Array.from({ length: capacity }, () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, r: 1, g: 1, b: 1 })),
      cursor: 0,
      emit: new Map(),
      palettes: new Map(),
    };
    return () => {
      particleState.current = null;
    };
  }, [capacity]);

  useFrame((state, delta) => {
    const store = particleState.current;
    const points = pointsRef.current;
    if (!store || !points) return;
    const dt = Math.min(0.05, delta);
    const racers = frameRef.current ? [...frameRef.current.values()] : [];
    const pool = store.pool;
    const cursorSeed = store.cursor;

    // Palette per racer from their equipped trail item.
    for (const racer of racers) {
      if (store.palettes.has(racer.id)) continue;
      const looks = resolveRacerLooks({ skaterId: racer.skaterId, sledId: racer.sledId, loadout: racer.loadout });
      const effect = looks.trail?.effect || "mist";
      const palette = (TRAIL_PALETTES[effect] || TRAIL_PALETTES.mist).map((hex) => new THREE.Color(hex));
      store.palettes.set(racer.id, { palette, effect, glow: new THREE.Color(looks.deck.glow) });
    }

    const spawn = (racer, look) => {
      const cosH = Math.cos(racer.heading);
      const sinH = Math.sin(racer.heading);
      const speedAbs = Math.max(0, Math.abs(racer.speed));
      const drifting = racer.drifting;
      const side = (Math.random() - 0.5) * (drifting ? 20 : 11);
      const p = pool[store.cursor];
      store.cursor = (store.cursor + 1) % capacity;

      p.age = 0;
      p.x = racer.x - cosH * 19 - sinH * side + (Math.random() - 0.5) * 5;
      p.z = racer.z - sinH * 19 + cosH * side + (Math.random() - 0.5) * 5;
      p.y = racer.worldY + 1.6 + Math.random() * 2.2;
      const kick = drifting ? 0.32 : 0.16;
      p.vx = -cosH * speedAbs * kick - sinH * side * 0.75 + (Math.random() - 0.5) * 22;
      p.vz = -sinH * speedAbs * kick + cosH * side * 0.75 + (Math.random() - 0.5) * 22;
      p.vy = 18 + Math.random() * 38 + (drifting ? 26 : 0) + (racer.boosting ? 14 : 0);
      p.life = 0.34 + Math.random() * (drifting ? 0.62 : 0.46);
      p.size = (drifting ? 11 : 7) + Math.random() * 8 + (racer.boosting ? 3 : 0);

      const palette = look.palette[Math.floor(Math.random() * look.palette.length)];
      scratchColor.copy(palette);
      if (racer.boosting && Math.random() < 0.6) scratchColor.lerp(look.glow, 0.65);
      if (racer.surface === "ice") scratchColor.lerp(ICE_TINT, 0.6);
      else if (racer.surface === "rough") scratchColor.lerp(ROUGH_TINT, 0.4);
      else if (racer.surface === "fresh" || racer.surface === "off") scratchColor.lerp(WHITE, 0.45);
      p.r = scratchColor.r;
      p.g = scratchColor.g;
      p.b = scratchColor.b;
    };

    // Synchronized physics impact bursts (obstacle hit, racer bump, crash, hard landing).
    const fxEvents = net.drainFxEvents ? net.drainFxEvents() : [];
    for (const evt of fxEvents) {
      if (evt.type !== "obstacle" && evt.type !== "racer" && evt.type !== "recovery" && !evt.crashed) continue;
      const recovery = evt.type === "recovery";
      const burstCount = recovery ? 18 : evt.crashed ? 20 : evt.type === "obstacle" ? 12 : 10;
      const worldY = net.geometry.heightAt(evt.x, evt.z) + (recovery ? 3 : (evt.y || 2));
      for (let i = 0; i < burstCount; i += 1) {
        const angle = (i / burstCount) * Math.PI * 2 + Math.random() * 0.35;
        const speed = 75 + Math.random() * (evt.crashed ? 140 : 95);
        const p = pool[store.cursor];
        store.cursor = (store.cursor + 1) % capacity;
        p.age = 0;
        p.life = 0.38 + Math.random() * 0.32;
        p.x = evt.x + Math.cos(angle) * 5;
        p.y = worldY + 4;
        p.z = evt.z + Math.sin(angle) * 5;
        p.vx = Math.cos(angle) * speed;
        p.vz = Math.sin(angle) * speed;
        p.vy = 42 + Math.random() * 68;
        p.size = (recovery ? 11 : evt.crashed ? 13 : 9) + Math.random() * 6;
        if (recovery) {
          p.r = 0.74; p.g = 0.92; p.b = 1;
        } else if (evt.type === "racer" && i % 3 === 0) {
          p.r = 1; p.g = 0.85; p.b = 0.35;
        } else if (evt.type === "obstacle" && i % 3 === 0) {
          p.r = 0.78; p.g = 0.9; p.b = 1;
        } else {
          p.r = 0.95; p.g = 0.98; p.b = 1;
        }
      }
    }

    for (const racer of racers) {
      const look = store.palettes.get(racer.id);
      if (!look) continue;
      const speedAbs = Math.abs(racer.speed);
      const grounded = !racer.airborne;
      const celebrating = racer.finished;
      let rate = 0;
      if (grounded && speedAbs > 45) {
        const surface = SURFACES[racer.surface] || SURFACES.packed;
        rate = (10 + 26 * Math.min(1.5, speedAbs / 300)) * surface.spray;
        if (racer.drifting) rate += 74;
        if (racer.boosting) rate += 68;
        if (celebrating) rate += 30;
      }
      if (rate <= 0) continue;
      let acc = (store.emit.get(racer.id) || 0) + dt * rate * density;
      let count = Math.min(7, Math.floor(acc));
      acc -= count;
      store.emit.set(racer.id, acc);
      while (count > 0) {
        spawn(racer, look);
        count -= 1;
      }
    }
    void cursorSeed;

    // Integrate + write buffers.
    const { geometry } = built;
    const positions = geometry.attributes.position.array;
    const colors = geometry.attributes.aColor.array;
    const sizes = geometry.attributes.aSize.array;
    const alphas = geometry.attributes.aAlpha.array;
    const drag = Math.exp(-2.1 * dt);
    for (let i = 0; i < capacity; i += 1) {
      const p = pool[i];
      if (p.life <= 0) {
        alphas[i] = 0;
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.life = 0;
        alphas[i] = 0;
        continue;
      }
      p.vy -= 118 * dt;
      p.vx *= drag;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      colors[i * 3] = p.r;
      colors[i * 3 + 1] = p.g;
      colors[i * 3 + 2] = p.b;
      sizes[i] = p.size * (0.65 + t * 1.25);
      alphas[i] = Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (1 - t) * 0.78;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.aColor.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
    geometry.attributes.aAlpha.needsUpdate = true;

    // Landing puff: burst from the local racer.
    const landFx = net.landFx || 0;
    if (landFx > 0.72 && !store.landBurstDone) {
      store.landBurstDone = true;
      const local = frameRef.current?.get(net.playerId);
      if (local) {
        for (let i = 0; i < 14; i += 1) {
          const angle = (i / 14) * Math.PI * 2;
          const p = pool[store.cursor];
          store.cursor = (store.cursor + 1) % capacity;
          p.age = 0;
          p.life = 0.42 + Math.random() * 0.25;
          p.x = local.x + Math.cos(angle) * 10;
          p.y = local.worldY + 2;
          p.z = local.z + Math.sin(angle) * 10;
          p.vx = Math.cos(angle) * 120;
          p.vz = Math.sin(angle) * 120;
          p.vy = 30 + Math.random() * 30;
          p.size = 11 + Math.random() * 7;
          p.r = 0.95; p.g = 0.98; p.b = 1;
        }
      }
    } else if (landFx < 0.2) {
      store.landBurstDone = false;
    }
    void state;
  });

  return <points ref={pointsRef} geometry={built.geometry} material={built.material} frustumCulled={false} />;
}

const WHITE = new THREE.Color("#ffffff");
const ICE_TINT = new THREE.Color("#a5f3fc");
const ROUGH_TINT = new THREE.Color("#cbd5e1");

// ---------- persistent dual-runner carved snow tracks & cosmetic trails ----------

const TRAIL_SEGMENTS = 44;

function buildRibbonBuffers(segmentCount) {
  const vertexCount = segmentCount * 2;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array((segmentCount - 1) * 6);
  let cursor = 0;
  for (let i = 0; i < segmentCount - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices[cursor] = a; indices[cursor + 1] = b; indices[cursor + 2] = c;
    indices[cursor + 3] = b; indices[cursor + 4] = d; indices[cursor + 5] = c;
    cursor += 6;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  return { geometry, positions, colors };
}

/**
 * Dual-runner carved snow tracks stamped directly beneath each sled's left &
 * right runners, plus a colored wake accent for equipped trail cosmetics.
 * Width widens while drifting; lifts/resets cleanly on jumps.
 */
export function SnowTrails({ players, frameRef }) {
  const groupRef = useRef(null);

  const store = useMemo(() => {
    const group = new THREE.Group();
    const trails = [];
    return { group, trails };
  }, []);

  useEffect(() => {
    for (const child of [...store.group.children]) {
      store.group.remove(child);
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }
    store.trails = players.map((player) => {
      const looks = resolveRacerLooks(player);
      const effect = looks.trail?.effect || "mist";
      const runnerOffset = looks.sled?.runnerOffset || 5.6;
      const baseColor = new THREE.Color(
        effect === "aurora" ? "#34d399"
          : effect === "gold" ? "#fbbf24"
            : effect === "diamond" ? "#7dd3fc"
              : "#93b8d9",
      );
      const left = buildRibbonBuffers(TRAIL_SEGMENTS);
      const right = buildRibbonBuffers(TRAIL_SEGMENTS);
      const material = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: effect === "mist" ? 0.38 : 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: effect === "mist",
      });
      const leftMesh = new THREE.Mesh(left.geometry, material);
      const rightMesh = new THREE.Mesh(right.geometry, material);
      leftMesh.frustumCulled = false;
      rightMesh.frustumCulled = false;
      leftMesh.renderOrder = 3;
      rightMesh.renderOrder = 3;
      store.group.add(leftMesh, rightMesh);
      return {
        id: player.id,
        effect,
        runnerOffset,
        baseColor,
        material,
        left,
        right,
        count: 0,
        lastSampleAt: 0,
        lastX: 0,
        lastZ: 0,
      };
    });
    return () => {
      for (const child of [...store.group.children]) {
        store.group.remove(child);
        child.geometry?.dispose?.();
        child.material?.dispose?.();
      }
    };
  }, [players, store]);

  useFrame((state) => {
    const now = state.clock.elapsedTime * 1000;
    const racers = frameRef.current;
    if (!racers) return;
    for (const trail of store.trails) {
      const racer = racers.get(trail.id);
      if (!racer) continue;
      const speedAbs = Math.abs(racer.speed);
      const shouldSample = !racer.airborne && speedAbs > 50 && now - trail.lastSampleAt > 24;
      if (!shouldSample) continue;

      const jumped = Math.hypot(racer.x - trail.lastX, racer.z - trail.lastZ) > 150;
      if (jumped) trail.count = 0;
      trail.lastSampleAt = now;
      trail.lastX = racer.x;
      trail.lastZ = racer.z;

      const cosH = Math.cos(racer.heading);
      const sinH = Math.sin(racer.heading);
      const rx = -sinH;
      const rz = cosH;
      const halfGroove = racer.drifting ? 3.2 : racer.surface === "fresh" ? 2.4 : 1.35;
      const slipOffset = racer.slip * 10;
      const cx = racer.x - cosH * 20;
      const cz = racer.z - sinH * 20;
      const py = racer.trackY + 0.55;

      const writePair = (ribbon, lateralCenter) => {
        const pArr = ribbon.positions;
        const cArr = ribbon.colors;
        const lx = cx + rx * (lateralCenter - halfGroove);
        const lz = cz + rz * (lateralCenter - halfGroove);
        const ux = cx + rx * (lateralCenter + halfGroove);
        const uz = cz + rz * (lateralCenter + halfGroove);
        const idx = trail.count < TRAIL_SEGMENTS ? trail.count : TRAIL_SEGMENTS - 1;
        if (trail.count >= TRAIL_SEGMENTS) {
          pArr.copyWithin(0, 6);
          cArr.copyWithin(0, 6);
        }
        const vOff = idx * 6;
        pArr[vOff] = lx; pArr[vOff + 1] = py; pArr[vOff + 2] = lz;
        pArr[vOff + 3] = ux; pArr[vOff + 4] = py; pArr[vOff + 5] = uz;

        const r = trail.baseColor.r;
        const g = trail.baseColor.g;
        const b = trail.baseColor.b;
        const sampleCount = Math.min(trail.count + 1, TRAIL_SEGMENTS);
        for (let k = 0; k < sampleCount; k += 1) {
          const fade = (k + 1) / sampleCount;
          const shade = 0.72 + fade * 0.28;
          const co = k * 6;
          cArr[co] = r * shade; cArr[co + 1] = g * shade; cArr[co + 2] = b * shade;
          cArr[co + 3] = r * shade; cArr[co + 4] = g * shade; cArr[co + 5] = b * shade;
        }
        ribbon.geometry.setDrawRange(0, Math.max(0, (sampleCount - 1) * 6));
        ribbon.geometry.attributes.position.needsUpdate = true;
        ribbon.geometry.attributes.color.needsUpdate = true;
      };

      writePair(trail.left, -trail.runnerOffset + slipOffset);
      writePair(trail.right, trail.runnerOffset + slipOffset);
      if (trail.count < TRAIL_SEGMENTS) trail.count += 1;
    }
  });

  useEffect(() => () => {
    for (const child of [...store.group.children]) {
      store.group.remove(child);
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }
  }, [store]);

  return <primitive ref={groupRef} object={store.group} />;
}

export { CAMERA_MODES };
