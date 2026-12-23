import { Canvas, useFrame } from "@react-three/fiber";
import { Float, OrbitControls, Sparkles } from "@react-three/drei";
import { Suspense, useRef } from "react";

function RiderModel({ color, character }) {
  const rider = useRef(null);
  useFrame(({ clock }) => {
    if (rider.current) rider.current.rotation.z = Math.sin(clock.elapsedTime * 0.6) * 0.035;
  });
  return (
    <group ref={rider} position={[0, 0, 0.25]}>
      <mesh position={[0, 0.77, 0]} castShadow>
        <capsuleGeometry args={[0.34, 0.62, 6, 12]} />
        <meshStandardMaterial color={character === "penguin" ? "#172e45" : color} roughness={0.52} />
      </mesh>
      <mesh position={[0, 1.38, 0.01]} castShadow>
        <sphereGeometry args={[0.31, 24, 18]} />
        <meshStandardMaterial color={character === "snowman" ? "#e8f5ff" : "#e8d2bf"} roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.57, 0.02]} castShadow>
        <sphereGeometry args={[0.29, 24, 16]} />
        <meshStandardMaterial color={color} roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.62, 0.28]}>
        <boxGeometry args={[0.42, 0.08, 0.06]} />
        <meshStandardMaterial color="#9de7ff" metalness={0.6} roughness={0.2} />
      </mesh>
    </group>
  );
}

function SledModel({ color, type }) {
  const group = useRef(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = Math.sin(clock.elapsedTime * 0.45) * 0.08;
  });
  const tube = type === "tube";
  return (
    <group ref={group} rotation={[0, -0.15, 0]}>
      {tube ? (
        <mesh position={[0, 0.27, 0]} castShadow>
          <torusGeometry args={[0.68, 0.18, 14, 40]} />
          <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} />
        </mesh>
      ) : (
        <>
          <mesh position={[0, 0.26, 0]} castShadow>
            <boxGeometry args={[1.08, 0.2, 1.85]} />
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0.43, -0.35]} castShadow>
            <boxGeometry args={[0.8, 0.08, 0.56]} />
            <meshStandardMaterial color="#d8f4ff" roughness={0.35} metalness={0.12} />
          </mesh>
          {[-0.42, 0.42].map((x) => (
            <mesh key={x} position={[x, 0.1, 0]} rotation={[0, 0, x < 0 ? 0.05 : -0.05]} castShadow>
              <boxGeometry args={[0.08, 0.12, 2.05]} />
              <meshStandardMaterial color="#b6d1e4" metalness={0.72} roughness={0.22} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}

function PreviewObject({ kind, color, character, sled }) {
  return (
    <Float speed={1.15} rotationIntensity={0.09} floatIntensity={0.18}>
      <group position={[0, -0.25, 0]}>
        <SledModel color={color} type={sled} />
        {kind === "character" && <RiderModel color={color} character={character} />}
      </group>
    </Float>
  );
}

function Stage() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.57, 0]} receiveShadow>
        <circleGeometry args={[4.5, 64]} />
        <meshStandardMaterial color="#e9f5ff" roughness={0.88} />
      </mesh>
      <mesh position={[-2.1, 1.05, -2.1]} rotation={[0, 0.22, 0]} castShadow>
        <coneGeometry args={[1.55, 2.65, 5]} />
        <meshStandardMaterial color="#5f85a5" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[-2.1, 1.55, -2.1]} rotation={[0, 0.22, 0]} castShadow>
        <coneGeometry args={[0.94, 1.65, 5]} />
        <meshStandardMaterial color="#e7f5ff" flatShading roughness={0.82} />
      </mesh>
      <mesh position={[2.1, 0.8, -2.4]} rotation={[0, -0.25, 0]} castShadow>
        <coneGeometry args={[1.2, 2.1, 5]} />
        <meshStandardMaterial color="#3c617e" flatShading roughness={0.9} />
      </mesh>
      <Sparkles count={28} scale={7} size={2} speed={0.22} color="#b9eaff" />
    </group>
  );
}

export default function PreviewScene({ kind = "sled", color = "#55c7f7", character = "explorer", sled = "racing" }) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [4.7, 3.5, 6.2], fov: 38 }}
      gl={{ antialias: true, alpha: true }}
      aria-label="Interactive 3D character and sled preview"
    >
      <color attach="background" args={["#0b1c30"]} />
      <fog attach="fog" args={["#0b1c30", 9, 19]} />
      <ambientLight intensity={1.15} />
      <directionalLight position={[4, 8, 5]} intensity={2} castShadow />
      <pointLight position={[-4, 2, -3]} intensity={1.1} color="#55c7f7" />
      <Suspense fallback={null}>
        <Stage />
        <PreviewObject kind={kind} color={color} character={character} sled={sled} />
      </Suspense>
      <OrbitControls enablePan={false} minDistance={4.5} maxDistance={9} maxPolarAngle={Math.PI / 2.1} />
    </Canvas>
  );
}
