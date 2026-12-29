import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SHOP_ITEM_BY_ID, SKATER_BY_ID, SKATERS, SLED_BY_ID, SLEDS } from "@snow-me-masti/shared";
import { pbrMaterial } from "./materials.js";
import { getContactShadowTexture } from "./pbrTextures.js";

const SLED_SHAPES = {
  wide: { length: 50, width: 21 },
  long: { length: 63, width: 14 },
  twin: { length: 52, width: 16.5 },
  standard: { length: 54, width: 15.5 },
  pro: { length: 57, width: 15 },
};

// Rider IK proportions (in rider-local units, where +X is forward, +Y is up).
const LEG = {
  thigh: 3.1,
  shin: 3.5,
  hipX: 1.3,
  hipY: 7.0,
  hipZ: 3.4,
  footX: 2.3,
  footY: 1.9,
  footZ: 3.4,
  tuckX: 1.5,
  tuckY: 4.3,
  tuckZ: 3.6,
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

function KindFeatures({ kind, skater, mats, earRefs, shadows = false }) {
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
      // Articulated long ears: pivots at the base of the head so they can trail
      // and spring while keeping the pink outer / pale-pink inner identity.
      return (
        <>
          <group ref={earRefs?.left} position={[-1.8, 3.6, 2.4]} rotation={[0.12, 0, 0.12]}>
            <mesh position={[0.6, 5.0, 0]} castShadow={shadows} material={mats?.fur}>
              <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            </mesh>
            <mesh position={[3.4, 5.4, 0]} scale={[0.45, 0.82, 0.45]} material={mats?.accent}>
              <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            </mesh>
          </group>
          <group ref={earRefs?.right} position={[-1.8, 3.6, -2.4]} rotation={[-0.12, 0, 0.12]}>
            <mesh position={[0.6, 5.0, 0]} castShadow={shadows} material={mats?.fur}>
              <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            </mesh>
            <mesh position={[3.4, 5.4, 0]} scale={[0.45, 0.82, 0.45]} material={mats?.accent}>
              <capsuleGeometry args={[1.5, 7.4, 3, 8]} />
            </mesh>
          </group>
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

function Accessory({ accessory, looks, scarfRef, shadows = false, mats }) {
  if (!accessory) return null;
  if (accessory.kind === "scarf") {
    return (
      <group ref={scarfRef}>
        <mesh position={[-9, 16.2, 0]} rotation={[0, 0, 0.08]} castShadow={shadows} material={mats?.scarf}>
          <boxGeometry args={[20, 1.6, 3.4]} />
        </mesh>
        <mesh position={[-21, 17.6, 0]} rotation={[0, 0, -0.15]} castShadow={shadows} material={mats?.scarfTail}>
          <boxGeometry args={[12, 1.4, 2.8]} />
        </mesh>
      </group>
    );
  }
  if (accessory.kind === "pack") {
    return (
      <group position={[-5.6, 13.6, 0]}>
        <mesh material={mats?.pack}>
          <boxGeometry args={[4.6, 8.4, 6.6]} />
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

// ---------- IK scratch (module-level, reused sequentially each frame) ----------

const _ikHip = new THREE.Vector3();
const _ikFoot = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikKnee = new THREE.Vector3();
const _ikBone = new THREE.Vector3();
const _ikQuat = new THREE.Quaternion();
const _ikDown = new THREE.Vector3(0, -1, 0);

/** Analytic two-bone IK. Bones extend along local -Y from their origin. */
function solveLegIK(thigh, shin, hip, foot, pole, l1, l2) {
  if (!thigh || !shin) return;
  _ikDir.subVectors(foot, hip);
  const rawDist = _ikDir.length();
  if (rawDist > 1e-5) _ikDir.multiplyScalar(1 / rawDist);
  else _ikDir.set(0, -1, 0);
  const dist = Math.max(0.08, Math.min(l1 + l2 - 0.03, rawDist));
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _ikPole.copy(pole).addScaledVector(_ikDir, -pole.dot(_ikDir));
  if (_ikPole.lengthSq() < 1e-5) _ikPole.set(1, 0, 0).addScaledVector(_ikDir, -_ikDir.x);
  _ikPole.normalize();
  _ikKnee.copy(hip).addScaledVector(_ikDir, a).addScaledVector(_ikPole, h);

  thigh.position.copy(hip);
  _ikBone.subVectors(_ikKnee, hip).normalize();
  _ikQuat.setFromUnitVectors(_ikDown, _ikBone);
  thigh.quaternion.copy(_ikQuat);

  shin.position.copy(_ikKnee);
  _ikBone.subVectors(foot, _ikKnee).normalize();
  _ikQuat.setFromUnitVectors(_ikDown, _ikBone);
  shin.quaternion.copy(_ikQuat);
}

function dampAngle(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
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
  const hipsRef = useRef(null);
  const armLRef = useRef(null);
  const armRRef = useRef(null);
  const jetLRef = useRef(null);
  const jetRRef = useRef(null);
  const scarfRef = useRef(null);
  const ringRef = useRef(null);
  const headRef = useRef(null);
  const earLRef = useRef(null);
  const earRRef = useRef(null);
  const thighLRef = useRef(null);
  const thighRRef = useRef(null);
  const shinLRef = useRef(null);
  const shinRRef = useRef(null);
  const footLRef = useRef(null);
  const footRRef = useRef(null);
  const contactRef = useRef(null);

  // Soft grounding blob under each racer (helps low/medium presets without shadow maps).
  const contactMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    color: "#0a1628",
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }), []);
  useEffect(() => () => contactMaterial.dispose(), [contactMaterial]);

  // Smooth animation state (per racer, no React re-renders).
  const animRef = useRef({
    crouch: 0.5,
    air: 0,
    crash: 0,
    headYaw: 0,
    wasAir: false,
    landT: 0,
    armL: { x: -0.22, z: -1.18 },
    armR: { x: 0.22, z: -1.18 },
    earL: { x: 0, vx: 0, z: 0, vz: 0 },
    earR: { x: 0, vx: 0, z: 0, vz: 0 },
    footL: new THREE.Vector3(LEG.footX, LEG.footY, LEG.footZ),
    footR: new THREE.Vector3(LEG.footX, LEG.footY, -LEG.footZ),
  });

  // PBR character materials (cached per colour combination by materials.js).
  const mats = useMemo(() => ({
    fur: pbrMaterial("fur", {
      color: skater.color, roughness: 1, metalness: 0, repeatX: 1, repeatY: 1,
      aoMapIntensity: 0.45, normalScale: 0.5, envMapIntensity: 0.35,
    }),
    accent: pbrMaterial("fur", {
      color: skater.accent, roughness: 1, metalness: 0, repeatX: 1, repeatY: 1,
      aoMapIntensity: 0.42, normalScale: 0.5, envMapIntensity: 0.35,
    }),
    jacket: pbrMaterial("fabric", {
      color: outfit.primary, roughness: 1, metalness: 0, repeatX: 2, repeatY: 2,
      aoMapIntensity: 0.5, normalScale: 0.5, envMapIntensity: 0.4,
    }),
    trim: pbrMaterial("fabric", {
      color: outfit.secondary, roughness: 1, metalness: 0, repeatX: 2, repeatY: 2,
      aoMapIntensity: 0.5, normalScale: 0.4, envMapIntensity: 0.5,
    }),
    dark: pbrMaterial("fabric", {
      color: "#0f172a", roughness: 1, metalness: 0, repeatX: 2, repeatY: 2,
      aoMapIntensity: 0.5, normalScale: 0.3, envMapIntensity: 0.25,
    }),
    helmet: pbrMaterial("ice", {
      color: helmet.primary, roughness: 1, metalness: 1, repeatX: 1, repeatY: 1,
      aoMapIntensity: 0.5, normalScale: 0.4, envMapIntensity: 1.1,
    }),
    deck: pbrMaterial("deck", {
      color: deck.primary, roughness: 1, metalness: 1, physical: true,
      clearcoat: 1, clearcoatRoughness: 0.16, repeatX: 2, repeatY: 1,
      aoMapIntensity: 0.5, normalScale: 0.6, envMapIntensity: 1.15,
    }),
    deckTrim: pbrMaterial("ice", {
      color: deck.secondary, roughness: 1, metalness: 1, repeatX: 1, repeatY: 1,
      aoMapIntensity: 0.5, normalScale: 0.5, envMapIntensity: 1.0,
    }),
    scarf: pbrMaterial("fabric", {
      color: accessory?.colors?.primary || outfit.secondary, roughness: 1, metalness: 0,
      repeatX: 3, repeatY: 1, aoMapIntensity: 0.5, normalScale: 0.6, envMapIntensity: 0.4,
    }),
    scarfTail: pbrMaterial("fabric", {
      color: accessory?.colors?.secondary || outfit.glow, roughness: 1, metalness: 0,
      repeatX: 3, repeatY: 1, aoMapIntensity: 0.5, normalScale: 0.6, envMapIntensity: 0.4,
    }),
    pack: pbrMaterial("fabric", {
      color: accessory?.colors?.primary || outfit.primary, roughness: 1, metalness: 0,
      repeatX: 2, repeatY: 2, aoMapIntensity: 0.5, normalScale: 0.5, envMapIntensity: 0.4,
    }),
  }), [skater.color, skater.accent, outfit.primary, outfit.secondary, outfit.glow, helmet.primary, deck.primary, deck.secondary, accessory]);

  // Leg bone geometries: origin at the joint, extending along -Y by bone length.
  const legGeometries = useMemo(() => ({
    thigh: new THREE.CapsuleGeometry(1.55, 0, 3, 8).translate(0, -LEG.thigh / 2, 0),
    shin: new THREE.CapsuleGeometry(1.45, 0.6, 3, 8).translate(0, -(0.6 + 2 * 1.45) / 2, 0),
  }), []);
  useEffect(() => () => {
    legGeometries.thigh.dispose();
    legGeometries.shin.dispose();
  }, [legGeometries]);

  const { sprite, texture, material } = useMemo(
    () => createLabelSprite(meta.name, skater.color, isMe),
    [meta.name, skater.color, isMe],
  );
  useEffect(() => () => {
    texture.dispose();
    material.dispose();
  }, [texture, material]);

  const baseRiderY = topY + 0.8;

  useFrame((state, delta) => {
    const body = bodyRef.current;
    if (!body) return;
    const rider = riderRef.current;
    const time = state.clock.elapsedTime;
    const dt = Math.min(0.05, delta);
    const data = frameRef?.current?.get(meta.id) || null;
    const contact = contactRef.current;
    if (!data) {
      body.visible = false;
      sprite.visible = false;
      if (contact) contact.visible = false;
      return;
    }
    body.visible = true;
    sprite.visible = !isMe;
    sprite.position.set(data.x, data.worldY + 48, data.z);

    body.position.set(data.x, data.worldY + 1.6, data.z);

    if (contact) {
      const trackY = Number.isFinite(data.trackY) ? data.trackY : data.worldY - 1.6;
      const airHeight = Math.max(0, (Number(data.worldY) || trackY) - trackY);
      contact.visible = true;
      contact.position.set(data.x, trackY + 0.6, data.z);
      contact.rotation.set(-Math.PI / 2, 0, -(Number(data.heading) || 0));
      contact.scale.set(length * 1.15, width * 2.35, 1);
      contact.material.opacity = 0.5 * Math.max(0.1, 1 - airHeight / 95);
    }
    const speedRatio = Math.max(0, Math.min(1.25, Math.abs(data.speed) / 380));
    const boosting = Boolean(data.boosting);
    const finished = Boolean(data.finished);
    const drifting = Boolean(data.drifting);
    const crashed = Boolean(data.crashed);
    const recovering = (Number(data.recoveryMs) || 0) > 0;
    const compression = Math.max(0, Math.min(1, Number(data.compression) || 0));
    const slip = Number(data.slip) || 0;
    const lean = Number(data.lean) || 0;
    const animation = animRef.current;

    // Smooth state transitions.
    const airTarget = data.airborne ? 1 : 0;
    const crashTarget = crashed ? 1 : 0;
    animation.air += (airTarget - animation.air) * (1 - Math.exp(-10 * dt));
    animation.crash += (crashTarget - animation.crash) * (1 - Math.exp(-8 * dt));
    if (animation.wasAir && !data.airborne) {
      animation.landT = 0.26;
      animation.earL.vz += 2.6;
      animation.earR.vz += 2.6;
      animation.earL.vx += -1.1;
      animation.earR.vx += 1.1;
    }
    animation.wasAir = Boolean(data.airborne);
    animation.landT = Math.max(0, animation.landT - dt);
    const landPulse = animation.landT > 0 ? animation.landT / 0.26 : 0;

    const crouchTarget = Math.max(
      0,
      Math.min(
        2.8,
        0.55
          + (drifting ? 0.6 : 0)
          + (boosting ? 0.65 : 0)
          + Math.min(1, speedRatio) * 0.25
          + compression * 1.5
          + landPulse * 0.85
          - animation.air * 1.15
          + Math.sin(time * 2.1 + meta.seatNumber) * 0.05,
      ),
    );
    animation.crouch += (crouchTarget - animation.crouch) * (1 - Math.exp(-9 * dt));
    const drop = animation.crouch;

    let yaw = -data.heading - slip * 0.82;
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
    const airPitch = data.airborne
      ? Math.max(-0.34, Math.min(0.34, (Number(data.vy) || 0) * 0.00085))
      : Math.max(-0.22, Math.min(0.22, (Number(data.slopeAngle) || 0) * 0.45));
    body.rotation.set(0, yaw, airPitch);
    // Subtle recovery blink cue during brief post-crash invulnerability.
    if (recovering && !crashed) {
      body.visible = Math.floor(time * 14) % 2 === 0;
    }

    const roll = -slip * 0.65 - lean * 0.65;
    const wobble = (Number(data.wobble) || 0) * Math.sin(time * 22 + meta.seatNumber) * 0.28;
    // Root group has no X rotation; roll is applied to the inner `rider` group
    // which contains both the deck and the rider.
    if (rider) {
      rider.rotation.x = roll + wobble + crashRoll;
      const victoryScale = finished ? 1 + Math.sin(time * 6) * 0.03 : 1;
      rider.scale.set(1, (1 - Math.min(0.07, drop * 0.022)) * victoryScale, 1);
      rider.rotation.z = crashed ? crashRoll * 0.45 : boosting ? -0.09 : drifting ? -0.04 : 0;
      rider.position.y = bounce - compression * 0.7;
    }

    // ---------- upper-body crouch blend (hips group carries torso/arms/head) ----------
    const hips = hipsRef.current;
    if (hips) {
      hips.position.set(-4.6, baseRiderY - drop, 0);
      const leanInto = drop * 0.072 + (boosting ? 0.1 : 0) + (drifting ? 0.04 : 0);
      hips.rotation.z = -(0.02 + leanInto) * (1 - animation.crash * 0.45);
      hips.rotation.y = Math.max(-0.35, Math.min(0.35, slip * 0.55)) * (1 - animation.crash);
      hips.rotation.x = Math.max(-0.2, Math.min(0.2, -roll * 0.22));
    }

    // ---------- IK legs with feet planted on the bindings ----------
    const thighL = thighLRef.current;
    const thighR = thighRRef.current;
    const shinL = shinLRef.current;
    const shinR = shinRRef.current;
    const footL = footLRef.current;
    const footR = footRRef.current;
    if (thighL && thighR && shinL && shinR && footL && footR) {
      const sway = Math.max(-0.5, Math.min(0.5, slip * 0.8)) + Math.sin(time * 3.1 + meta.seatNumber) * 0.05 * speedRatio;
      const air = animation.air;
      const crash = animation.crash;
      const footPitch = (data.airborne ? -0.28 : 0.06) * air + Math.sin(time * 9 + meta.seatNumber) * 0.04 * speedRatio;
      for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
        const side = sideIndex === 0 ? 1 : -1;
        const target = side === 1 ? animation.footL : animation.footR;
        // Planted target; shifts weight laterally with slip.
        let tx = LEG.footX;
        let ty = LEG.footY;
        let tz = side * LEG.footZ - sway;
        // Airborne tuck toward the deck.
        const flutter = Math.sin(time * 7 + side * 1.7 + meta.seatNumber) * 0.18 * air;
        tx += (LEG.tuckX - tx) * air + flutter * 0.6;
        ty += (LEG.tuckY + Math.sin(time * 8 + side) * 0.25 - ty) * air;
        tz = tz + (side * LEG.tuckZ - tz) * air;
        // Crash flail.
        if (crash > 0.001) {
          tx += (LEG.footX + Math.sin(time * 17 + side * 2.1) * 2.0 - tx) * crash;
          ty += (3.6 + Math.sin(time * 13 + side * 1.4) * 1.9 - ty) * crash;
          tz += side * 0.45 * crash;
        }
        // Landing splay absorbs the impact for a quarter second.
        tz += side * landPulse * 0.35;
        ty -= landPulse * 0.35;
        // Smooth toward target (fast, but blocks foot popping on state changes).
        target.x += (tx - target.x) * (1 - Math.exp(-18 * dt));
        target.y += (ty - target.y) * (1 - Math.exp(-18 * dt));
        target.z += (tz - target.z) * (1 - Math.exp(-18 * dt));

        _ikHip.set(LEG.hipX, LEG.hipY - drop, side * LEG.hipZ);
        _ikPole.set(1, 0.15, side * 0.32);
        const thigh = side === 1 ? thighL : thighR;
        const shin = side === 1 ? shinL : shinR;
        solveLegIK(thigh, shin, _ikHip, target, _ikPole, LEG.thigh, LEG.shin);
        const foot = side === 1 ? footL : footR;
        foot.position.copy(target);
        foot.rotation.set(Math.sin(time * 5 + side) * 0.03 * speedRatio - footPitch, side * 0.06, -0.04 + footPitch * 0.5);
      }
    }

    // ---------- head + bunny ear spring sway ----------
    const head = headRef.current;
    if (head) {
      const yawTarget = Math.max(-0.35, Math.min(0.35, -slip * 0.7));
      animation.headYaw = dampAngle(animation.headYaw, yawTarget, 6, dt);
      head.position.set(3.4 + drop * 0.05, 22.2, 0);
      head.rotation.set(
        Math.sin(time * 1.7 + meta.seatNumber) * 0.03 + animation.air * 0.08 + landPulse * 0.1,
        animation.headYaw,
        -drop * 0.05 + Math.sin(time * 2.3 + meta.seatNumber) * 0.025,
      );
    }
    for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
      const side = sideIndex === 0 ? 1 : -1;
      const ear = side === 1 ? earLRef.current : earRRef.current;
      const spring = side === 1 ? animation.earL : animation.earR;
      const targetX =
        Math.sin(time * 2.4 + side * 0.8) * 0.035
        + slip * 0.4
        + (drifting ? 0.08 : 0)
        + (crashed ? Math.sin(time * 15 + side) * 0.22 : 0);
      const targetZ =
        0.04
        + speedRatio * 0.3
        + animation.air * 0.22
        + drop * 0.035
        + landPulse * 0.12;
      // Damped spring (stiffness 115, damping 12) for lag + overshoot.
      spring.vx += ((targetX - spring.x) * 115 - spring.vx * 12) * dt;
      spring.x = Math.max(-0.6, Math.min(0.6, spring.x + spring.vx * dt));
      spring.vz += ((targetZ - spring.z) * 115 - spring.vz * 12) * dt;
      spring.z = Math.max(-0.65, Math.min(0.65, spring.z + spring.vz * dt));
      if (ear) {
        ear.rotation.x = side * 0.12 + spring.x;
        ear.rotation.z = 0.12 + spring.z;
      }
    }

    // ---------- arms: smoothed pose blending (ride / drift / boost / victory / crash) ----------
    const armL = armLRef.current;
    const armR = armRRef.current;
    if (armL && armR) {
      let lx = -0.22;
      let lz = -1.18;
      let rx = 0.22;
      let rz = -1.18;
      if (crashed) {
        lz = -2.1 + Math.sin(time * 13) * 0.45;
        rz = -2.1 - Math.sin(time * 13) * 0.45;
        lx = -0.5;
        rx = 0.5;
      } else if (finished) {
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
      } else {
        const pump = Math.sin(time * 3.4 + meta.seatNumber) * 0.04;
        if (drifting) {
          lz = -1.0 + pump;
          rz = -1.42 - pump;
        }
        if (boosting) {
          lz = -0.92 + Math.sin(time * 21) * 0.03;
          rz = -0.92 - Math.sin(time * 21) * 0.03;
          lx = -0.36;
          rx = 0.36;
        } else if (animation.air > 0.4) {
          lz = -1.55;
          rz = -1.55;
          lx = -0.05;
          rx = 0.05;
        }
        lz += drop * 0.03;
        rz -= drop * 0.03;
      }
      const armDamp = 1 - Math.exp(-(finished || crashed ? 7 : 11) * dt);
      animation.armL.x += (lx - animation.armL.x) * armDamp;
      animation.armL.z += (lz - animation.armL.z) * armDamp;
      animation.armR.x += (rx - animation.armR.x) * armDamp;
      animation.armR.z += (rz - animation.armR.z) * armDamp;
      armL.rotation.set(animation.armL.x, 0, animation.armL.z);
      armR.rotation.set(animation.armR.x, 0, animation.armR.z);
    }

    // ---------- boost jets, scarf and victory ring ----------
    const jetScale = boosting ? 1.15 + Math.sin(time * 34) * 0.22 : 0.001;
    if (jetLRef.current) jetLRef.current.scale.set(1, jetScale, 1);
    if (jetRRef.current) jetRRef.current.scale.set(1, jetScale, 1);
    if (scarfRef.current) {
      scarfRef.current.rotation.y = Math.sin(time * (4 + speedRatio * 9)) * (0.12 + speedRatio * 0.25);
      scarfRef.current.rotation.z = Math.sin(time * (3 + speedRatio * 6)) * 0.08 - speedRatio * 0.12 - animation.air * 0.1;
    }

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
          <mesh rotation={[0, 0, Math.PI / 2]} scale={[0.26, 1, 1]} castShadow={shadows} receiveShadow={shadows} material={mats.deck}>
            <capsuleGeometry args={[width / 2, Math.max(4, length - width), 5, 14]} />
          </mesh>
          {/* Team stripe on top */}
          <mesh position={[0, topY + 0.28, 0]} castShadow={shadows} material={mats.deckTrim}>
            <boxGeometry args={[length * 0.68, 0.6, width * 0.24]} />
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
            <mesh key={x} position={[x, topY + 0.8, 0]} castShadow={shadows} material={mats.dark}>
              <boxGeometry args={[3.8, 1.5, width * 0.7]} />
            </mesh>
          ))}
          {/* Rear fin */}
          <mesh position={[-length * 0.42, 0, 0]} rotation={[0, 0, -0.25]} material={mats.deckTrim}>
            <boxGeometry args={[6, 2.6, 1.1]} />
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

          {/* IK legs (bones extend from each joint toward the next) */}
          <group position={[-4.6, baseRiderY, 0]}>
            <mesh ref={thighLRef} geometry={legGeometries.thigh} castShadow={shadows} material={mats.dark} />
            <mesh ref={thighRRef} geometry={legGeometries.thigh} castShadow={shadows} material={mats.dark} />
            <mesh ref={shinLRef} geometry={legGeometries.shin} castShadow={shadows} material={mats.dark} />
            <mesh ref={shinRRef} geometry={legGeometries.shin} castShadow={shadows} material={mats.dark} />
            {/* Boots stay planted on the deck bindings */}
            <group ref={footLRef} position={[LEG.footX, LEG.footY, LEG.footZ]}>
              <mesh position={[0.45, -0.35, 0]} rotation={[0, 0, Math.PI / 2]} castShadow={shadows} material={mats.dark}>
                <capsuleGeometry args={[1.5, 1.7, 3, 10]} />
              </mesh>
              <mesh position={[0, 0.45, 0]} material={mats.trim}>
                <boxGeometry args={[2.6, 0.9, 3.3]} />
              </mesh>
            </group>
            <group ref={footRRef} position={[LEG.footX, LEG.footY, -LEG.footZ]}>
              <mesh position={[0.45, -0.35, 0]} rotation={[0, 0, Math.PI / 2]} castShadow={shadows} material={mats.dark}>
                <capsuleGeometry args={[1.5, 1.7, 3, 10]} />
              </mesh>
              <mesh position={[0, 0.45, 0]} material={mats.trim}>
                <boxGeometry args={[2.6, 0.9, 3.3]} />
              </mesh>
            </group>
          </group>

          {/* Rider upper body: torso, arms, head. Lowers and leans as one unit. */}
          <group ref={hipsRef} position={[-4.6, baseRiderY, 0]}>
            {/* Torso */}
            <mesh position={[1.4, 11.2, 0]} rotation={[0, 0, -0.34]} castShadow={shadows} material={mats.jacket}>
              <capsuleGeometry args={[4.5, 7.4, 4, 10]} />
            </mesh>
            {/* Chest bib in secondary team colour */}
            <mesh position={[4.3, 11.5, 0]} rotation={[0, 0, -0.34]} material={mats.trim}>
              <boxGeometry args={[1.1, 7, 4.8]} />
            </mesh>
            {/* Collar */}
            <mesh position={[2.3, 17.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.trim}>
              <torusGeometry args={[3.9, 1.25, 8, 14]} />
            </mesh>

            {/* Arms (pivot at shoulders, capsule hangs along -Y) */}
            <group ref={armLRef} position={[2.4, 16.6, 5.6]} rotation={[-0.22, 0, -1.18]}>
              <mesh position={[0, -5.4, 0]} castShadow={shadows} material={mats.jacket}>
                <capsuleGeometry args={[1.6, 7.2, 3, 8]} />
              </mesh>
              <mesh position={[0, -10.4, 0]} material={mats.dark}>
                <sphereGeometry args={[2.1, 10, 8]} />
              </mesh>
            </group>
            <group ref={armRRef} position={[2.4, 16.6, -5.6]} rotation={[0.22, 0, -1.18]}>
              <mesh position={[0, -5.4, 0]} castShadow={shadows} material={mats.jacket}>
                <capsuleGeometry args={[1.6, 7.2, 3, 8]} />
              </mesh>
              <mesh position={[0, -10.4, 0]} material={mats.dark}>
                <sphereGeometry args={[2.1, 10, 8]} />
              </mesh>
            </group>

            {/* Head + hood + helmet + skater-specific features */}
            <group ref={headRef} position={[3.4, 22.2, 0]}>
              <mesh castShadow={shadows} material={mats.fur}>
                <sphereGeometry args={[5.3, 16, 12]} />
              </mesh>
              {/* Helmet shell (upper hemisphere) */}
              <mesh position={[-0.4, 0.5, 0]} scale={[1, 0.86, 1]} castShadow={shadows} material={mats.helmet}>
                <sphereGeometry args={[5.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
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
              <KindFeatures
                kind={skater.kind}
                skater={skater}
                mats={mats}
                earRefs={{ left: earLRef, right: earRRef }}
                shadows={shadows}
              />
            </group>

            <Accessory accessory={accessory} looks={looks} scarfRef={scarfRef} shadows={shadows} mats={mats} />
          </group>

          {/* Snow burst ring (victory) */}
          <mesh ref={ringRef} position={[0, 1.4, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
            <ringGeometry args={[3.6, 4.7, 40]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      </group>

      {/* Soft contact shadow blob (world-space, stays flat on the track). */}
      <mesh ref={contactRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1} material={contactMaterial}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      {/* Nameplate sprite lives in world space and is updated in useFrame. */}
      <primitive object={sprite} />
    </>
  );
}

/** One racer model: reads the sampled frame written by the parent sampler. */
export function RacerNode({ meta, quality, frameRef }) {
  return <RacerModel meta={meta} quality={quality} frameRef={frameRef} />;
}
