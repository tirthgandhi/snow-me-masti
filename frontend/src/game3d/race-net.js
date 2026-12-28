// Glue between the authoritative Socket.IO room feed and the Three.js world:
// fixed-timestep 30 Hz input sampling + prediction (60 Hz+ internal substeps),
// reconciliation against snapshots, remote interpolation, collision event feed,
// camera free-look, debug toggle (F3), and gameplay feel events.
import {
  RACE_CONFIG,
  SURFACES,
  buildStartingGrid,
  getTrackGeometry,
  nearestTrackSample,
  sampleDynamicWind,
} from "@snow-me-masti/shared";
import { isActionDown } from "../lib/keybinds.js";
import { mouseSensitivityFactor } from "../lib/settings.js";
import { LocalPredictor, SnapshotBuffer, TICK_DT } from "./prediction.js";

const TICK_MS = 1000 / RACE_CONFIG.TICK_RATE;
const MAX_CATCHUP_TICKS = 4;

export class RaceNet {
  constructor({
    mapId,
    skaterId,
    sledId,
    playerId,
    sendInput,
    getKeybinds,
    getSettings,
    onSound,
    onPause,
    onCameraCycle,
    onDebugToggle,
  }) {
    this.geometry = getTrackGeometry(mapId);
    this.playerId = playerId;
    this.sendInput = sendInput;
    this.getKeybinds = getKeybinds || (() => ({}));
    this.getSettings = getSettings || (() => ({}));
    this.onSound = onSound || (() => {});
    this.onPause = onPause || (() => {});
    this.onCameraCycle = onCameraCycle || (() => {});
    this.onDebugToggle = onDebugToggle || (() => {});

    this.predictor = new LocalPredictor({ geometry: this.geometry, skaterId, sledId, playerId });
    this.buffer = new SnapshotBuffer({ delayMs: 95 });

    this.room = null;
    this.status = "countdown";
    this.paused = false;
    this.running = false;
    this.inputSeq = 0;
    this.lastInput = { throttle: 0, steer: 0, drift: false, jump: false };
    this.keys = new Set();
    this.jumpHeldPrev = false;
    this.look = { yaw: 0, pitch: 0, dragging: false };
    this.cameraMode = 0;
    this.debugEnabled = false;
    this.shake = 0;
    this.boostFx = 0;
    this.landFx = 0;
    this.crashFx = 0;
    this.events = { jump: 0, land: 0, boost: 0, crash: 0, recovery: 0 };
    this.seenEventIds = new Set();
    this.fxQueue = [];
    this.prevMe = null;
    this.timer = null;
    this.lastTickAt = 0;
    this.accumulator = 0;
    this.trackLength = this.geometry.length;
    this.rapierStats = { active: false, bodies: 0, colliders: 0, rayHit: false, rayDist: 0 };

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleMouseDown = this.handleMouseDown.bind(this);
    this.handleMouseUp = this.handleMouseUp.bind(this);
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
  }

  // ---------- lifecycle ----------

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    window.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("mouseup", this.handleMouseUp);
    window.addEventListener("mousemove", this.handleMouseMove);
    window.addEventListener("contextmenu", this.handleContextMenu);
    this.lastTickAt = performance.now();
    this.timer = window.setInterval(() => this.tick(), Math.round(TICK_MS / 2));
  }

  dispose() {
    this.running = false;
    if (this.timer) window.clearInterval(this.timer);
    this.timer = null;
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    window.removeEventListener("mousedown", this.handleMouseDown);
    window.removeEventListener("mouseup", this.handleMouseUp);
    window.removeEventListener("mousemove", this.handleMouseMove);
    window.removeEventListener("contextmenu", this.handleContextMenu);
    this.keys.clear();
  }

  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.keys.clear();
    this.look.dragging = false;
    if (paused && this.status === "racing") {
      // Coast on the server instead of repeating the last held input forever.
      this.inputSeq += 1;
      this.sendInput({ throttle: 0, steer: 0, drift: false, jump: false, seq: this.inputSeq });
    }
  }

  setCameraAim(yaw, pitch) {
    this.look.yaw = yaw;
    this.look.pitch = pitch;
  }

  drainFxEvents() {
    if (this.fxQueue.length === 0) return [];
    const copy = this.fxQueue.slice();
    this.fxQueue.length = 0;
    return copy;
  }

  // ---------- input ----------

  isTypingTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
  }

  handleKeyDown(event) {
    if (this.isTypingTarget(event.target)) return;
    if (event.code === "Escape") {
      if (this.running) {
        event.preventDefault();
        this.onPause();
      }
      return;
    }
    if (!event.repeat && event.code === "F3") {
      event.preventDefault();
      this.debugEnabled = !this.debugEnabled;
      this.onDebugToggle(this.debugEnabled);
      return;
    }
    if (this.paused) return;
    const keybinds = this.getKeybinds();
    const boundCodes = new Set();
    for (const pair of Object.values(keybinds)) {
      if (pair?.[0]) boundCodes.add(pair[0]);
      if (pair?.[1]) boundCodes.add(pair[1]);
    }
    if (boundCodes.has(event.code)) {
      if (!event.repeat) this.keys.add(event.code);
      event.preventDefault();
      return;
    }
    if (!event.repeat && event.code === "KeyV") {
      event.preventDefault();
      this.onCameraCycle();
    }
  }

  handleKeyUp(event) {
    this.keys.delete(event.code);
  }

  handleBlur() {
    this.keys.clear();
    this.look.dragging = false;
  }

  handleMouseDown(event) {
    if (event.button !== 2 || this.paused || this.status !== "racing") return;
    this.look.dragging = true;
  }

  handleMouseUp() {
    this.look.dragging = false;
  }

  handleMouseMove(event) {
    if (!this.look.dragging || this.paused) return;
    const sensitivity = mouseSensitivityFactor(this.getSettings());
    const dyaw = -(Number(event.movementX) || 0) * 0.0021 * sensitivity;
    const dpitch = -(Number(event.movementY) || 0) * 0.0016 * sensitivity;
    this.look.yaw = Math.max(-1.15, Math.min(1.15, this.look.yaw + dyaw));
    this.look.pitch = Math.max(-0.35, Math.min(0.8, this.look.pitch + dpitch));
  }

  handleContextMenu(event) {
    if (this.look.dragging || this.status === "racing") event.preventDefault();
  }

  readInput() {
    const keybinds = this.getKeybinds();
    const keys = this.keys;
    const forward = isActionDown(keys, keybinds, "accelerate");
    const brake = isActionDown(keys, keybinds, "brake");
    const left = isActionDown(keys, keybinds, "left");
    const right = isActionDown(keys, keybinds, "right");
    return {
      throttle: (forward ? 1 : 0) - (brake ? 1 : 0),
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift: isActionDown(keys, keybinds, "drift"),
      jump: isActionDown(keys, keybinds, "jump"),
    };
  }

  tick() {
    const now = performance.now();
    const elapsed = Math.min(250, now - this.lastTickAt);
    this.lastTickAt = now;
    if (this.status !== "racing" || this.paused) {
      this.accumulator = 0;
      return;
    }
    const me = this.room?.players?.find((player) => player.id === this.playerId);
    if (!me || me.finished) {
      this.accumulator = 0;
      return;
    }

    // Proper multi-step fixed-timestep accumulator drain.
    this.accumulator = Math.min(TICK_MS * MAX_CATCHUP_TICKS, this.accumulator + elapsed);
    let steps = 0;
    while (this.accumulator >= TICK_MS && steps < MAX_CATCHUP_TICKS) {
      this.accumulator -= TICK_MS;
      steps += 1;

      const input = this.readInput();
      this.lastInput = input;

      // Jump feedback fires on the press edge that the physics will accept.
      const state = this.predictor.state;
      const jumpAccepted = input.jump
        && !this.jumpHeldPrev
        && state
        && !state.airborne
        && !state.crashed
        && state.jumpCooldownMs <= 0
        && state.stamina >= 25;
      this.jumpHeldPrev = input.jump;
      if (jumpAccepted) {
        this.events.jump += 1;
        this.shake = Math.min(1.2, this.shake + 0.18);
        this.onSound("jump");
      }

      this.inputSeq += 1;
      this.predictor.addInput(this.inputSeq, input);
      this.sendInput({ ...input, seq: this.inputSeq });
    }
  }

  // ---------- authoritative snapshots ----------

  attach(room) {
    if (!room) return;
    this.room = room;
    this.status = room.status;
    const receivedAt = performance.now();
    const hasRacePositions = room.status === "racing" || room.status === "finished";
    if (hasRacePositions) {
      this.buffer.push(room.players, receivedAt);
    } else if (room.status === "countdown" && this.buffer.frames.length) {
      this.buffer.clear();
      this.seenEventIds.clear();
    }

    const recoveryEventsBefore = this.events.recovery;

    // Synchronize collision / landing / crash / boost events from the server.
    if (Array.isArray(room.physicsEvents) && room.physicsEvents.length > 0) {
      for (const evt of room.physicsEvents) {
        if (!evt || !evt.id || this.seenEventIds.has(evt.id)) continue;
        this.seenEventIds.add(evt.id);
        this.fxQueue.push(evt);
        if (this.fxQueue.length > 32) this.fxQueue.shift();

        if (this.seenEventIds.size > 200) {
          const oldest = this.seenEventIds.values().next().value;
          this.seenEventIds.delete(oldest);
        }

        const involvesMe = evt.playerId === this.playerId || evt.aId === this.playerId || evt.bId === this.playerId;
        if (involvesMe && room.status === "racing") {
          if (evt.type === "obstacle" || evt.type === "racer") {
            const intensity = Math.min(1, Math.max(0.25, (evt.impactSpeed || 180) / 360));
            this.shake = Math.min(1.5, this.shake + 0.35 + intensity * 0.4);
            this.events.crash += evt.crashed ? 1 : 0;
            this.onSound("collide", intensity);
          } else if (evt.type === "landing") {
            this.landFx = evt.kind === "crash" ? 1.4 : evt.kind === "rough" ? 1.15 : 0.9;
            this.shake = Math.min(1.3, this.shake + (evt.kind === "rough" || evt.kind === "crash" ? 0.5 : 0.25));
            this.events.land += 1;
            this.onSound("land");
          } else if (evt.type === "recovery") {
            this.shake = Math.min(1.2, this.shake + 0.28);
            this.events.recovery += 1;
            this.onSound("land");
          }
          if (evt.crashed) {
            this.crashFx = 1;
          }
        }
      }
    }

    const me = room.players.find((player) => player.id === this.playerId);
    if (!me) {
      this.prevMe = null;
      return;
    }

    if (room.status === "racing" && !me.finished) {
      this.predictor.applyServer(me);
    }

    const prev = this.prevMe;
    if (prev && room.status === "racing") {
      // Boost pad pickup: the server pushes boostMs up sharply.
      if (me.boostMs > 350 && prev.boostMs < 180) {
        this.boostFx = 1;
        this.shake = Math.min(1.3, this.shake + 0.35);
        this.events.boost += 1;
        this.onSound("boost");
      }
      // Fallback touchdown detection if event missed window.
      if (!me.airborne && prev.airborne && this.landFx < 0.2) {
        this.landFx = 1;
        this.shake = Math.min(1.2, this.shake + 0.32);
        this.events.land += 1;
        this.onSound("land");
      }
      // Crash state transition.
      if (me.crashed && !prev.crashed) {
        this.crashFx = 1;
        this.shake = Math.min(1.5, this.shake + 0.65);
      }
      // Racer bump / obstacle knockback fallback.
      if (me.knockMs > 0 && prev.knockMs === 0 && this.shake < 0.2) {
        this.shake = Math.min(1.4, this.shake + 0.5);
        this.events.crash += 1;
        this.onSound("collide", Math.min(1, (prev.speed || 0) / 380));
      }
      // Route recovery fallback in case the physics event was missed.
      if (
        (Number(me.routeRecoveryCount) || 0) > (Number(prev.routeRecoveryCount) || 0)
        && this.events.recovery === recoveryEventsBefore
      ) {
        this.events.recovery += 1;
        this.onSound("land");
      }
    }
    this.prevMe = {
      boostMs: me.boostMs || 0,
      airborne: Boolean(me.airborne),
      knockMs: me.knockMs || 0,
      crashed: Boolean(me.crashed),
      speed: me.speed || 0,
      routeRecoveryCount: Number(me.routeRecoveryCount) || 0,
    };
  }

  // ---------- read models for rendering / HUD ----------

  gridPosition(seatNumber) {
    const grid = buildStartingGrid(this.geometry, RACE_CONFIG.MAX_PLAYERS);
    return grid[Math.max(0, Math.min(grid.length - 1, (seatNumber || 1) - 1))];
  }

  /**
   * Racers in world space for the next frame. Local racer uses prediction;
   * everyone else is interpolated from authoritative snapshots.
   */
  getRacers(renderNow = performance.now()) {
    const players = this.room?.players || [];
    if (!players.length) return [];
    const live = this.status === "racing" || this.status === "finished";
    const sampled = live ? this.buffer.sample(renderNow, this.buffer.delayMs) : new Map();
    const local = this.predictor.visual();
    const meMeta = players.find((player) => player.id === this.playerId) || null;
    const useLocal = Boolean(local) && this.status === "racing" && meMeta && !meMeta.finished;
    const input = this.lastInput;
    const out = [];

    for (const meta of players) {
      let phys = sampled.get(meta.id) || null;
      if (meta.id === this.playerId && useLocal) {
        if (phys) {
          phys = {
            ...phys,
            x: local.x,
            z: local.z,
            y: local.y,
            vx: local.vx,
            vz: local.vz,
            vy: local.vy,
            heading: local.heading,
            yawRate: local.yawRate,
            speed: local.speed,
            slip: local.slip,
            slipAngle: local.slipAngle,
            lean: local.lean,
            compression: local.compression,
            wobble: local.wobble,
            boostMs: local.boostMs,
            airborne: local.airborne,
            offTrack: local.offTrack,
            routeRecovered: local.routeRecovered,
            routeRecoveryCount: local.routeRecoveryCount,
            surface: local.surface,
            stamina: local.stamina,
            balance: local.balance,
            crashed: local.crashed,
            crashMs: local.crashMs,
            recoveryMs: local.recoveryMs,
            crashReason: local.crashReason,
            knockVx: local.knockVx,
            knockVz: local.knockVz,
            knockMs: local.knockMs,
            slopeAngle: local.slopeAngle,
            groundNormalX: local.groundNormalX,
            groundNormalY: local.groundNormalY,
            groundNormalZ: local.groundNormalZ,
            drifting: Boolean(input.drift) && !local.airborne && !local.crashed && local.speed > 100,
            drafting: local.drafting,
            draftStrength: local.draftStrength,
            simTime: local.simTime,
          };
        }
      }
      if (!phys) {
        if (live) continue;
        // Countdown: show everyone staged on the starting grid.
        const grid = this.gridPosition(meta.seatNumber);
        phys = { x: grid.x, z: grid.z, y: 0, vx: 0, vz: 0, vy: 0, heading: grid.heading, speed: 0, slip: 0, boostMs: 0 };
      }
      const nearest = nearestTrackSample(this.geometry, phys.x, phys.z);
      out.push({
        id: meta.id,
        name: meta.name,
        skaterId: meta.skaterId,
        sledId: meta.sledId,
        loadout: meta.loadout,
        isBot: Boolean(meta.isBot),
        seatNumber: meta.seatNumber,
        isMe: meta.id === this.playerId,
        position: phys.position ?? meta.position ?? 1,
        lap: phys.lap ?? meta.lap ?? 1,
        finished: Boolean(phys.finished ?? meta.finished),
        x: phys.x,
        z: phys.z,
        trackY: nearest.y,
        worldY: nearest.y + (Number(phys.y) || 0),
        jumpY: Number(phys.y) || 0,
        vx: Number(phys.vx) || 0,
        vz: Number(phys.vz) || 0,
        vy: Number(phys.vy) || 0,
        heading: phys.heading || 0,
        yawRate: Number(phys.yawRate) || 0,
        speed: Number(phys.speed) || 0,
        slip: Number(phys.slip) || 0,
        slipAngle: Number(phys.slipAngle) || 0,
        lean: Number(phys.lean) || 0,
        compression: Number(phys.compression) || 0,
        wobble: Number(phys.wobble) || 0,
        boostMs: Number(phys.boostMs) || 0,
        boosting: (Number(phys.boostMs) || 0) > 0,
        airborne: Boolean(phys.airborne),
        drifting: Boolean(phys.drifting),
        offTrack: Boolean(phys.offTrack),
        drafting: Boolean(phys.drafting),
        draftStrength: Number(phys.draftStrength) || 0,
        surface: phys.surface || "packed",
        stamina: Number.isFinite(phys.stamina) ? phys.stamina : 100,
        balance: Number.isFinite(phys.balance) ? phys.balance : 100,
        crashed: Boolean(phys.crashed),
        crashMs: Number(phys.crashMs) || 0,
        recoveryMs: Number(phys.recoveryMs) || 0,
        routeRecoveryCount: Number(phys.routeRecoveryCount) || 0,
        crashReason: phys.crashReason || null,
        knockVx: Number(phys.knockVx) || 0,
        knockVz: Number(phys.knockVz) || 0,
        knockMs: Number(phys.knockMs) || 0,
        slopeAngle: Number(phys.slopeAngle) || 0,
        groundNormalX: Number.isFinite(phys.groundNormalX) ? phys.groundNormalX : 0,
        groundNormalY: Number.isFinite(phys.groundNormalY) ? phys.groundNormalY : 1,
        groundNormalZ: Number.isFinite(phys.groundNormalZ) ? phys.groundNormalZ : 0,
      });
    }
    return out;
  }

  /** Live values for the HUD polled a few times per second. */
  getLocalView() {
    const local = this.predictor.visual();
    const state = this.predictor.state;
    const meMeta = this.room?.players?.find((player) => player.id === this.playerId) || null;
    const input = this.lastInput;
    return {
      x: local?.x ?? meMeta?.x ?? 0,
      z: local?.z ?? meMeta?.z ?? 0,
      speed: state?.speed ?? meMeta?.speed ?? 0,
      boostMs: state?.boostMs ?? meMeta?.boostMs ?? 0,
      boostCooldownMs: state?.boostCooldownMs ?? meMeta?.boostCooldownMs ?? 0,
      stamina: state?.stamina ?? meMeta?.stamina ?? 100,
      balance: state?.balance ?? meMeta?.balance ?? 100,
      crashed: state?.crashed ?? Boolean(meMeta?.crashed),
      crashReason: state?.crashReason ?? meMeta?.crashReason ?? null,
      recoveryMs: state?.recoveryMs ?? meMeta?.recoveryMs ?? 0,
      airborne: state?.airborne ?? Boolean(meMeta?.airborne),
      offTrack: state?.offTrack ?? Boolean(meMeta?.offTrack),
      routeRecovered: Boolean(state?.routeRecovered ?? meMeta?.routeRecovered),
      routeRecoveryCount: state?.routeRecoveryCount ?? meMeta?.routeRecoveryCount ?? 0,
      surface: state?.surface ?? meMeta?.surface ?? "packed",
      drifting: Boolean(state) && Boolean(input.drift) && !state.airborne && !state.crashed && state.speed > 100,
      drafting: Boolean(state?.drafting),
      slip: state?.slip ?? 0,
      slipAngle: state?.slipAngle ?? 0,
      slopeAngle: state?.slopeAngle ?? 0,
      jumpCooldownMs: state?.jumpCooldownMs ?? 0,
      ready: this.predictor.ready,
    };
  }

  /** Compact live physics & networking diagnostics for the F3 debug panel. */
  getDiagnostics() {
    const s = this.predictor.state;
    const surfaceDef = SURFACES[s?.surface || "packed"] || SURFACES.packed;
    const wind = sampleDynamicWind(this.geometry, s?.simTime || this.room?.simTime || 0);
    return {
      speed: s?.speed ?? 0,
      vx: s?.vx ?? 0,
      vz: s?.vz ?? 0,
      vy: s?.vy ?? 0,
      y: s?.y ?? 0,
      slipDeg: ((s?.slipAngle ?? 0) * 180) / Math.PI,
      slopeDeg: ((s?.slopeAngle ?? 0) * 180) / Math.PI,
      surface: surfaceDef.id,
      muKinetic: surfaceDef.muKinetic,
      muRolling: surfaceDef.muRolling,
      balance: s?.balance ?? 100,
      crashed: Boolean(s?.crashed),
      crashReason: s?.crashReason || null,
      airborne: Boolean(s?.airborne),
      drafting: Boolean(s?.drafting),
      stamina: s?.stamina ?? 100,
      windStrength: wind.strength,
      windGust: wind.gust,
      pendingInputs: this.predictor.pending.length,
      lastServerSeq: this.predictor.lastServerSeq,
      reconcileDiff: this.predictor.lastReconcileDiff,
      maxReconcileDiff: this.predictor.maxReconcileDiff,
      snapshotIntervalMs: this.buffer.avgIntervalMs,
      jitterMs: this.buffer.jitterMs,
      rapier: this.rapierStats,
    };
  }

  /** Camera / particle feel accumulators decayed by the render loop. */
  decayFx(dt) {
    const step = Math.max(0, Math.min(0.1, dt));
    this.shake *= Math.exp(-5.2 * step);
    this.boostFx *= Math.exp(-3.5 * step);
    this.landFx *= Math.exp(-7 * step);
    this.crashFx *= Math.exp(-3.2 * step);
    if (!this.look.dragging) {
      const k = Math.exp(-2.8 * step);
      this.look.yaw *= k;
      this.look.pitch *= k;
    }
    this.predictor.decayCorrection(step);
  }
}

export { TICK_DT, TICK_MS };
