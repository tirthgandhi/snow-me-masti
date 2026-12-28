import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";

const DURATION = 7.2;
const MODEL_URL = "/models/Xbot.glb";

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function dressCharacter(scene) {
  scene.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    object.frustumCulled = false;
    const convert = (material) => {
      const next = material.clone();
      const name = String(material.name || "").toLowerCase();
      if (name.includes("joint")) {
        next.color = new THREE.Color("#16314d");
        next.roughness = 0.48;
        next.metalness = 0.28;
      } else {
        next.color = new THREE.Color("#2f6fb5");
        next.roughness = 0.7;
        next.metalness = 0.06;
      }
      return next;
    };
    object.material = Array.isArray(object.material)
      ? object.material.map(convert)
      : convert(object.material);
  });
}

/**
 * Cinematic boy skater built on the licensed animated Xbot GLB (Mixamo rig,
 * idle + run skeletal clips from the three.js examples). Winter helmet,
 * goggles, board and a ride pose are layered around the animated rig, and the
 * drift, lean, crouch and camera-facing body rotation are driven every frame.
 */
export default function IntroSkater({ stateRef, scale = 2.15 }) {
  const root = useRef(null);
  const board = useRef(null);
  const rider = useRef(null);
  const modelWrap = useRef(null);

  const { scene, animations } = useGLTF(MODEL_URL);
  const { actions } = useAnimations(animations, modelWrap);

  useMemo(() => dressCharacter(scene), [scene]);

  const runAction = actions?.run || null;
  const idleAction = actions?.idle || null;

  useEffect(() => {
    if (runAction) {
      runAction.reset();
      runAction.setLoop(THREE.LoopRepeat, Infinity);
      runAction.play();
    }
    if (idleAction) {
      idleAction.reset();
      idleAction.setLoop(THREE.LoopRepeat, Infinity);
      idleAction.play();
    }
    return () => {
      runAction?.stop();
      idleAction?.stop();
    };
  }, [runAction, idleAction]);

  const mats = useMemo(() => ({
    board: new THREE.MeshStandardMaterial({ color: "#0d2440", roughness: 0.42, metalness: 0.2 }),
    boardGlow: new THREE.MeshStandardMaterial({ color: "#55d6ff", emissive: "#2bb7ff", emissiveIntensity: 1.2, roughness: 0.4 }),
    boot: new THREE.MeshStandardMaterial({ color: "#111a2b", roughness: 0.7 }),
    beanie: new THREE.MeshStandardMaterial({ color: "#55d6ff", roughness: 0.55 }),
    beanieTrim: new THREE.MeshStandardMaterial({ color: "#eaf7ff", roughness: 0.7 }),
    goggleFrame: new THREE.MeshStandardMaterial({ color: "#0b1b33", roughness: 0.5 }),
    goggle: new THREE.MeshStandardMaterial({ color: "#ffd166", emissive: "#ffb703", emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.55 }),
  }), []);

  useFrame(() => {
    const s = stateRef.current;
    const t = Math.min(DURATION, s.t);
    const idle = smoothstep(4.1, 5.4, t);
    const crouch = 0.34 + 0.24 * s.drift + 0.16 * smoothstep(0.9, 1.8, t) - 0.14 * idle;
    const lean = -0.5 * s.drift + Math.sin(t * 6.4) * 0.024 * (1 - idle) + Math.sin(t * 2.0) * 0.028 * idle;
    const bob = Math.sin(t * 5.1) * 0.045 * (1 - idle) + Math.sin(t * 1.7) * 0.03 * idle;

    if (root.current) {
      root.current.position.set(s.x, s.y, s.z);
      root.current.rotation.y = s.heading;
    }
    if (board.current) {
      board.current.rotation.y = s.boardYaw - s.heading + s.drift * 0.98;
      board.current.rotation.z = lean * 0.32;
      board.current.rotation.x = -0.05 * s.drift;
      board.current.position.y = 0.12 + Math.sin(t * 9) * 0.012 * (1 - idle);
    }
    if (rider.current) {
      rider.current.rotation.z = lean;
      rider.current.rotation.x = crouch * 0.2;
      rider.current.position.y = 0.32 + bob - crouch * 0.16;
    }
    if (modelWrap.current) {
      modelWrap.current.rotation.y = 0.3 + s.drift * 0.85 + Math.sin(t * 1.2) * 0.05 * idle;
    }

    if (runAction) {
      runAction.setEffectiveWeight(1 - idle);
      runAction.timeScale = 0.82 + Math.min(0.55, s.speed * 0.006);
    }
    if (idleAction) idleAction.setEffectiveWeight(idle);
  });

  return (
    <group ref={root} scale={scale}>
      <group ref={board} position={[0, 0.12, 0]}>
        <mesh castShadow material={mats.board}>
          <boxGeometry args={[1.15, 0.16, 3.75]} />
        </mesh>
        <mesh castShadow position={[0, 0, 1.95]} rotation={[Math.PI / 2, 0, 0]} material={mats.board}>
          <cylinderGeometry args={[0.58, 0.58, 0.16, 20, 1, false, 0, Math.PI]} />
        </mesh>
        <mesh castShadow position={[0, 0, -1.95]} rotation={[-Math.PI / 2, 0, 0]} material={mats.board}>
          <cylinderGeometry args={[0.58, 0.58, 0.16, 20, 1, false, 0, Math.PI]} />
        </mesh>
        <mesh position={[0, -0.1, 0]} material={mats.boardGlow}>
          <boxGeometry args={[0.88, 0.04, 3.3]} />
        </mesh>
        <mesh castShadow position={[-0.36, 0.16, 0.32]} material={mats.boot}>
          <boxGeometry args={[0.36, 0.26, 0.74]} />
        </mesh>
        <mesh castShadow position={[0.36, 0.16, -0.32]} material={mats.boot}>
          <boxGeometry args={[0.36, 0.26, 0.74]} />
        </mesh>
      </group>

      <group ref={rider} position={[0, 0.32, 0]}>
        <group ref={modelWrap} scale={2.72}>
          <primitive object={scene} />
          {/* Winter beanie */}
          <mesh position={[0, 1.735, 0]} scale={[1, 0.72, 1]} castShadow material={mats.beanie}>
            <sphereGeometry args={[0.165, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          </mesh>
          <mesh position={[0, 1.675, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.beanieTrim}>
            <torusGeometry args={[0.152, 0.026, 8, 24]} />
          </mesh>
          <mesh position={[0, 1.905, 0]} material={mats.beanieTrim}>
            <sphereGeometry args={[0.048, 10, 8]} />
          </mesh>
          {/* Ski goggles */}
          <mesh position={[0, 1.625, 0.115]} material={mats.goggleFrame}>
            <boxGeometry args={[0.235, 0.075, 0.06]} />
          </mesh>
          <mesh position={[0, 1.625, 0.148]} material={mats.goggle}>
            <boxGeometry args={[0.195, 0.045, 0.025]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

useGLTF.preload(MODEL_URL);
