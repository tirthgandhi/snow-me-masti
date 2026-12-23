import { Canvas } from "@react-three/fiber";
import { Float, Sparkles } from "@react-three/drei";

function RiderSled() {
  return (
    <Float speed={1.1} floatIntensity={0.3} rotationIntensity={0.04}>
      <group rotation={[-0.12, -0.28, -0.08]} position={[0, -0.1, 0]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[1.05, 0.2, 2]} />
          <meshStandardMaterial color="#fb756c" roughness={0.35} metalness={0.22} />
        </mesh>
        <mesh position={[0, 0.34, -0.35]} castShadow>
          <boxGeometry args={[0.8, 0.08, 0.55]} />
          <meshStandardMaterial color="#d9f3ff" roughness={0.32} metalness={0.2} />
        </mesh>
        {[-0.4, 0.4].map((x) => (
          <mesh key={x} position={[x, 0.06, 0]}>
            <boxGeometry args={[0.06, 0.08, 2.2]} />
            <meshStandardMaterial color="#c9e6f3" metalness={0.72} roughness={0.2} />
          </mesh>
        ))}
        <mesh position={[0, 0.78, -0.28]} castShadow>
          <capsuleGeometry args={[0.28, 0.54, 5, 12]} />
          <meshStandardMaterial color="#55c7f7" roughness={0.45} />
        </mesh>
        <mesh position={[0, 1.35, -0.3]} castShadow>
          <sphereGeometry args={[0.28, 20, 18]} />
          <meshStandardMaterial color="#edd2bf" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.5, -0.29]} castShadow>
          <sphereGeometry args={[0.3, 20, 18]} />
          <meshStandardMaterial color="#2382ac" roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.51, -0.04]}>
          <boxGeometry args={[0.38, 0.07, 0.06]} />
          <meshStandardMaterial color="#b5edff" metalness={0.45} roughness={0.18} />
        </mesh>
      </group>
    </Float>
  );
}

export default function HeroPreview() {
  return (
    <Canvas
      className="hero-preview-canvas"
      camera={{ position: [3.8, 2.8, 5.8], fov: 36 }}
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      aria-label="Three-dimensional preview of a rider on a snow sled"
    >
      <ambientLight intensity={1.25} />
      <directionalLight position={[4, 7, 5]} intensity={2.1} castShadow />
      <pointLight position={[-3, 2, -2]} intensity={1.3} color="#70d9ff" />
      <RiderSled />
      <Sparkles count={28} scale={5} size={2} speed={0.2} color="#e8f8ff" />
    </Canvas>
  );
}
