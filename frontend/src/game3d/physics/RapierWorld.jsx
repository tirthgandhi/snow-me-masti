// @react-three/rapier 3D physics integration for Snow Me Masti.
// Runs a fixed-timestep (1/60 s) Rapier world mirroring the shared track ribbon,
// obstacles, ramps, boost pad sensors, snowbank perimeter walls, and kinematic
// racer bodies driven cleanly via next-step transforms (zero fighting against
// server reconciliation). Also performs live Rapier raycast ground probes for
// slope normal verification and F3 debug visualization.

import { Component, Suspense, useMemo, useRef } from "react";
import {
  BallCollider,
  ConvexHullCollider,
  CuboidCollider,
  CylinderCollider,
  Physics,
  RigidBody,
  TrimeshCollider,
  useBeforePhysicsStep,
  useRapier,
} from "@react-three/rapier";
import * as THREE from "three";
import { PHYSICS, SURFACES } from "@snow-me-masti/shared";
import {
  RACER_COLLIDER_RADIUS,
  buildBoostSensors,
  buildBoundaryColliders,
  buildObstacleColliders,
  buildRampColliders,
  buildTrackTrimeshData,
} from "./rapier-geometry.js";
import { probeGroundWithRapier } from "./rapier-ground.js";

const QUAT = new THREE.Quaternion();
const EULER = new THREE.Euler(0, 0, 0, "YXZ");

class RapierErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Graceful fallback: authoritative shared physics continues seamlessly.
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function StaticTrackColliders({ geometry }) {
  const trimesh = useMemo(() => buildTrackTrimeshData(geometry), [geometry]);
  const obstacles = useMemo(() => buildObstacleColliders(geometry), [geometry]);
  const ramps = useMemo(() => buildRampColliders(geometry), [geometry]);
  const sensors = useMemo(() => buildBoostSensors(geometry), [geometry]);
  const walls = useMemo(() => buildBoundaryColliders(geometry), [geometry]);

  return (
    <>
      <RigidBody type="fixed" colliders={false} name="track-ribbon" friction={SURFACES.packed.muKinetic} restitution={0}>
        <TrimeshCollider args={[trimesh.vertices, trimesh.indices]} />
      </RigidBody>

      {obstacles.map((obs) => (
        <RigidBody
          key={obs.id}
          type="fixed"
          colliders={false}
          position={obs.position}
          friction={obs.friction}
          restitution={obs.restitution}
          name={obs.id}
        >
          {obs.shape === "cylinder" ? (
            <CylinderCollider args={obs.args} />
          ) : (
            <BallCollider args={obs.args} />
          )}
        </RigidBody>
      ))}

      {ramps.map((ramp) => (
        <RigidBody
          key={ramp.id}
          type="fixed"
          colliders={false}
          position={ramp.position}
          rotation={ramp.rotation}
          friction={ramp.friction}
          restitution={ramp.restitution}
          name={ramp.id}
        >
          <ConvexHullCollider args={[ramp.points]} />
        </RigidBody>
      ))}

      {sensors.map((pad) => (
        <RigidBody key={pad.id} type="fixed" colliders={false} position={pad.position} name={pad.id}>
          <CylinderCollider args={pad.args} sensor />
        </RigidBody>
      ))}

      {walls.map((wall) => (
        <RigidBody key={wall.id} type="fixed" colliders={false} position={wall.position} friction={0.2} restitution={0.35} name={wall.id}>
          <CuboidCollider args={wall.args} />
        </RigidBody>
      ))}
    </>
  );
}

function RacerPhysicsBody({ id, frameRef, isMe, net }) {
  const bodyRef = useRef(null);
  const { rapier, world } = useRapier();

  useBeforePhysicsStep(() => {
    const rb = bodyRef.current;
    const racer = frameRef?.current?.get(id);
    if (!rb || !racer) return;

    // Move kinematic collider cleanly to the next fixed-step predicted/interpolated pose.
    rb.setNextKinematicTranslation({ x: racer.x, y: racer.worldY + 14, z: racer.z });
    EULER.set(racer.lean || 0, -(racer.heading || 0) - (racer.slip || 0) * 0.5, 0);
    QUAT.setFromEuler(EULER);
    rb.setNextKinematicRotation({ x: QUAT.x, y: QUAT.y, z: QUAT.z, w: QUAT.w });

    if (isMe && net) {
      const ray = probeGroundWithRapier(
        rapier,
        world,
        racer.x,
        racer.worldY + 48,
        racer.z,
        240,
        rb,
      );
      net.rapierStats = {
        active: true,
        bodies: world.bodies.len(),
        colliders: world.colliders.len(),
        rayHit: ray.hit,
        rayDist: ray.hit ? ray.toi : 0,
        hitPoint: ray.point,
        hitNormal: ray.normal,
        slopeDeg: (ray.slopeAngle * 180) / Math.PI,
      };
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="kinematicPosition"
      colliders={false}
      ccd
      name={`racer-${id}`}
    >
      <CylinderCollider args={[14, RACER_COLLIDER_RADIUS]} friction={0.2} restitution={0.4} />
    </RigidBody>
  );
}

function RapierSceneBridge({ geometry, players, playerId, frameRef, net }) {
  const { world } = useRapier();
  useBeforePhysicsStep(() => {
    if (net && !net.rapierStats?.active) {
      net.rapierStats = {
        active: true,
        bodies: world.bodies.len(),
        colliders: world.colliders.len(),
        rayHit: false,
        rayDist: 0,
        hitPoint: null,
        hitNormal: null,
        slopeDeg: 0,
      };
    }
  });

  return (
    <>
      <StaticTrackColliders geometry={geometry} />
      {(players || []).map((player) => (
        <RacerPhysicsBody
          key={player.id}
          id={player.id}
          isMe={player.id === playerId}
          frameRef={frameRef}
          net={net}
        />
      ))}
    </>
  );
}

/**
 * Isolated Rapier 3D physics world. Wrapped in Suspense + ErrorBoundary so
 * WASM initialization never stalls rendering or crashes environments without WASM.
 */
export function RapierWorld({ geometry, players, playerId, frameRef, net, debug = false, paused = false }) {
  return (
    <RapierErrorBoundary>
      <Suspense fallback={null}>
        <Physics
          timeStep={PHYSICS.FIXED_DT}
          gravity={[0, -PHYSICS.AIR_GRAVITY, 0]}
          numSolverIterations={4}
          maxCcdSubsteps={2}
          interpolate
          paused={paused}
          debug={debug}
        >
          <RapierSceneBridge
            geometry={geometry}
            players={players}
            playerId={playerId}
            frameRef={frameRef}
            net={net}
          />
        </Physics>
      </Suspense>
    </RapierErrorBoundary>
  );
}
