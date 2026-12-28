// Stable collision resolution system shared by server and browser:
// - Obstacle circle/cylinder collisions with reflection, tangential sliding,
//   optional jump-over clearance, and balance disruption.
// - Soft arena boundary banking preserving tangential glide.
// - Mass-weighted pairwise racer-to-racer impulse exchange with multi-iteration
//   depenetration for 8–10 player packs.

import { RACE_CONFIG } from "../constants/index.js";
import { wrapAngle } from "../maps/index.js";
import { applyBalanceImpact } from "./balance.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp, getPlanarVelocity, resolveEquipment } from "./types.js";

/**
 * Resolves collisions between one racer and all static track obstacles.
 * Mutates `next` in place (called inside `stepRacer` on a fresh copy).
 * Returns an array of collision event payloads (usually empty).
 */
export function resolveObstacleCollisions(next, geometry, equipment, config = DEFAULT_PHYSICS_CONFIG) {
  const cCfg = config.collision;
  const events = [];
  const obstacles = geometry?.obstacles;
  if (!obstacles || obstacles.length === 0) return events;

  const playerRadius = cCfg.playerRadius || RACE_CONFIG.PLAYER_RADIUS;

  for (let iter = 0; iter < cCfg.solverIterations; iter += 1) {
    let anyHit = false;
    for (const obstacle of obstacles) {
      const obsHeight = Number.isFinite(obstacle.height) ? obstacle.height : cCfg.defaultObstacleHeight;
      if ((next.y || 0) > obsHeight) continue;

      const dx = next.x - obstacle.x;
      const dz = next.z - obstacle.z;
      const minDistance = obstacle.radius + playerRadius;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq >= minDistance * minDistance) continue;

      anyHit = true;
      const distance = Math.sqrt(distanceSq) || 0.001;
      const nx = dx / distance;
      const nz = dz / distance;
      const tx = -nz;
      const tz = nx;

      // Depenetrate smoothly out of obstacle volume.
      next.x = obstacle.x + nx * minDistance;
      next.z = obstacle.z + nz * minDistance;

      if (iter > 0) continue;

      const { vx, vz } = getPlanarVelocity(next);
      const vn = vx * nx + vz * nz; // negative = moving into obstacle
      const vt = vx * tx + vz * tz;
      const impactSpeed = Math.max(0, -vn);

      // Reflect normal component with restitution and scrub tangent with snow/bark friction.
      const bounceVn = vn < 0
        ? -vn * cCfg.obstacleRestitution
        : Math.max(vn, 0);
      const slideVt = vt * (1 - cCfg.obstacleFriction * (0.35 + Math.min(0.65, impactSpeed / 320)));

      // Glancing hits slide smoothly; head-on hits bleed speed and kick back.
      const glanceFactor = Math.abs(vt) / Math.max(1, Math.hypot(vx, vz));
      const speedRetention = clamp(0.42 + glanceFactor * 0.44, 0.42, 0.86);
      next.vx = (nx * bounceVn + tx * slideVt) * speedRetention;
      next.vz = (nz * bounceVn + tz * slideVt) * speedRetention;
      next.speed = next.vx * Math.cos(next.heading) + next.vz * Math.sin(next.heading);
      next.slip *= 0.3;

      const knockStrength = Math.max(cCfg.knockPush * 0.55, Math.min(cCfg.knockPush * 1.4, impactSpeed * 0.8 + 80));
      next.knockVx = nx * knockStrength;
      next.knockVz = nz * knockStrength;
      next.knockMs = cCfg.knockDurationMs;
      next.collisions = (next.collisions || 0) + 1;

      const crashResistance = Math.max(0.75, equipment?.crashResistance ?? 1);
      const damage = impactSpeed > 130
        ? ((impactSpeed - 110) * cCfg.obstacleBalanceDamage) / crashResistance
        : 0;
      const forceCrash = impactSpeed > cCfg.minCrashImpactSpeed * crashResistance * 1.15;
      const bal = applyBalanceImpact(next, damage, "obstacle-impact", { config, forceCrash });
      Object.assign(next, {
        balance: bal.balance,
        crashed: bal.crashed,
        crashMs: bal.crashMs,
        crashReason: bal.crashReason,
        crashCount: bal.crashCount,
        wobble: bal.wobble,
      });

      events.push({
        type: "obstacle",
        obstacleId: obstacle.id,
        kind: obstacle.kind,
        x: obstacle.x + nx * obstacle.radius,
        y: (obstacle.y || 0) + Math.min(18, next.y || 0),
        z: obstacle.z + nz * obstacle.radius,
        nx,
        nz,
        impactSpeed,
        crashed: bal.justCrashed,
      });
    }
    if (!anyHit) break;
  }

  return events;
}

/** Keeps racers inside the drawn arena with soft snowbank reflection. */
export function resolveArenaBounds(next, geometry, config = DEFAULT_PHYSICS_CONFIG) {
  const mCfg = config.movement;
  const minX = geometry.bounds.minX - mCfg.arenaMargin;
  const maxX = geometry.bounds.maxX + mCfg.arenaMargin;
  const minZ = geometry.bounds.minZ - mCfg.arenaMargin;
  const maxZ = geometry.bounds.maxZ + mCfg.arenaMargin;
  let hit = false;

  if (next.x < minX) {
    next.x = minX;
    if (next.vx < 0) next.vx = -next.vx * mCfg.arenaRestitution;
    next.vz *= mCfg.arenaTangentialKeep;
    hit = true;
  } else if (next.x > maxX) {
    next.x = maxX;
    if (next.vx > 0) next.vx = -next.vx * mCfg.arenaRestitution;
    next.vz *= mCfg.arenaTangentialKeep;
    hit = true;
  }

  if (next.z < minZ) {
    next.z = minZ;
    if (next.vz < 0) next.vz = -next.vz * mCfg.arenaRestitution;
    next.vx *= mCfg.arenaTangentialKeep;
    hit = true;
  } else if (next.z > maxZ) {
    next.z = maxZ;
    if (next.vz > 0) next.vz = -next.vz * mCfg.arenaRestitution;
    next.vx *= mCfg.arenaTangentialKeep;
    hit = true;
  }

  if (hit) {
    next.speed = next.vx * Math.cos(next.heading) + next.vz * Math.sin(next.heading);
  }
  return hit;
}

/**
 * Multi-iteration mass-weighted impulse solver for pairwise racer-to-racer collisions.
 * Runs cleanly for 8–10 players per room. Mutates racer states and returns collision events.
 */
export function resolveRacerCollisions(racers, options = {}) {
  const config = options.config || DEFAULT_PHYSICS_CONFIG;
  const cCfg = config.collision;
  const getEquipment = options.getEquipment || ((racer) => resolveEquipment(racer.equipment || racer));
  const minDist = (cCfg.playerRadius || RACE_CONFIG.PLAYER_RADIUS) * 2;
  const minDistSq = minDist * minDist;
  const events = [];
  const collidedPairs = new Set();

  for (let iter = 0; iter < cCfg.solverIterations; iter += 1) {
    let anyHit = false;
    for (let i = 0; i < racers.length; i += 1) {
      const a = racers[i];
      if (a.finished) continue;
      for (let j = i + 1; j < racers.length; j += 1) {
        const b = racers[j];
        if (b.finished) continue;
        if (Math.abs((a.y || 0) - (b.y || 0)) > cCfg.racerHeight) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDistSq) continue;

        anyHit = true;
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.001 ? dx / dist : Math.cos((a.heading || 0) + Math.PI / 2);
        const nz = dist > 0.001 ? dz / dist : Math.sin((a.heading || 0) + Math.PI / 2);
        const tx = -nz;
        const tz = nx;

        const eqA = getEquipment(a);
        const eqB = getEquipment(b);
        const massA = eqA.mass || 1;
        const massB = eqB.mass || 1;
        const invMassA = 1 / massA;
        const invMassB = 1 / massB;
        const invMassSum = invMassA + invMassB;

        // Mass-weighted positional depenetration.
        const overlap = minDist - dist + 0.5;
        const shareA = invMassA / invMassSum;
        const shareB = invMassB / invMassSum;
        a.x -= nx * overlap * shareA;
        a.z -= nz * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.z += nz * overlap * shareB;

        const pairKey = `${a.id}:${b.id}`;
        if (collidedPairs.has(pairKey)) continue;
        collidedPairs.add(pairKey);

        const velA = getPlanarVelocity(a);
        const velB = getPlanarVelocity(b);
        const rvx = velB.vx - velA.vx;
        const rvz = velB.vz - velA.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        const impactSpeed = Math.abs(velAlongNormal);

        // Normal impulse: j = -(1 + e) * vn / (1/mA + 1/mB).
        let jNormal = 0;
        if (velAlongNormal < 0) {
          jNormal = (-(1 + cCfg.racerRestitution) * velAlongNormal) / invMassSum;
        }
        // Tangential friction impulse transfers a bit of sideways momentum.
        const velAlongTangent = rvx * tx + rvz * tz;
        const jTangent = clamp(-velAlongTangent * cCfg.racerFriction / invMassSum, -jNormal * 0.6 - 40, jNormal * 0.6 + 40);

        const ix = nx * jNormal + tx * jTangent;
        const iz = nz * jNormal + tz * jTangent;

        const nextVxA = velA.vx - ix * invMassA;
        const nextVzA = velA.vz - iz * invMassA;
        const nextVxB = velB.vx + ix * invMassB;
        const nextVzB = velB.vz + iz * invMassB;

        // Apply slight momentum damping on heavy contact.
        a.vx = nextVxA * 0.94;
        a.vz = nextVzA * 0.94;
        b.vx = nextVxB * 0.94;
        b.vz = nextVzB * 0.94;
        a.speed = a.vx * Math.cos(a.heading || 0) + a.vz * Math.sin(a.heading || 0);
        b.speed = b.vx * Math.cos(b.heading || 0) + b.vz * Math.sin(b.heading || 0);

        // Guarantee crisp knockback slide feedback even for overlapping side-by-side bumps.
        const pushBase = cCfg.knockPush * (0.58 + Math.min(1, impactSpeed / 280));
        a.knockVx = (a.knockVx || 0) - nx * pushBase * shareA * 2;
        a.knockVz = (a.knockVz || 0) - nz * pushBase * shareA * 2;
        b.knockVx = (b.knockVx || 0) + nx * pushBase * shareB * 2;
        b.knockVz = (b.knockVz || 0) + nz * pushBase * shareB * 2;
        a.knockMs = cCfg.knockDurationMs;
        b.knockMs = cCfg.knockDurationMs;

        // Subtle yaw nudge based on relative velocity.
        if (impactSpeed > 40) {
          const nudge = clamp(velAlongTangent * cCfg.yawImpulseScale, -0.2, 0.2);
          a.heading = wrapAngle((a.heading || 0) - nudge * shareA * 2);
          b.heading = wrapAngle((b.heading || 0) + nudge * shareB * 2);
        }

        // Balance impact on harder bumps.
        if (impactSpeed > 95) {
          const baseDamage = (impactSpeed - 80) * cCfg.racerBalanceDamage;
          const balA = applyBalanceImpact(a, baseDamage * shareA * 2 / (eqA.crashResistance || 1), "racer-impact", { config });
          const balB = applyBalanceImpact(b, baseDamage * shareB * 2 / (eqB.crashResistance || 1), "racer-impact", { config });
          Object.assign(a, {
            balance: balA.balance, crashed: balA.crashed, crashMs: balA.crashMs,
            crashReason: balA.crashReason, crashCount: balA.crashCount, wobble: balA.wobble,
          });
          Object.assign(b, {
            balance: balB.balance, crashed: balB.crashed, crashMs: balB.crashMs,
            crashReason: balB.crashReason, crashCount: balB.crashCount, wobble: balB.wobble,
          });
        }

        a.collisions = (a.collisions || 0) + 1;
        b.collisions = (b.collisions || 0) + 1;
        a.drafting = false;
        b.drafting = false;
        a.draftStrength = 0;
        b.draftStrength = 0;

        events.push({
          type: "racer",
          aId: a.id,
          bId: b.id,
          x: (a.x + b.x) * 0.5,
          y: Math.max(a.y || 0, b.y || 0),
          z: (a.z + b.z) * 0.5,
          nx,
          nz,
          impactSpeed,
        });
      }
    }
    if (!anyHit) break;
  }

  return events;
}
