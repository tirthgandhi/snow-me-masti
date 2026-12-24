import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Cloud, Sparkles } from "@react-three/drei";

function Track() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow>
        <planeGeometry args={[150, 260]} />
        <meshStandardMaterial color="#d9eaf5" roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -3]} receiveShadow>
        <planeGeometry args={[16, 240]} />
        <meshStandardMaterial color="#a7c8db" roughness={0.62} />
      </mesh>
      {[-11, 11].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.03, -3]}>
          <planeGeometry args={[3, 240]} />
          <meshStandardMaterial color="#f3f9ff" roughness={0.72} />
        </mesh>
      ))}
      {[-10, -7.5, 7.5, 10].map((x, index) => (
        <group key={x} position={[x, 0, -14 - (index % 2) * 10]}>
          {[0, 1, 2].map((row) => (
            <mesh key={row} position={[(row % 2) * 2, 2.2 + row * 0.15, -row * 12]} castShadow>
              <coneGeometry args={[2.5, 6 + row, 7]} />
              <meshStandardMaterial color={row === 0 ? "#31526b" : "#416782"} flatShading roughness={0.92} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Rider({ steer }) {
  const sled = useRef(null);
  useFrame(({ clock }) => {
    if (sled.current) {
      sled.current.position.x += (steer * 1.8 - sled.current.position.x) * 0.035;
      sled.current.rotation.z = Math.sin(clock.elapsedTime * 0.45) * 0.035;
    }
  });
  return (
    <group ref={sled} position={[0, 0.3, 4]} rotation={[-0.15, 0, 0]}>
      <mesh castShadow>
        <boxGeometry args={[1.35, 0.28, 2.4]} />
        <meshStandardMaterial color="#fb756c" metalness={0.1} roughness={0.44} />
      </mesh>
      <mesh position={[0, 0.56, -0.2]} castShadow>
        <capsuleGeometry args={[0.4, 0.72, 5, 12]} />
        <meshStandardMaterial color="#55c7f7" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.26, -0.25]} castShadow>
        <sphereGeometry args={[0.34, 20, 18]} />
        <meshStandardMaterial color="#f1d5c4" roughness={0.62} />
      </mesh>
      <mesh position={[0, 1.45, -0.24]}>
        <sphereGeometry args={[0.35, 20, 18]} />
        <meshStandardMaterial color="#55c7f7" roughness={0.4} />
      </mesh>
    </group>
  );
}

export default function RaceScene({ steer = 0 }) {
  return (
    <Canvas camera={{ position: [0, 5.8, 13], fov: 58 }} dpr={[1, 1.5]} shadows>
      <color attach="background" args={["#a4c8e0"]} />
      <fog attach="fog" args={["#bdd4e5", 24, 100]} />
      <ambientLight intensity={1.3} />
      <directionalLight position={[3, 12, 4]} intensity={2.4} castShadow />
      <Track />
      <Cloud position={[-12, 10, -24]} speed={0.08} opacity={0.5} />
      <Cloud position={[14, 12, -36]} speed={0.1} opacity={0.4} />
      <Rider steer={steer} />
      <Sparkles count={70} scale={[28, 14, 80]} size={1.2} speed={0.18} color="#ffffff" />
    </Canvas>
  );
}
