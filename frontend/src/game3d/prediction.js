// Client-side prediction, reconciliation and snapshot interpolation.
// Pure (no DOM / WebGL) so the same logic is unit tested under Node.
import {
  RACE_CONFIG,
  SKATER_BY_ID,
  SKATERS,
  SLED_BY_ID,
  SLEDS,
  normalizeInput,
  stepRacer,
  wrapAngle,
} from "@snow-me-masti/shared";

export const TICK_DT = RACE_CONFIG.TICK_DT;
const MAX_PENDING = 150;
const CORRECTION_GAIN = 11;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Shortest-arc angle interpolation (radians). */
export function lerpAngle(a, b, t) {
  return wrapAngle(a + wrapAngle(b - a) * t);
}

/** Converts an authoritative snapshot player payload into a full physics state. */
export function stateFromSnapshot(player) {
  const heading = Number(player.heading) || 0;
  const speed = Number(player.speed) || 0;
  const hasVel = Number.isFinite(Number(player.vx)) && Number.isFinite(Number(player.vz));
  return {
    x: Number(player.x) || 0,
    z: Number(player.z) || 0,
    y: Math.max(0, Number(player.y) || 0),
    vx: hasVel ? Number(player.vx) : Math.cos(heading) * speed,
    vz: hasVel ? Number(player.vz) : Math.sin(heading) * speed,
    vy: Number(player.vy) || 0,
    heading,
    yawRate: Number(player.yawRate) || 0,
    speed,
    boostMs: Math.max(0, Number(player.boostMs) || 0),
    boostCooldownMs: Math.max(0, Number(player.boostCooldownMs) || 0),
    offTrack: Boolean(player.offTrack),
    airborne: Boolean(player.airborne),
    surface: player.surface || "packed",
    stamina: Number.isFinite(Number(player.stamina)) ? Number(player.stamina) : 100,
    jumpCooldownMs: Math.max(0, Number(player.jumpCooldownMs) || 0),
    coyoteMs: player.airborne ? 0 : 120,
    jumpBufferMs: 0,
    driftMs: Math.max(0, Number(player.driftMs) || 0),
    driftChargeMs: Math.max(0, Number(player.driftChargeMs) || 0),
    jumpHeld: false,
    slip: Number(player.slip) || 0,
    slipAngle: Number(player.slipAngle) || 0,
    lean: Number(player.lean) || 0,
    compression: Math.max(0, Number(player.compression) || 0),
    wobble: Math.max(0, Number(player.wobble) || 0),
    rampCooldownMs: 0,
    knockVx: Number(player.knockVx) || 0,
    knockVz: Number(player.knockVz) || 0,
    knockMs: Math.max(0, Number(player.knockMs) || 0),
    drafting: Boolean(player.drafting),
    draftStrength: Number(player.draftStrength) || 0,
    collisions: 0,
    routeRecovered: Boolean(player.routeRecovered),
    routeRecoveryCount: Math.max(0, Math.trunc(Number(player.routeRecoveryCount) || 0)),
    balance: Number.isFinite(Number(player.balance)) ? Number(player.balance) : 100,
    crashed: Boolean(player.crashed),
    crashMs: Math.max(0, Number(player.crashMs) || 0),
    recoveryMs: Math.max(0, Number(player.recoveryMs) || 0),
    crashReason: player.crashReason || null,
    crashCount: Math.max(0, Number(player.crashCount) || 0),
    groundY: Number(player.groundY) || 0,
    groundNormalX: 0,
    groundNormalY: 1,
    groundNormalZ: 0,
    slopeAngle: Number(player.slopeAngle) || 0,
    slopeGrade: 0,
    simTime: Number(player.simTime) || 0,
    lastLandingImpact: 0,
    lastLandingQuality: null,
  };
}

export function racerEquipment(skaterId, sledId) {
  return {
    skater: SKATER_BY_ID[skaterId] || SKATERS[0],
    sled: SLED_BY_ID[sledId] || SLEDS[3],
  };
}

/**
 * Authoritative-state + client-prediction predictor for the local racer.
 *
 * - `addInput(seq, input)` steps the local copy immediately (30 Hz network tick,
 *   internally fixed-substepped at 60 Hz+ by `stepRacer`).
 * - `applyServer(player)` rewinds to the server snapshot, drops acknowledged
 *   inputs (`seq <= player.inputSeq`) and replays whatever is still in flight.
 * - A decaying visual correction hides the pop between prediction and the
 *   reconciled state.
 */
export class LocalPredictor {
  constructor({ geometry, skaterId, sledId, playerId }) {
    this.geometry = geometry;
    this.equipment = racerEquipment(skaterId, sledId);
    this.playerId = playerId;
    this.state = null;
    this.pending = [];
    this.recent = [];
    this.lastServerSeq = 0;
    this.correction = { x: 0, z: 0, y: 0 };
    this.lastReconcileDiff = 0;
    this.maxReconcileDiff = 0;
    this.reconcileCount = 0;
    this.ready = false;
  }

  reset() {
    this.state = null;
    this.pending = [];
    this.recent = [];
    this.lastServerSeq = 0;
    this.correction.x = 0;
    this.correction.z = 0;
    this.correction.y = 0;
    this.lastReconcileDiff = 0;
    this.maxReconcileDiff = 0;
    this.reconcileCount = 0;
    this.ready = false;
  }

  jumpHeldAt(seq) {
    for (let i = this.recent.length - 1; i >= 0; i -= 1) {
      if (this.recent[i].seq <= seq) return this.recent[i].jump;
    }
    return false;
  }

  /**
   * Reconciles against an authoritative snapshot of the local player.
   * Returns the number of replayed (unacknowledged) inputs.
   */
  applyServer(player) {
    if (!player || !Number.isFinite(Number(player.x)) || !Number.isFinite(Number(player.z))) {
      return 0;
    }
    const serverSeq = Math.max(0, Math.trunc(Number(player.inputSeq) || 0));
    const previous = this.state;
    this.pending = this.pending.filter((entry) => entry.seq > serverSeq);
    this.recent = this.recent.filter((entry) => entry.seq > serverSeq - 90);
    this.lastServerSeq = serverSeq;

    let next = stateFromSnapshot(player);
    const serverRecovered = Boolean(player.routeRecovered)
      || (previous && next.routeRecoveryCount > (Number(previous.routeRecoveryCount) || 0));
    next.jumpHeld = this.jumpHeldAt(serverSeq);
    for (const entry of this.pending) {
      next = stepRacer(next, entry.input, this.equipment, this.geometry, TICK_DT);
    }

    if (previous) {
      const dx = previous.x - next.x;
      const dz = previous.z - next.z;
      const dy = previous.y - next.y;
      const diff = Math.hypot(dx, dz);
      this.lastReconcileDiff = diff;
      this.maxReconcileDiff = Math.max(this.maxReconcileDiff * 0.99, diff);
      // Only visually blend small corrections; big jumps (route recovery,
      // respawn, massive knockback, snapshot loss) snap immediately.
      if (diff < 140 && !previous.finished && !serverRecovered && !next.routeRecovered) {
        this.correction.x = Math.max(-180, Math.min(180, this.correction.x + dx));
        this.correction.z = Math.max(-180, Math.min(180, this.correction.z + dz));
        this.correction.y = Math.max(-45, Math.min(45, this.correction.y + dy));
      } else {
        this.correction.x = 0;
        this.correction.z = 0;
        this.correction.y = 0;
      }
    } else {
      this.correction.x = 0;
      this.correction.z = 0;
      this.correction.y = 0;
    }

    this.state = next;
    this.ready = true;
    this.reconcileCount += 1;
    return this.pending.length;
  }

  /** Predicts one fixed tick locally and remembers the input until acknowledged. */
  addInput(seq, rawInput) {
    const input = normalizeInput(rawInput);
    const jump = Boolean(input.jump);
    this.pending.push({ seq, input });
    this.recent.push({ seq, jump });
    if (this.pending.length > MAX_PENDING) this.pending.splice(0, this.pending.length - MAX_PENDING);
    if (this.recent.length > 260) this.recent.splice(0, this.recent.length - 260);
    if (this.state) {
      this.state = stepRacer(this.state, input, this.equipment, this.geometry, TICK_DT);
      if (this.state.routeRecovered) {
        // Snap straight to the route instead of sliding the visual back across
        // the terrain from the off-route position.
        this.correction.x = 0;
        this.correction.z = 0;
        this.correction.y = 0;
      }
    }
  }

  /** Call once per rendered frame; eases out the visual reconciliation offset. */
  decayCorrection(dt) {
    const factor = Math.exp(-CORRECTION_GAIN * Math.max(0, Math.min(0.1, dt)));
    this.correction.x *= factor;
    this.correction.z *= factor;
    this.correction.y *= factor;
    if (Math.abs(this.correction.x) < 0.01) this.correction.x = 0;
    if (Math.abs(this.correction.z) < 0.01) this.correction.z = 0;
    if (Math.abs(this.correction.y) < 0.01) this.correction.y = 0;
  }

  /** Smoothed state used for rendering (prediction + reconciliation offset). */
  visual() {
    if (!this.state) return null;
    return {
      ...this.state,
      x: this.state.x + this.correction.x,
      z: this.state.z + this.correction.z,
      y: Math.max(0, this.state.y + this.correction.y),
    };
  }
}

function clonePlayer(player) {
  return { ...player };
}

function copyMap(map) {
  const out = new Map();
  for (const [id, player] of map) out.set(id, clonePlayer(player));
  return out;
}

/** Interpolates two authoritative racer snapshots smoothly (angles + velocities + posture). */
export function interpolateRacer(prev, next, t) {
  if (!prev) return next ? clonePlayer(next) : null;
  if (!next) return clonePlayer(prev);
  // A route recovery teleport must snap rather than draw the racer sliding
  // across the mountainside between snapshots.
  if ((Number(next.routeRecoveryCount) || 0) > (Number(prev.routeRecoveryCount) || 0)) {
    return clonePlayer(next);
  }
  return {
    ...next,
    x: lerp(Number(prev.x) || 0, Number(next.x) || 0, t),
    z: lerp(Number(prev.z) || 0, Number(next.z) || 0, t),
    y: lerp(Number(prev.y) || 0, Number(next.y) || 0, t),
    vx: lerp(Number(prev.vx) || 0, Number(next.vx) || 0, t),
    vz: lerp(Number(prev.vz) || 0, Number(next.vz) || 0, t),
    vy: lerp(Number(prev.vy) || 0, Number(next.vy) || 0, t),
    heading: lerpAngle(Number(prev.heading) || 0, Number(next.heading) || 0, t),
    yawRate: lerp(Number(prev.yawRate) || 0, Number(next.yawRate) || 0, t),
    speed: lerp(Number(prev.speed) || 0, Number(next.speed) || 0, t),
    slip: lerp(Number(prev.slip) || 0, Number(next.slip) || 0, t),
    slipAngle: lerp(Number(prev.slipAngle) || 0, Number(next.slipAngle) || 0, t),
    lean: lerp(Number(prev.lean) || 0, Number(next.lean) || 0, t),
    compression: lerp(Number(prev.compression) || 0, Number(next.compression) || 0, t),
    wobble: lerp(Number(prev.wobble) || 0, Number(next.wobble) || 0, t),
    balance: lerp(
      Number.isFinite(Number(prev.balance)) ? Number(prev.balance) : 100,
      Number.isFinite(Number(next.balance)) ? Number(next.balance) : 100,
      t,
    ),
    slopeAngle: lerp(Number(prev.slopeAngle) || 0, Number(next.slopeAngle) || 0, t),
    boostMs: next.boostMs,
    driftMs: next.driftMs,
    crashed: t < 0.5 ? Boolean(prev.crashed) : Boolean(next.crashed),
    crashMs: next.crashMs,
    recoveryMs: next.recoveryMs,
    airborne: t < 0.5 ? Boolean(prev.airborne) : Boolean(next.airborne),
    drifting: t < 0.5 ? Boolean(prev.drifting) : Boolean(next.drifting),
    drafting: t < 0.5 ? Boolean(prev.drafting) : Boolean(next.drafting),
    offTrack: t < 0.5 ? Boolean(prev.offTrack) : Boolean(next.offTrack),
    surface: t < 0.5 ? (prev.surface || next.surface) : next.surface,
    position: next.position,
    lap: next.lap,
    finished: next.finished,
  };
}

/**
 * Fixed-capacity snapshot buffer. `push()` records each state broadcast with
 * the local receive time; `sample()` returns everything interpolated at
 * `now - delay` so remote racers glide smoothly between 20 Hz packets.
 */
export class SnapshotBuffer {
  constructor({ delayMs = 95, maxFrames = 24 } = {}) {
    this.delayMs = delayMs;
    this.maxFrames = maxFrames;
    this.frames = [];
    this.avgIntervalMs = 50;
    this.jitterMs = 0;
  }

  clear() {
    this.frames = [];
    this.avgIntervalMs = 50;
    this.jitterMs = 0;
  }

  push(players, receivedAt = Date.now()) {
    if (!Array.isArray(players)) return;
    if (this.frames.length > 0) {
      const interval = Math.max(1, receivedAt - this.frames[this.frames.length - 1].t);
      const diff = Math.abs(interval - this.avgIntervalMs);
      this.avgIntervalMs = this.avgIntervalMs * 0.8 + interval * 0.2;
      this.jitterMs = this.jitterMs * 0.8 + diff * 0.2;
    }
    const map = new Map();
    for (const player of players) {
      if (player && player.id) map.set(player.id, clonePlayer(player));
    }
    this.frames.push({ t: receivedAt, players: map });
    if (this.frames.length > this.maxFrames) this.frames.shift();
  }

  /**
   * @param {number} renderNow local timestamp used as "now"
   * @param {number} [delayMs] override interpolation delay
   * @returns {Map<string, object>} interpolated players (empty before first push)
   */
  sample(renderNow = Date.now(), delayMs = this.delayMs) {
    const frames = this.frames;
    if (frames.length === 0) return new Map();
    const target = renderNow - delayMs;
    if (frames.length === 1 || target <= frames[0].t) return copyMap(frames[0].players);
    const last = frames[frames.length - 1];
    if (target >= last.t) {
      // No newer packet yet: ease from the previous frame to the latest over
      // the delay window instead of freezing (capped at the final state).
      const prev = frames[frames.length - 2];
      const span = Math.max(1, last.t - prev.t);
      const t = Math.min(1, (target - prev.t) / span);
      const out = new Map();
      for (const [id, next] of last.players) {
        out.set(id, interpolateRacer(prev.players.get(id), next, t));
      }
      return out;
    }
    let index = frames.length - 2;
    while (index > 0 && frames[index].t > target) index -= 1;
    const a = frames[index];
    const b = frames[index + 1];
    const t = Math.max(0, Math.min(1, (target - a.t) / Math.max(1, b.t - a.t)));
    const out = new Map();
    for (const [id, next] of b.players) {
      out.set(id, interpolateRacer(a.players.get(id), next, t));
    }
    return out;
  }

  /** Latest known snapshot for a single player id (or null). */
  latest(playerId) {
    const last = this.frames[this.frames.length - 1];
    return last?.players.get(playerId) || null;
  }
}
