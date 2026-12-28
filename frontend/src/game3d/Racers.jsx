import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SHOP_ITEM_BY_ID, SKATER_BY_ID, SKATERS, SLED_BY_ID, SLEDS } from "@snow-me-masti/shared";

const SLED_SHAPES = {
  wide: { length: 50, width: 21 },
  long: { length: 63, width: 14 },
  twin: { length: 52, width: 16.5 },
  standard: { length: 54, width: 15.5 },
  pro: { length: 57, width: 15 },
};

export function resolveRacerLooks(meta) {
  const skater = SKATER_BY_ID[meta?.skaterId] || SKATERS[0];
  const sled = SLED_BY_ID[meta?.sledId] || SLEDS[3];
  const loadout = meta?.loadout || {};
  const itemColors = (slot, fallback) => {
    const item = SHOP_ITEM_BY_ID[loadout[slot]];
    return item?.colors ? { ...fallback, ...item.colors } : fallback;
  };
  return {
    skater,
    sled,
    shape: SLED_SHAPES[sled.shape] || SLED_SHAPES.standard,
    outfit: itemColors("outfit", { primary: "#1d4ed8", secondary: "#55d6ff", glow: "#55d6ff" }),
    deck: itemColors("sledSkin", { primary: sled.color, secondary: "#f8fafc", glow: sled.color }),
    helmet: itemColors("helmet", { primary: "#e2e8f0", secondary: "#0ea5e9", glow: "#7dd3fc" }),
    accessory: loadout.accessory && loadout.accessory !== "none" ? SHOP_ITEM_BY_ID[loadout.accessory] || null : null,
    trail: SHOP_ITEM_BY_ID[loadout.trail] || SHOP_ITEM_BY_ID["default-trail"],
    victory: SHOP_ITEM_BY_ID[loadout.victory] || SHOP_ITEM_BY_ID["default-victory"],
  };
}

/** Canvas-texture nameplate sprite (no network fonts; works fully offline). */
export function createLabelSprite(name, color, isMe) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 80;
  const ctx = canvas.getContext("2d");
  const label = String(name || "Racer").slice(0, 18);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "700 34px 'Fredoka', 'Trebuchet MS', system-ui, sans-serif";
  const textWidth = Math.min(260, ctx.measureText(label).width);
  const boxWidth = textWidth + 62;
  const x = (canvas.width - boxWidth) / 2;
  const radius = 24;
  ctx.beginPath();
  ctx.moveTo(x + radius, 12);
  ctx.lineTo(x + boxWidth - radius, 12);
  ctx.quadraticCurveTo(x + boxWidth, 12, x + boxWidth, 12 + radius);
  ctx.lineTo(x + boxWidth, 68 - radius);
  ctx.quadraticCurveTo(x + boxWidth, 68, x + boxWidth - radius, 68);
  ctx.lineTo(x + radius, 68);
  ctx.quadraticCurveTo(x, 68, x, 68 - radius);
  ctx.lineTo(x, 12 + radius);
  ctx.quadraticCurveTo(x, 12, x + radius, 12);
  ctx.closePath();
  ctx.fillStyle = isMe ? "rgba(8, 24, 56, 0.86)" : "rgba(5, 14, 34, 0.66)";
  ctx.fill();
  ctx.lineWidth = isMe ? 4 : 2;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 26, 40, 10, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = "#f8fbff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 46, 42, 250);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(46, 11.5, 1);
  sprite.renderOrder = 12;
  return { sprite, texture, material };
}

function KindFeatures({ kind, skater }) {
  const dark = "#0b1b33";
  switch (kind) {
    case "fox":
      return (
        <>
          <mesh position={[-2.2, 4.9, 3.3]} rotation={[0.2, 0, 0.25]}>
            <coneGeometry args={[1.8, 4.6, 4]} />
            <meshStandardMaterial color={skater.color} roughness={0.65} />
          </mesh>
          <mesh position={[-2.2, 4.9, -3.3]} rotation={[-0.2, 0, 0.25]}>
            <coneGeometry args={[1.8, 4.6, 4]} />
            <meshStandardMaterial color={skater.color} roughness={0.65} />
          </mesh>
          <mesh position={[5.4, -1.2, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[1.6, 3.2, 6]} />
            <meshStandardMaterial color={skater.accent} roughness={0.5} />
          </mesh>
        </>
      );
    case "bunny":
      return (
        <>
          <mesh position={[-1.2, 8.6, 2.4]} rotation={[0.12, 0, 0.12]}>
            <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            <meshStandardMaterial color={skater.color} roughness={0.7} />
          </mesh>
          <mesh position={[-1.2, 8.6, -2.4]} rotation={[-0.12, 0, 0.12]}>
            <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            <meshStandardMaterial color={skater.color} roughness={0.7} />
          </mesh>
          <mesh position={[1.6, 9, 2.4]} scale={[0.45, 0.82, 0.45]}>
            <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            <meshStandardMaterial color={skater.accent} roughness={0.7} />
          </mesh>
          <mesh position={[1.6, 9, -2.4]} scale={[0.45, 0.82, 0.45]}>
            <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            <meshStandardMaterial color={skater.accent} roughness={0.7} />
          </mesh>
        </>
      );
    case "bear":
      return (
        <>
          <mesh position={[-1, 4.2, 4]}>
            <sphereGeometry args={[2.3, 10, 8]} />
            <meshStandardMaterial color={skater.color} roughness={0.8} />
          </mesh>
          <mesh position={[-1, 4.2, -4]}>
            <sphereGeometry args={[2.3, 10, 8]} />
            <meshStandardMaterial color={skater.color} roughness={0.8} />
          </mesh>
          <mesh position={[5.4, -0.8, 0]}>
            <sphereGeometry args={[2.1, 10, 8]} />
            <meshStandardMaterial color={skater.accent} roughness={0.8} />
          </mesh>
        </>
      );
    case "lynx":
      return (
        <>
          <mesh position={[-1.6, 4.8, 3.4]} rotation={[0.25, 0, 0.3]}>
            <coneGeometry args={[1.6, 4.4, 4]} />
            <meshStandardMaterial color={skater.color} roughness={0.7} />
          </mesh>
          <mesh position={[-1.6, 4.8, -3.4]} rotation={[-0.25, 0, 0.3]}>
            <coneGeometry args={[1.6, 4.4, 4]} />
            <meshStandardMaterial color={skater.color} roughness={0.7} />
          </mesh>
          <mesh position={[-2.6, 7.6, 3.4]}>
            <coneGeometry args={[0.65, 2.6, 4]} />
            <meshStandardMaterial color={skater.accent} roughness={0.7} />
          </mesh>
          <mesh position={[-2.6, 7.6, -3.4]}>
            <coneGeometry args={[0.65, 2.6, 4]} />
            <meshStandardMaterial color={skater.accent} roughness={0.7} />
          </mesh>
        </>
      );
    case "owl":
      return (
        <>
          <mesh position={[-1, 4.4, 3.6]} rotation={[0.2, 0, 0.4]}>
            <coneGeometry args={[1.5, 4, 4]} />
            <meshStandardMaterial color={skater.color} roughness={0.7} />
          </mesh>
          <mesh position={[-1, 4.4, -3.6]} rotation={[-0.2, 0, 0.4]}>
            <coneGeometry args={[1.5, 4, 4]} />
            <meshStandardMaterial color={skater.color} roughness={0.7} />
          </mesh>
          <mesh position={[5.1, -0.6, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[1.3, 3, 6]} />
            <meshStandardMaterial color="#fb923c" roughness={0.5} />
          </mesh>
        </>
      );
    case "blaze":
      return (
        <>
          <mesh position={[-1.4, 6.2, 0]}>
            <coneGeometry args={[2.8, 6.4, 7]} />
            <meshStandardMaterial color="#fde047" emissive="#f59e0b" emissiveIntensity={1.1} roughness={0.4} />
          </mesh>
          <mesh position={[-2.8, 6.8, 1.2]} rotation={[0, 0, 0.35]}>
            <coneGeometry args={[1.8, 4.4, 6]} />
            <meshStandardMaterial color="#fb923c" emissive="#ea580c" emissiveIntensity={1.2} roughness={0.4} />
          </mesh>
          <mesh position={[-2.8, 6.8, -1.2]} rotation={[0, 0, 0.35]}>
            <coneGeometry args={[1.5, 3.8, 6]} />
            <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={1.1} roughness={0.4} />
          </mesh>
        </>
      );
    case "robot":
      return (
        <>
          <mesh position={[-0.4, 6.4, 0]}>
            <cylinderGeometry args={[0.4, 0.5, 4, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[-0.4, 8.8, 0]}>
            <sphereGeometry args={[1.3, 10, 8]} />
            <meshStandardMaterial color={skater.accent} emissive={skater.color} emissiveIntensity={1.4} />
          </mesh>
          <mesh position={[0, 0, 5.9]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[1.6, 1.6, 1.4, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
          </mesh>
        </>
      );
    case "comet":
      return (
        <mesh position={[-1.0, 7, 0]}>
          <octahedronGeometry args={[2.9, 0]} />
          <meshStandardMaterial color="#fde047" emissive="#facc15" emissiveIntensity={1.3} roughness={0.35} />
        </mesh>
      );
    case "penguin":
      return (
        <mesh position={[5.4, -1.2, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[1.4, 3.4, 6]} />
          <meshStandardMaterial color="#fb923c" roughness={0.5} />
        </mesh>
      );
    case "ghost":
      return (
        <mesh position={[-1.6, -3.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.2, 0.9, 6, 12, Math.PI]} />
          <meshStandardMaterial color={skater.accent} emissive={skater.color} emissiveIntensity={0.6} transparent opacity={0.85} />
        </mesh>
      );
    default:
      return <mesh position={[5.2, -1, 0]}><sphereGeometry args={[1.4, 8, 6]} /><meshStandardMaterial color={dark} /></mesh>;
  }
}

function Accessory({ accessory, looks }) {
  if (!accessory) return null;
  if (accessory.kind === "scarf") {
    return (
      <group>
        <mesh position={[-9, 16.2, 0]} rotation={[0, 0, 0.08]}>
          <boxGeometry args={[20, 1.6, 3.4]} />
          <meshStandardMaterial color={accessory.colors.primary} roughness={0.8} />
        </mesh>
        <mesh position={[-21, 17.6, 0]} rotation={[0, 0, -0.15]}>
          <boxGeometry args={[12, 1.4, 2.8]} />
          <meshStandardMaterial color={accessory.colors.secondary} roughness={0.8} />
        </mesh>
      </group>
    );
  }
  if (accessory.kind === "pack") {
    return (
      <group position={[-5.6, 13.6, 0]}>
        <mesh>
          <boxGeometry args={[4.6, 8.4, 6.6]} />
          <meshStandardMaterial color={accessory.colors.primary} roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.5, 3.5]}>
          <boxGeometry args={[3, 4, 0.5]} />
          <meshStandardMaterial color={accessory.colors.secondary} emissive={accessory.colors.secondary} emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0, 0.5, -3.5]}>
          <boxGeometry args={[3, 4, 0.5]} />
          <meshStandardMaterial color={accessory.colors.secondary} emissive={accessory.colors.secondary} emissiveIntensity={1.2} />
        </mesh>
      </group>
    );
  }
  if (accessory.kind === "lantern") {
    return (
      <group>
        <mesh position={[-4.6, 21, 0]} rotation={[0, 0, -0.42]}>
          <cylinderGeometry args={[0.35, 0.35, 12, 6]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-7.4, 26.4, 0]}>
          <sphereGeometry args={[2.5, 12, 10]} />
          <meshStandardMaterial color="#fef3c7" emissive={accessory.colors.secondary} emissiveIntensity={1.8} roughness={0.3} />
        </mesh>
      </group>
    );
  }
  void looks;
  return null;
}

function RacerModel({ meta, quality, frameRef }) {
  const isMe = Boolean(meta.isMe);
  const looks = useMemo(() => resolveRacerLooks(meta), [meta]);
  const { skater, shape, outfit, deck, helmet, accessory, victory } = looks;
  const width = shape.width;
  const length = shape.length;
  const topY = width * 0.13;
  const shadows = Boolean(quality?.shadows);

  // Rider hierarchy refs animated every frame.
  const bodyRef = useRef(null);
  const riderRef = useRef(null);
  const armLRef = useRef(null);
  const armRRef = useRef(null);
  const jetLRef = useRef(null);
  const jetRRef = useRef(null);
  const packRef = useRef(null);
  const scarfRef = useRef(null);
  const ringRef = useRef(null);
  const flameRefs = useRef([]);

  const { sprite, texture, material } = useMemo(
    () => createLabelSprite(meta.name, skater.color, isMe),
    [meta.name, skater.color, isMe],
  );
  useEffect(() => () => {
    texture.dispose();
    material.dispose();
  }, [texture, material]);

  useFrame((state) => {
    const body = bodyRef.current;
    if (!body) return;
    const rider = riderRef.current;
    const time = state.clock.elapsedTime;
    const data = frameRef?.current?.get(meta.id) || null;
    if (!data) {
      body.visible = false;
      sprite.visible = false;
      return;
    }
    body.visible = true;
    sprite.visible = !isMe;
    sprite.position.set(data.x, data.worldY + 42, data.z);

    body.position.set(data.x, data.worldY + 1.6, data.z);
    const speedRatio = Math.max(0, Math.min(1.2, Math.abs(data.speed) / 380));
    const boosting = data.boosting;
    const finished = data.finished;

    const roll = -data.slip * 0.65 - (Number(data.lean) || 0) * 0.65;
    const airPitch = data.airborne
      ? Math.max(-0.34, Math.min(0.34, (Number(data.vy) || 0) * 0.00085))
      : Math.max(-0.22, Math.min(0.22, (Number(data.slopeAngle) || 0) * 0.45));
    const wobble = (Number(data.wobble) || 0) * Math.sin(time * 22 + meta.seatNumber) * 0.28;
    const crashed = Boolean(data.crashed);
    const recovering = (Number(data.recoveryMs) || 0) > 0;
    const compression = Math.max(0, Math.min(1, Number(data.compression) || 0));
    let yaw = -data.heading - data.slip * 0.82;
    let bounce = 0;
    let crashRoll = 0;
    if (crashed) {
      const crashPhase = (Number(data.crashMs) || 0) / 1250;
      yaw += (1 - crashPhase) * Math.PI * 2.5;
      crashRoll = Math.sin(time * 15 + meta.seatNumber) * 0.85 * Math.min(1, crashPhase * 1.4);
      bounce = Math.abs(Math.sin(time * 11)) * 3.8 * crashPhase;
    } else if (finished) {
      if (victory.kind === "spin") {
        yaw += time * 5.2;
        bounce = Math.abs(Math.sin(time * 5)) * 4.2;
      } else {
        bounce = Math.abs(Math.sin(time * 6)) * 2.2;
      }
    }
    body.rotation.set(0, yaw, airPitch);
    // Subtle recovery blink cue during brief post-crash invulnerability.
    if (recovering && !crashed) {
      body.visible = Math.floor(time * 14) % 2 === 0;
    }
    // Root group has no X rotation; roll is applied to the inner `rider` group
    // which contains both the deck and the rider.
    if (rider) {
      rider.rotation.x = roll + wobble + crashRoll;
      const baseCrouch = data.drifting ? 0.82 : boosting ? 0.88 : data.airborne ? 0.94 : 1;
      const crouch = baseCrouch * (1 - compression * 0.16);
      const victoryScale = finished ? 1 + Math.sin(time * 6) * 0.03 : 1;
      rider.scale.set(1, crouch * victoryScale, 1);
      rider.rotation.z = crashed ? crashRoll * 0.45 : boosting ? -0.09 : data.drifting ? -0.04 : 0;
      rider.position.y = bounce - (1 - crouch) * 2.4;
    }

    // Arms: ride pose, raise in victory animations.
    const armL = armLRef.current;
    const armR = armRRef.current;
    if (armL && armR) {
      let lz = -1.18;
      let rz = -1.18;
      let lx = -0.22;
      let rx = 0.22;
      if (finished) {
        const kind = victory.kind;
        if (kind === "salute") {
          lz = -2.72 + Math.sin(time * 5) * 0.08;
          rz = -2.72 - Math.sin(time * 5) * 0.08;
          lx = -0.75;
          rx = 0.75;
        } else if (kind === "wave") {
          rz = -2.45 + Math.sin(time * 9) * 0.55;
          lz = -1.5;
          rx = 0.5;
        } else if (kind === "spin") {
          lz = -2.3;
          rz = -2.3;
          lx = -0.9;
          rx = 0.9;
        } else {
          lz = -1.9;
          rz = -1.9;
          lx = -0.6;
          rx = 0.6;
        }
      } else if (data.drifting) {
        lz = -1.05;
        rz = -1.34;
      }
      armL.rotation.set(lx, 0, lz);
      armR.rotation.set(rx, 0, rz);
    }

    // Boost jets + pack flames.
    const jetScale = boosting ? 1.15 + Math.sin(time * 34) * 0.22 : 0.001;
    if (jetLRef.current) jetLRef.current.scale.set(1, jetScale, 1);
    if (jetRRef.current) jetRRef.current.scale.set(1, jetScale, 1);
    for (const flame of flameRefs.current) {
      if (!flame) continue;
      flame.scale.setScalar(boosting ? 1 + Math.sin(time * 28 + flame.id) * 0.25 : 0.55 + Math.sin(time * 9) * 0.08);
    }
    if (packRef.current) packRef.current.visible = Boolean(accessory);
    if (scarfRef.current) {
      scarfRef.current.rotation.y = Math.sin(time * (4 + speedRatio * 9)) * (0.12 + speedRatio * 0.25);
      scarfRef.current.rotation.z = Math.sin(time * (3 + speedRatio * 6)) * 0.08 - speedRatio * 0.12;
    }

    // Victory snow ring for `snow-burst`.
    const ring = ringRef.current;
    if (ring) {
      if (finished && victory.kind === "burst") {
        const phase = (time * 1.4) % 1;
        ring.visible = true;
        ring.scale.setScalar(4 + phase * 34);
        ring.material.opacity = (1 - phase) * 0.7;
      } else if (finished && victory.kind === "salute") {
        const phase = (time * 1.1) % 1;
        ring.visible = true;
        ring.scale.setScalar(3 + phase * 16);
        ring.material.opacity = (1 - phase) * 0.35;
      } else {
        ring.visible = false;
      }
    }

    // Idle hover wiggle so staged racers are never frozen cardboard.
    if (!data.airborne && !finished && Math.abs(data.speed) < 12) {
      body.position.y += Math.sin(time * 2.2 + meta.seatNumber) * 0.35;
    }
  });

  return (
    <>
      <group ref={bodyRef} visible={false}>
        <group ref={riderRef}>
          {/* Sled deck (capsule pill laid along +X) */}
          <mesh rotation={[0, 0, Math.PI / 2]} scale={[0.26, 1, 1]} castShadow={shadows} receiveShadow={shadows}>
            <capsuleGeometry args={[width / 2, Math.max(4, length - width), 5, 14]} />
            <meshStandardMaterial color={deck.primary} roughness={0.32} metalness={0.38} />
          </mesh>
          {/* Team stripe on top */}
          <mesh position={[0, topY + 0.28, 0]} castShadow={shadows}>
            <boxGeometry args={[length * 0.68, 0.6, width * 0.24]} />
            <meshStandardMaterial color={deck.secondary} roughness={0.4} metalness={0.2} />
          </mesh>
          {/* Glowing side rails */}
          <mesh position={[0, topY * 0.25, width * 0.44]}>
            <boxGeometry args={[length * 0.8, 0.8, 0.9]} />
            <meshStandardMaterial color={deck.glow} emissive={deck.glow} emissiveIntensity={0.9} roughness={0.3} />
          </mesh>
          <mesh position={[0, topY * 0.25, -width * 0.44]}>
            <boxGeometry args={[length * 0.8, 0.8, 0.9]} />
            <meshStandardMaterial color={deck.glow} emissive={deck.glow} emissiveIntensity={0.9} roughness={0.3} />
          </mesh>
          {/* Bindings */}
          {[-5.4, 6.4].map((x) => (
            <mesh key={x} position={[x, topY + 0.8, 0]} castShadow={shadows}>
              <boxGeometry args={[3.8, 1.5, width * 0.7]} />
              <meshStandardMaterial color="#0f172a" roughness={0.6} />
            </mesh>
          ))}
          {/* Rear fin */}
          <mesh position={[-length * 0.42, 0, 0]} rotation={[0, 0, -0.25]}>
            <boxGeometry args={[6, 2.6, 1.1]} />
            <meshStandardMaterial color={deck.secondary} roughness={0.4} metalness={0.4} />
          </mesh>

          {/* Boost jets */}
          <mesh ref={jetLRef} position={[-length / 2 - 1.5, topY + 0.4, width * 0.27]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[2.1, 14, 10]} />
            <meshBasicMaterial color={deck.glow} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh ref={jetRRef} position={[-length / 2 - 1.5, topY + 0.4, -width * 0.27]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[2.1, 14, 10]} />
            <meshBasicMaterial color={deck.glow} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>

          {/* Rider */}
          <group position={[-4.6, topY + 0.8, 0]}>
            {/* Boots + legs */}
            <mesh position={[2.2, 2.2, 3.4]} rotation={[0, 0, -0.4]} castShadow={shadows}>
              <capsuleGeometry args={[1.9, 5.6, 3, 8]} />
              <meshStandardMaterial color="#0f172a" roughness={0.75} />
            </mesh>
            <mesh position={[2.2, 2.2, -3.4]} rotation={[0, 0, -0.4]} castShadow={shadows}>
              <capsuleGeometry args={[1.9, 5.6, 3, 8]} />
              <meshStandardMaterial color="#0f172a" roughness={0.75} />
            </mesh>
            {/* Torso */}
            <mesh position={[1.4, 11.2, 0]} rotation={[0, 0, -0.34]} castShadow={shadows}>
              <capsuleGeometry args={[4.5, 7.4, 4, 10]} />
              <meshStandardMaterial color={outfit.primary} roughness={0.72} />
            </mesh>
            {/* Chest bib in secondary team colour */}
            <mesh position={[4.3, 11.5, 0]} rotation={[0, 0, -0.34]}>
              <boxGeometry args={[1.1, 7, 4.8]} />
              <meshStandardMaterial color={outfit.secondary} roughness={0.5} emissive={outfit.glow} emissiveIntensity={0.25} />
            </mesh>
            {/* Collar */}
            <mesh position={[2.3, 17.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[3.9, 1.25, 8, 14]} />
              <meshStandardMaterial color={outfit.secondary} roughness={0.6} />
            </mesh>

            {/* Arms (pivot at shoulders, capsule hangs along -Y) */}
            <group ref={armLRef} position={[2.4, 16.6, 5.6]} rotation={[-0.22, 0, -1.18]}>
              <mesh position={[0, -5.4, 0]} castShadow={shadows}>
                <capsuleGeometry args={[1.6, 7.2, 3, 8]} />
                <meshStandardMaterial color={outfit.primary} roughness={0.7} />
              </mesh>
              <mesh position={[0, -10.4, 0]}>
                <sphereGeometry args={[2.1, 10, 8]} />
                <meshStandardMaterial color="#0f172a" roughness={0.7} />
              </mesh>
            </group>
            <group ref={armRRef} position={[2.4, 16.6, -5.6]} rotation={[0.22, 0, -1.18]}>
              <mesh position={[0, -5.4, 0]} castShadow={shadows}>
                <capsuleGeometry args={[1.6, 7.2, 3, 8]} />
                <meshStandardMaterial color={outfit.primary} roughness={0.7} />
              </mesh>
              <mesh position={[0, -10.4, 0]}>
                <sphereGeometry args={[2.1, 10, 8]} />
                <meshStandardMaterial color="#0f172a" roughness={0.7} />
              </mesh>
            </group>

            {/* Head + hood + helmet + skater-specific features */}
            <group position={[3.4, 22.2, 0]}>
              <mesh castShadow={shadows}>
                <sphereGeometry args={[5.3, 16, 12]} />
                <meshStandardMaterial color={skater.color} roughness={0.62} />
              </mesh>
              {/* Helmet shell (upper hemisphere) */}
              <mesh position={[-0.4, 0.5, 0]} scale={[1, 0.86, 1]} castShadow={shadows}>
                <sphereGeometry args={[5.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                <meshStandardMaterial color={helmet.primary} roughness={0.3} metalness={0.35} side={THREE.DoubleSide} />
              </mesh>
              {/* Visor / goggles */}
              <mesh position={[4.5, 0.4, 0]}>
                <boxGeometry args={[2.2, 2.6, 8.2]} />
                <meshStandardMaterial color={helmet.secondary} emissive={helmet.glow} emissiveIntensity={1.05} roughness={0.2} metalness={0.4} />
              </mesh>
              {/* Goggle strap */}
              <mesh position={[0, 0.9, 0]} rotation={[0, 0, 0]}>
                <torusGeometry args={[5.62, 0.5, 6, 20]} />
                <meshStandardMaterial color="#0f172a" roughness={0.6} />
              </mesh>
              <KindFeatures kind={skater.kind} skater={skater} />
            </group>

            <Accessory accessory={accessory} looks={looks} />
          </group>

          {/* Snow burst ring (victory) */}
          <mesh ref={ringRef} position={[0, 1.4, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[3.6, 4.7, 40]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      </group>

      {/* Nameplate sprite lives in world space and is updated in useFrame. */}
      <primitive object={sprite} />
    </>
  );
}

/** One racer model: reads the sampled frame written by the parent sampler. */
export function RacerNode({ meta, quality, frameRef }) {
  return <RacerModel meta={meta} quality={quality} frameRef={frameRef} />;
}