// Dynamic wind resistance, aerodynamic drag, and slipstream (drafting) system.
// Uses deterministic harmonic gusts keyed on `simTime` so client and server match.

import { RACE_CONFIG } from "../constants/index.js";
import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp } from "./types.js";

/** Evaluates the instantaneous wind vector at `simTime` seconds. */
export function sampleDynamicWind(geometry, simTime = 0, config = DEFAULT_PHYSICS_CONFIG) {
  const base = geometry?.wind;
  if (!base || !(base.strength > 0)) {
    return { x: 0, z: 0, strength: 0, gust: 1 };
  }
  const { gustAmplitude, gustFreqA, gustFreqB } = config.wind;
  const t = Number.isFinite(simTime) ? simTime : 0;
  const gustWave = Math.sin(t * gustFreqA) * 0.6 + Math.sin(t * gustFreqB + 1.3) * 0.4;
  const gust = clamp(1 + gustWave * gustAmplitude, 0.35, 1.65);
  return {
    x: base.x * gust,
    z: base.z * gust,
    strength: base.strength * gust,
    gust,
  };
}

/**
 * Computes aerodynamic drag + dynamic wind acceleration on planar velocity (vx, vz).
 * Uses quadratic air drag proportional to |vRel|^2 and respects drafting & sled aero.
 */
export function computeWindAndAero({
  vx,
  vz,
  heading,
  airborne = false,
  drifting = false,
  drafting = false,
  draftStrength = 0,
  equipment,
  geometry,
  simTime = 0,
  config = DEFAULT_PHYSICS_CONFIG,
}) {
  const wind = sampleDynamicWind(geometry, simTime, config);
  const wCfg = config.wind;
  const aeroScale = (equipment?.aero ?? 1)
    * wCfg.airDensityFactor
    * (airborne ? wCfg.airAeroFactor : 1)
    * (drifting ? wCfg.driftAeroFactor : 1)
    * (drafting ? 1 - (1 - config.slipstream.draftDragFactor) * Math.max(0.5, draftStrength) : 1);

  // Convert wind intensity to equivalent relative-air speed.
  const windScale = wCfg.windAccel * 4.2;
  const relVx = vx - wind.x * windScale;
  const relVz = vz - wind.z * windScale;
  const relSpeed = Math.hypot(relVx, relVz);

  // Quadratic drag force divided by mass: a = -k * |vRel| * vRel / m
  const invMass = 1 / (equipment?.mass ?? 1);
  const dragCoeff = wCfg.aeroDrag * aeroScale * invMass;
  const axDrag = -relVx * relSpeed * dragCoeff;
  const azDrag = -relVz * relSpeed * dragCoeff;

  // Direct wind push (headwind/tailwind + crosswind nudge).
  const fx = Math.cos(heading);
  const fz = Math.sin(heading);
  const rx = -fz;
  const rz = fx;
  const windAlong = wind.x * fx + wind.z * fz;
  const windCross = wind.x * rx + wind.z * rz;
  const pushAlong = windAlong * wCfg.windAccel * invMass;
  const pushCross = windCross * wCfg.windAccel * wCfg.crosswindFactor * invMass;

  return {
    ax: axDrag + fx * pushAlong + rx * pushCross,
    az: azDrag + fz * pushAlong + rz * pushCross,
    wind,
    headwind: -windAlong * wind.strength,
    crosswind: windCross * wind.strength,
  };
}

/**
 * Updates `drafting` and `draftStrength` (0..1) for every racer inside a leader's slipstream.
 * Shared between server authoritative loop and client simulation.
 */
export function applySlipstream(racers, config = DEFAULT_PHYSICS_CONFIG) {
  const sCfg = config.slipstream;
  const heightLimit = config.collision.racerHeight;
  for (const racer of racers) {
    racer.drafting = false;
    racer.draftStrength = 0;
  }

  for (const leader of racers) {
    if (leader.finished || leader.crashed) continue;
    const cos = Math.cos(leader.heading || 0);
    const sin = Math.sin(leader.heading || 0);
    for (const trailer of racers) {
      if (trailer === leader || trailer.finished || trailer.crashed) continue;
      if (Math.abs((trailer.y || 0) - (leader.y || 0)) > heightLimit) continue;
      const facingDot = cos * Math.cos(trailer.heading || 0) + sin * Math.sin(trailer.heading || 0);
      if (facingDot < sCfg.minFacingDot) continue;

      const dx = trailer.x - leader.x;
      const dz = trailer.z - leader.z;
      const behind = -(dx * cos + dz * sin);
      const lateral = Math.abs(-dx * sin + dz * cos);
      if (
        behind > sCfg.minBehind
        && behind < sCfg.maxBehind
        && lateral < sCfg.maxLateral
        && Math.abs(trailer.speed || 0) > sCfg.minSpeed
      ) {
        const distNorm = 1 - (behind - sCfg.minBehind) / Math.max(1, sCfg.maxBehind - sCfg.minBehind);
        const latNorm = 1 - lateral / sCfg.maxLateral;
        const strength = clamp(distNorm * 0.65 + latNorm * 0.35, 0.2, 1);
        if (strength > trailer.draftStrength) {
          trailer.drafting = true;
          trailer.draftStrength = strength;
        }
      }
    }
  }
}

export const SLIPSTREAM_CLEARANCE = RACE_CONFIG.PLAYER_RADIUS * 2;
