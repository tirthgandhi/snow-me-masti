// 3D Physics Debug Visualization (toggled via F3 or the HUD button).
// Draws zero-allocation, pre-pooled debug lines and collision wireframes:
// - Velocity vector (green), forward heading (cyan), lateral drift slip (orange),
//   knockback impulse (red).
// - Ground detection raycast (green grounded / magenta airborne) & surface normal (yellow).
// - Rapier 3D live raycast hit sphere (gold).
// - Racer collision cylinders, track corridor boundaries, obstacle/boost volumes.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RACE_CONFIG } from "@snow-me-masti/shared";

function makeDynamicLine(color, maxPoints = 2) {
  const positions = new Float32Array(maxPoints * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
  const line = new THREE.Line(geometry, material);
  line.renderOrder = 30;
  line.frustumCulled = false;
  return { line, geometry, material, positions };
}

function setSegment(lineObj, ax, ay, az, bx, by, bz) {
  const p = lineObj.positions;
  p[0] = ax; p[1] = ay; p[2] = az;
  p[3] = bx; p[4] = by; p[5] = bz;
  lineObj.geometry.attributes.position.needsUpdate = true;
}

function TrackCorridorLines({ geometry }) {
  const { leftGeo, rightGeo } = useMemo(() => {
    const { samples, sampleCount, halfWidth } = geometry;
    const leftPts = new Float32Array((sampleCount + 1) * 3);
    const rightPts = new Float32Array((sampleCount + 1) * 3);
    for (let i = 0; i <= sampleCount; i += 1) {
      const s = samples[i % sampleCount];
      leftPts[i * 3] = s.x - s.normalX * halfWidth;
      leftPts[i * 3 + 1] = s.y + 1.5;
      leftPts[i * 3 + 2] = s.z - s.normalZ * halfWidth;
      rightPts[i * 3] = s.x + s.normalX * halfWidth;
      rightPts[i * 3 + 1] = s.y + 1.5;
      rightPts[i * 3 + 2] = s.z + s.normalZ * halfWidth;
    }
    const l = new THREE.BufferGeometry();
    l.setAttribute("position", new THREE.BufferAttribute(leftPts, 3));
    const r = new THREE.BufferGeometry();
    r.setAttribute("position", new THREE.BufferAttribute(rightPts, 3));
    return { leftGeo: l, rightGeo: r };
  }, [geometry]);

  useEffect(() => () => {
    leftGeo.dispose();
    rightGeo.dispose();
  }, [leftGeo, rightGeo]);

  return (
    <group>
      <line geometry={leftGeo}>
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.55} />
      </line>
      <line geometry={rightGeo}>
        <lineBasicMaterial color="#38bdf8" transparent opacity={0.55} />
      </line>
    </group>
  );
}

function RacerDebugVectors({ id, frameRef, isMe, net }) {
  const groupRef = useRef(null);
  const hitDotRef = useRef(null);
  const rapierDotRef = useRef(null);

  const lines = useMemo(() => ({
    velocity: makeDynamicLine("#22c55e"),
    heading: makeDynamicLine("#06b6d4"),
    lateral: makeDynamicLine("#fb923c"),
    knock: makeDynamicLine("#ef4444"),
    ray: makeDynamicLine("#a855f7"),
    normal: makeDynamicLine("#facc15"),
  }), []);

  useEffect(() => () => {
    for (const item of Object.values(lines)) {
      item.geometry.dispose();
      item.material.dispose();
    }
  }, [lines]);

  useFrame(() => {
    const racer = frameRef?.current?.get(id);
    if (!racer || !groupRef.current) return;

    const baseX = racer.x;
    const baseY = racer.worldY + 12;
    const baseZ = racer.z;

    // Velocity vector (scaled cleanly for visibility)
    const vScale = 0.22;
    setSegment(lines.velocity, baseX, baseY, baseZ, baseX + racer.vx * vScale, baseY + racer.vy * vScale, baseZ + racer.vz * vScale);

    // Forward heading vector
    const fx = Math.cos(racer.heading || 0);
    const fz = Math.sin(racer.heading || 0);
    setSegment(lines.heading, baseX, baseY + 1, baseZ, baseX + fx * 42, baseY + 1, baseZ + fz * 42);

    // Lateral velocity slip vector
    const rx = -fz;
    const rz = fx;
    const vLat = racer.vx * rx + racer.vz * rz;
    setSegment(lines.lateral, baseX, baseY + 2, baseZ, baseX + rx * vLat * 0.45, baseY + 2, baseZ + rz * vLat * 0.45);

    // Knockback impulse vector
    if (racer.knockMs > 0) {
      lines.knock.line.visible = true;
      setSegment(lines.knock, baseX, baseY + 3, baseZ, baseX + racer.knockVx * 0.25, baseY + 3, baseZ + racer.knockVz * 0.25);
    } else {
      lines.knock.line.visible = false;
    }

    // Ground detection raycast & hit normal
    const rayTopY = racer.worldY + 48;
    const hitY = racer.trackY;
    lines.ray.material.color.set(racer.airborne ? "#e879f9" : "#4ade80");
    setSegment(lines.ray, baseX, rayTopY, baseZ, baseX, hitY, baseZ);

    const nx = racer.groundNormalX ?? 0;
    const ny = racer.groundNormalY ?? 1;
    const nz = racer.groundNormalZ ?? 0;
    setSegment(lines.normal, baseX, hitY + 0.5, baseZ, baseX + nx * 26, hitY + 0.5 + ny * 26, baseZ + nz * 26);

    groupRef.current.position.set(baseX, racer.worldY + 14, baseZ);
    if (hitDotRef.current) {
      hitDotRef.current.position.set(baseX, hitY + 1, baseZ);
    }

    if (isMe && rapierDotRef.current) {
      const rp = net?.rapierStats?.hitPoint;
      if (net?.rapierStats?.rayHit && rp) {
        rapierDotRef.current.visible = true;
        rapierDotRef.current.position.set(rp.x, rp.y + 1.5, rp.z);
      } else {
        rapierDotRef.current.visible = false;
      }
    }
  });

  return (
    <group>
      <group ref={groupRef}>
        <mesh>
          <cylinderGeometry args={[RACE_CONFIG.PLAYER_RADIUS, RACE_CONFIG.PLAYER_RADIUS, 28, 14, 1, true]} />
          <meshBasicMaterial color={isMe ? "#fde047" : "#38bdf8"} wireframe transparent opacity={0.7} depthTest={false} />
        </mesh>
      </group>
      <mesh ref={hitDotRef}>
        <sphereGeometry args={[3.2, 8, 8]} />
        <meshBasicMaterial color="#4ade80" depthTest={false} />
      </mesh>
      {isMe && (
        <mesh ref={rapierDotRef} visible={false}>
          <sphereGeometry args={[4.4, 8, 8]} />
          <meshBasicMaterial color="#facc15" wireframe depthTest={false} />
        </mesh>
      )}
      <primitive object={lines.velocity.line} />
      <primitive object={lines.heading.line} />
      <primitive object={lines.lateral.line} />
      <primitive object={lines.knock.line} />
      <primitive object={lines.ray.line} />
      <primitive object={lines.normal.line} />
    </group>
  );
}

/** Complete physics debug layer mounted inside R3F when F3 debug mode is enabled. */
export function PhysicsDebug({ geometry, players, playerId, frameRef, net }) {
  return (
    <group>
      <TrackCorridorLines geometry={geometry} />

      {/* Obstacle & boost pad collision wireframes */}
      {geometry.obstacles.map((obs) => (
        <mesh key={obs.id} position={[obs.x, (obs.y || 0) + 22, obs.z]}>
          <cylinderGeometry args={[obs.radius, obs.radius, 44, 14, 1, true]} />
          <meshBasicMaterial color="#ef4444" wireframe transparent opacity={0.65} />
        </mesh>
      ))}
      {geometry.boostPads.map((pad) => (
        <mesh key={pad.id} position={[pad.x, (pad.y || 0) + 2, pad.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[pad.radius - 2, pad.radius, 24]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {(players || []).map((player) => (
        <RacerDebugVectors
          key={player.id}
          id={player.id}
          isMe={player.id === playerId}
          frameRef={frameRef}
          net={net}
        />
      ))}
    </group>
  );
}
