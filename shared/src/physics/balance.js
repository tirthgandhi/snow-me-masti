// Player balance, wobble, wipeout/crash triggers, and smooth recovery system.

import { DEFAULT_PHYSICS_CONFIG } from "./config.js";
import { clamp } from "./types.js";

/**
 * Applies a discrete stability hit (from hard landings, obstacle impacts, or
 * violent racer-to-racer collisions). Returns updated balance/crash fields.
 */
export function applyBalanceImpact(state, damage, reason, options = {}) {
  const config = options.config || DEFAULT_PHYSICS_CONFIG;
  const bCfg = config.balance;
  const forceCrash = Boolean(options.forceCrash);

  if (state.recoveryMs > 0 || state.crashed) {
    return {
      balance: state.balance,
      crashed: state.crashed,
      crashMs: state.crashMs,
      crashReason: state.crashReason,
      crashCount: state.crashCount,
      wobble: state.wobble,
      justCrashed: false,
    };
  }

  const nextBalance = clamp((state.balance ?? bCfg.maxBalance) - Math.max(0, damage), 0, bCfg.maxBalance);
  const wobbleBoost = clamp(damage / 45, 0.08, 1);
  const nextWobble = clamp((state.wobble || 0) + wobbleBoost, 0, 1);

  if (forceCrash || nextBalance <= 0) {
    return {
      balance: 0,
      crashed: true,
      crashMs: bCfg.crashDurationMs,
      crashReason: reason || "impact",
      crashCount: (state.crashCount || 0) + 1,
      wobble: 1,
      justCrashed: true,
    };
  }

  return {
    balance: nextBalance,
    crashed: false,
    crashMs: 0,
    crashReason: null,
    crashCount: state.crashCount || 0,
    wobble: nextWobble,
    justCrashed: false,
  };
}

/**
 * Advances balance regeneration, minor slip/roughness drain, crash countdown,
 * wobble damping, and automatic upright recovery with brief invulnerability.
 */
export function stepBalance({
  balance = 100,
  crashed = false,
  crashMs = 0,
  recoveryMs = 0,
  crashReason = null,
  crashCount = 0,
  wobble = 0,
  slip = 0,
  surface,
  airborne = false,
  speedAbs = 0,
  equipment,
  dt,
  config = DEFAULT_PHYSICS_CONFIG,
}) {
  const bCfg = config.balance;
  let nextBalance = clamp(balance, 0, bCfg.maxBalance);
  let nextCrashed = Boolean(crashed);
  let nextCrashMs = Math.max(0, crashMs);
  let nextRecoveryMs = Math.max(0, recoveryMs - dt * 1000);
  let nextReason = crashReason;
  let nextWobble = Math.max(0, wobble * Math.exp(-bCfg.wobbleDamping * dt));
  let justRecovered = false;

  if (nextCrashed) {
    nextCrashMs = Math.max(0, nextCrashMs - dt * 1000);
    nextWobble = Math.max(nextWobble, 0.35 + 0.65 * (nextCrashMs / bCfg.crashDurationMs));
    if (nextCrashMs <= 0) {
      nextCrashed = false;
      nextRecoveryMs = bCfg.recoveryInvulnMs;
      nextBalance = bCfg.crashBalanceReset;
      nextReason = null;
      nextWobble = 0.25;
      justRecovered = true;
    }
    return {
      balance: nextBalance,
      crashed: nextCrashed,
      crashMs: nextCrashMs,
      recoveryMs: nextRecoveryMs,
      crashReason: nextReason,
      crashCount,
      wobble: nextWobble,
      justRecovered,
    };
  }

  // Minor continuous drain from extreme sideways slip or high speed over rough snow.
  const resistance = Math.max(0.75, equipment?.crashResistance ?? 1);
  let drain = 0;
  if (!airborne && Math.abs(slip) > bCfg.slipDrainThreshold && speedAbs > 140) {
    drain += (Math.abs(slip) - bCfg.slipDrainThreshold) * bCfg.slipDrainRate / resistance;
  }
  if (!airborne && (surface?.roughness ?? 0) > 0.45 && speedAbs > 180) {
    drain += (surface.roughness - 0.35) * bCfg.roughDrainRate / resistance;
  }

  if (drain > 0) {
    // Keep normal driving from randomly wiping out: clamp continuous drain floor at 15.
    nextBalance = Math.max(15, nextBalance - drain * dt);
    nextWobble = Math.max(nextWobble, Math.min(0.45, (100 - nextBalance) / 140));
  } else {
    const regen = bCfg.regenRate
      * (airborne ? bCfg.airRegenFactor : 1)
      * (equipment?.stability ?? 1);
    nextBalance = Math.min(bCfg.maxBalance, nextBalance + regen * dt);
  }

  return {
    balance: nextBalance,
    crashed: false,
    crashMs: 0,
    recoveryMs: nextRecoveryMs,
    crashReason: null,
    crashCount,
    wobble: nextWobble,
    justRecovered,
  };
}
