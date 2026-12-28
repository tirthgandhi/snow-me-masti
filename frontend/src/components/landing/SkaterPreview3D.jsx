import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DEFAULT_SLED_ID } from "@snow-me-masti/shared";
import { RacerNode } from "../../game3d/Racers.jsx";

function CameraSetup() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 20, 92);
    camera.lookAt(0, 10, 0);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

function Rig({ skaterId, sledId, spin, manualYaw, zoomRef }) {
  const group = useRef(null);
  const frameMap = useMemo(
    () => new Map([[
      "preview",
      {
        x: 0,
        z: 0,
        worldY: 0,
        heading: -0.32,
        speed: 0,
        boosting: false,
        finished: false,
        slip: 0,
        lean: 0,
        airborne: false,
        vy: 0,
        slopeAngle: 0,
        wobble: 0,
        seatNumber: 1,
        drifting: false,
        compression: 0,
        crashed: false,
        crashMs: 0,
        recoveryMs: 0,
      },
    ]]), [],
  );
  const frameRef = useMemo(() => ({ current: frameMap }), [frameMap]);
  const meta = useMemo(
    () => ({
      id: "preview",
      skaterId,
      sledId: sledId || DEFAULT_SLED_ID,
      name: "",
      seatNumber: 1,
      isMe: true,
      loadout: {},
    }),
    [skaterId, sledId],
  );

  useFrame((_state, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(0.05, delta);
    if (spin) g.rotation.y += dt * 0.32;
    g.rotation.y += (manualYaw.current - g.rotation.y) * Math.min(1, dt * 6);
    const zoom = zoomRef?.current || 1;
    const targetScale = Math.max(0.72, Math.min(1.35, zoom));
    g.scale.x += (targetScale - g.scale.x) * Math.min(1, dt * 5);
    g.scale.y = g.scale.x;
    g.scale.z = g.scale.x;
  });

  return (
    <group ref={group} rotation={[0, -0.55, 0]} scale={0.96}>
      <RacerNode meta={meta} quality={{ shadows: false }} frameRef={frameRef} />
    </group>
  );
}

/**
 * Live 3D skater preview reused across the identity panel, the skater
 * carousel and full-screen selection. Drag to rotate and scroll to zoom.
 */
export default function SkaterPreview3D({
  skaterId,
  sledId,
  interactive = false,
  spin = true,
  className = "",
}) {
  const manualYaw = useRef(0);
  const zoomRef = useRef(1);
  const dragRef = useRef({ active: false, x: 0 });

  function handlePointerDown(event) {
    if (!interactive) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { active: true, x: event.clientX };
  }

  function handlePointerMove(event) {
    if (!interactive || !dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.x;
    dragRef.current.x = event.clientX;
    manualYaw.current += dx * 0.012;
  }

  function handlePointerUp(event) {
    if (!interactive) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragRef.current.active = false;
  }

  function handleWheel(event) {
    if (!interactive) return;
    event.preventDefault();
    zoomRef.current = Math.max(0.75, Math.min(1.35, zoomRef.current - event.deltaY * 0.0012));
  }

  function handleDoubleClick() {
    if (!interactive) return;
    manualYaw.current = 0;
    zoomRef.current = 1;
  }

  return (
    <div
      className={`skater-preview3d ${interactive ? "skater-preview3d-interactive" : ""} ${className}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onDoubleClick={handleDoubleClick}
      role={interactive ? "img" : undefined}
      aria-label={interactive ? "3D skater preview. Drag to rotate and scroll to zoom." : undefined}
    >
      <Canvas
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        camera={{ fov: 30, near: 0.5, far: 600, position: [0, 20, 92] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <CameraSetup />
        <ambientLight intensity={1.05} color="#dceeff" />
        <hemisphereLight args={["#e8f6ff", "#1c3a58", 0.9]} />
        <directionalLight position={[46, 74, 66]} intensity={2.4} color="#fff2dc" />
        <directionalLight position={[-58, 40, -50]} intensity={1.4} color="#55d6ff" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4, 0]}>
          <ringGeometry args={[24, 30, 56]} />
          <meshBasicMaterial color="#55d6ff" transparent opacity={0.28} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
          <circleGeometry args={[23.5, 48]} />
          <meshBasicMaterial color="#0a2237" transparent opacity={0.55} />
        </mesh>
        <Rig skaterId={skaterId} sledId={sledId} spin={spin} manualYaw={manualYaw} zoomRef={zoomRef} />
      </Canvas>
      <span className="skater-preview-glow" aria-hidden="true" />
      <span className="skater-preview-floor" aria-hidden="true" />
    </div>
  );
}
