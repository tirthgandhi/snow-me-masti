import crypto from "node:crypto";
import {
  DEFAULT_LOADOUT,
  DEFAULT_MAP_ID,
  DEFAULT_SLED_ID,
  GAME_MODES,
  MAPS,
  RACE_CONFIG,
  ROOM_CODE_PREFIX,
  ROOM_CODE_REGEX,
  SHOP_SLOTS,
  SKATERS,
  SKATER_BY_ID,
  SLEDS,
  SLED_BY_ID,
  SOCKET_EVENTS,
  getMapById,
  getTrackGeometry,
} from "@snow-me-masti/shared";
import { AppError } from "../utils/app-error.js";
import { logger } from "../utils/logger.js";
import {
  advanceRaceStep,
  allConnectedRacersFinished,
  buildRaceResults,
  emptyInput,
  prunePhysicsEvents,
  rankRacePlayers,
  setupRaceGrid,
} from "../game/race-game.js";
import { validateInputPacket } from "../game/anti-cheat.js";
import { generateRoomCode } from "../game/room-code.js";

export { generateRoomCode };

export function roomChannel(code) {
  return `race-room:${code}`;
}

const CLOSED_MESSAGES = Object.freeze({
  completed: (code) => `Room ${code} finished and was completely cleared from memory.`,
  empty: (code) => `Room ${code} was closed.`,
  idle: (code) => `Room ${code} expired after being idle and was cleared from memory.`,
  shutdown: (code) => `Room ${code} closed because the server is restarting.`,
});

// Five server-simulated rivals that fill a Quick Race.
const QUICK_BOT_ROSTER = Object.freeze([
  Object.freeze({ name: "Powder Pete", skill: 0.98, line: -24 }),
  Object.freeze({ name: "Frost Byte", skill: 0.96, line: 22 }),
  Object.freeze({ name: "Mittens", skill: 0.95, line: -8 }),
  Object.freeze({ name: "Avalanche", skill: 0.94, line: 26 }),
  Object.freeze({ name: "Yeti Jr.", skill: 0.97, line: 6 }),
]);

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeCode(code) {
  const raw = String(code || "").trim().toUpperCase().replace(/\s+/g, "");
  if (ROOM_CODE_REGEX.test(raw)) return raw;
  if (!raw) return raw;
  const digits = raw.replace(/^SNOW-?/, "").replace(/[^0-9]/g, "");
  if (/^\d{4}$/.test(digits)) return `${ROOM_CODE_PREFIX}-${digits}`;
  return raw;
}

function normalizeLoadout(raw) {
  const loadout = { ...DEFAULT_LOADOUT };
  if (raw && typeof raw === "object") {
    for (const slot of SHOP_SLOTS) {
      if (typeof raw[slot] === "string" && raw[slot]) loadout[slot] = raw[slot];
    }
  }
  return loadout;
}

export class RoomManager {
  constructor(io, options = {}) {
    this.io = io;
    this.rooms = new Map();
    this.sessions = new Map();
    this.clock = options.clock || (() => Date.now());

    this.countdownMs = options.countdownMs ?? RACE_CONFIG.COUNTDOWN_MS;
    this.raceTimeLimitMs = options.raceTimeLimitMs ?? RACE_CONFIG.RACE_TIME_LIMIT_MS;
    this.finishedRoomTtlMs = options.finishedRoomTtlMs ?? RACE_CONFIG.FINISHED_ROOM_TTL_MS;
    this.disconnectGraceMs = options.disconnectGraceMs ?? RACE_CONFIG.DISCONNECT_GRACE_MS;
    this.emptyRoomTtlMs = options.emptyRoomTtlMs ?? RACE_CONFIG.EMPTY_ROOM_TTL_MS;
    this.roomIdleTtlMs = options.roomIdleTtlMs ?? RACE_CONFIG.ROOM_IDLE_TTL_MS;
    this.maxPlayers = options.maxPlayers ?? RACE_CONFIG.MAX_PLAYERS;
    this.autoTick = options.autoTick !== false;
    this.onRaceFinished = options.onRaceFinished || null;

    this.simulationInterval = null;
    if (this.autoTick) {
      this.simulationInterval = setInterval(() => this.runSimulation(), RACE_CONFIG.TICK_MS);
      this.simulationInterval.unref?.();
    }
    this.cleanupInterval = setInterval(() => this.sweepStaleRooms(), 60_000);
    this.cleanupInterval.unref?.();
  }

  dispose() {
    if (this.simulationInterval) {
      clearInterval(this.simulationInterval);
      this.simulationInterval = null;
    }
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
    }
    this.rooms.clear();
    this.sessions.clear();
  }

  clearRoomTimers(room) {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    if (room.emptyTimer) {
      clearTimeout(room.emptyTimer);
      room.emptyTimer = null;
    }
    for (const player of room.players.values()) {
      if (player.disconnectTimer) {
        clearTimeout(player.disconnectTimer);
        player.disconnectTimer = null;
      }
    }
  }

  // ---------- Broadcasting & serialization ----------

  broadcast(room) {
    if (!this.io || !this.rooms.has(room.code)) return;
    this.io.to(roomChannel(room.code)).emit(SOCKET_EVENTS.ROOM_STATE, this.serializeRoom(room));
  }

  serializeRoom(room, viewerId = null) {
    const now = this.clock();
    const map = getMapById(room.settings.mapId) || MAPS[0];
    const status = room.status;
    const mode = room.mode || "private";
    const modeDef = GAME_MODES[mode] || GAME_MODES.private;
    const ordered = [...room.players.values()].sort((a, b) => a.seatNumber - b.seatNumber);
    const hasRaceState = status === "racing" || status === "finished";
    const ranked = hasRaceState ? rankRacePlayers(room) : null;
    const positionById = new Map();
    const progressById = new Map();
    if (ranked) {
      for (const entry of ranked) {
        positionById.set(entry.player.id, entry.position);
        progressById.set(entry.player.id, entry.progress);
      }
    }

    const players = ordered.map((player, index) => {
      const inRace = Number.isFinite(player.trackS) && player.x !== null && player.x !== undefined;
      const rawLap = (player.lapsCompleted || 0) + 1;
      const lap = status === "lobby"
        ? 0
        : mode === "practice"
          ? rawLap
          : Math.min(room.settings.laps, rawLap);
      return {
        id: player.id,
        name: player.name,
        seatNumber: player.seatNumber,
        skaterId: player.skaterId,
        sledId: player.sledId || DEFAULT_SLED_ID,
        loadout: player.loadout || DEFAULT_LOADOUT,
        isBot: Boolean(player.isBot),
        ready: Boolean(player.ready),
        connected: Boolean(player.connected),
        isHost: player.id === room.hostId,
        hasAccount: Boolean(player.userId),
        x: inRace ? round(player.x, 2) : null,
        z: inRace ? round(player.z, 2) : null,
        y: inRace ? round(player.y || 0, 2) : 0,
        vx: inRace ? round(player.vx || 0, 2) : 0,
        vz: inRace ? round(player.vz || 0, 2) : 0,
        vy: inRace ? round(player.vy || 0, 2) : 0,
        heading: inRace ? round(player.heading, 4) : 0,
        yawRate: inRace ? round(player.yawRate || 0, 3) : 0,
        speed: inRace ? round(player.speed, 2) : 0,
        boostMs: inRace ? Math.round(player.boostMs || 0) : 0,
        boostCooldownMs: inRace ? Math.round(player.boostCooldownMs || 0) : 0,
        offTrack: Boolean(player.offTrack),
        airborne: Boolean(player.airborne),
        surface: player.surface || "packed",
        stamina: inRace ? round(player.stamina ?? 100, 1) : 100,
        jumpCooldownMs: inRace ? Math.round(player.jumpCooldownMs || 0) : 0,
        driftMs: inRace ? Math.round(player.driftMs || 0) : 0,
        driftChargeMs: inRace ? Math.round(player.driftChargeMs || 0) : 0,
        inputSeq: inRace ? Math.max(0, Math.trunc(player.lastInputSeq || 0)) : 0,
        drifting: Boolean(player.drifting),
        drafting: Boolean(player.drafting),
        draftStrength: inRace ? round(player.draftStrength || 0, 2) : 0,
        slip: inRace ? round(player.slip || 0, 3) : 0,
        slipAngle: inRace ? round(player.slipAngle || 0, 3) : 0,
        lean: inRace ? round(player.lean || 0, 3) : 0,
        compression: inRace ? round(player.compression || 0, 3) : 0,
        wobble: inRace ? round(player.wobble || 0, 3) : 0,
        knockVx: inRace ? round(player.knockVx || 0, 2) : 0,
        knockVz: inRace ? round(player.knockVz || 0, 2) : 0,
        knockMs: inRace ? Math.round(player.knockMs || 0) : 0,
        balance: inRace ? round(player.balance ?? 100, 1) : 100,
        crashed: Boolean(player.crashed),
        crashMs: inRace ? Math.round(player.crashMs || 0) : 0,
        recoveryMs: inRace ? Math.round(player.recoveryMs || 0) : 0,
        crashReason: player.crashReason || null,
        crashCount: inRace ? (player.crashCount || 0) : 0,
        routeRecovered: Boolean(player.routeRecovered),
        routeRecoveryCount: inRace ? Math.max(0, Math.trunc(player.routeRecoveryCount || 0)) : 0,
        slopeAngle: inRace ? round(player.slopeAngle || 0, 4) : 0,
        simTime: inRace ? round(player.simTime || 0, 3) : 0,
        trackS: inRace ? round(player.trackS, 4) : 0,
        lap,
        lapsCompleted: player.lapsCompleted || 0,
        position: positionById.get(player.id) ?? index + 1,
        progress: progressById.get(player.id) ?? 0,
        finished: Boolean(player.finished),
        finishTime: player.finishTime ?? null,
        dnf: Boolean(player.dnf),
        topSpeed: inRace ? round(player.topSpeed || 0, 2) : 0,
      };
    });

    let raceElapsedMs = 0;
    if (status === "racing" && room.raceStartedAt !== null) {
      raceElapsedMs = Math.max(0, now - room.raceStartedAt);
    } else if (status === "finished") {
      raceElapsedMs = room.finishedRaceMs ?? 0;
    }

    return {
      code: room.code,
      hostId: room.hostId,
      status,
      mode,
      modeLabel: modeDef.label,
      ranked: Boolean(modeDef.ranked),
      solo: Boolean(modeDef.solo),
      settings: { ...room.settings },
      mapId: map.id,
      mapName: map.name,
      mapDifficulty: map.difficulty,
      envType: map.envType,
      weather: map.weather,
      laps: room.settings.laps,
      countdownEndsAt: room.countdownEndsAt,
      countdownMsLeft: status === "countdown" ? Math.max(0, room.countdownEndsAt - now) : null,
      raceStartedAt: room.raceStartedAt,
      raceEndsAt: room.raceEndsAt,
      raceElapsedMs,
      simTime: round(room.simTime || 0, 3),
      raceTick: room.raceTick || 0,
      physicsEvents: hasRaceState ? prunePhysicsEvents(room, now) : [],
      serverNow: now,
      players,
      results: room.results,
      resultsClosesAt: room.resultsClosesAt,
      myPlayerId: viewerId || null,
    };
  }

  stateFor(room, playerId) {
    return this.serializeRoom(room, playerId);
  }

  getStats() {
    let playerCount = 0;
    let racingRooms = 0;
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (!player.isBot) playerCount += 1;
      }
      if (room.status === "racing" || room.status === "countdown") racingRooms += 1;
    }
    return { activeRooms: this.rooms.size, players: playerCount, racingRooms };
  }

  getRoomSummary(rawCode) {
    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return null;
    const map = getMapById(room.settings.mapId) || MAPS[0];
    const modeDef = GAME_MODES[room.mode || "private"] || GAME_MODES.private;
    const players = [...room.players.values()]
      .sort((a, b) => a.seatNumber - b.seatNumber)
      .map((player) => ({
        id: player.id,
        name: player.name,
        seatNumber: player.seatNumber,
        skaterId: player.skaterId,
        ready: Boolean(player.ready),
        connected: Boolean(player.connected),
        isHost: player.id === room.hostId,
      }));
    const humans = players.length;
    return {
      code: room.code,
      status: room.status,
      mode: room.mode || "private",
      modeLabel: modeDef.label,
      ranked: Boolean(modeDef.ranked),
      solo: Boolean(modeDef.solo),
      hostName: room.players.get(room.hostId)?.name || "Host",
      hostId: room.hostId,
      mapId: map.id,
      mapName: map.name,
      difficulty: map.difficulty,
      envType: map.envType,
      laps: room.settings.laps,
      playerCount: humans,
      maxPlayers: this.maxPlayers,
      full: humans >= this.maxPlayers,
      joinable: room.status === "lobby" && !modeDef.solo && humans < this.maxPlayers,
      players,
    };
  }

  // ---------- Players, sessions & room membership ----------

  createPlayer(rawName, room, options = {}) {
    const usedSeats = new Set([...room.players.values()].map((player) => player.seatNumber));
    let seatNumber = 1;
    while (usedSeats.has(seatNumber)) seatNumber += 1;

    const baseName = String(rawName || "").trim().slice(0, RACE_CONFIG.MAX_NAME_LENGTH) || "Racer";
    const existingNames = new Set([...room.players.values()].map((player) => player.name.toLowerCase()));
    let finalName = baseName;
    let suffix = 2;
    while (existingNames.has(finalName.toLowerCase())) {
      const tail = ` (${suffix})`;
      finalName = `${baseName.slice(0, RACE_CONFIG.MAX_NAME_LENGTH - tail.length)}${tail}`;
      suffix += 1;
    }

    const usedSkaters = new Set([...room.players.values()].map((player) => player.skaterId));
    const requestedSkater = options.skaterId && SKATER_BY_ID[options.skaterId] ? options.skaterId : null;
    const skaterId = requestedSkater && !usedSkaters.has(requestedSkater)
      ? requestedSkater
      : (SKATERS.find((candidate) => !usedSkaters.has(candidate.id)) || SKATERS[room.players.size % SKATERS.length]).id;
    const sledId = options.sledId && SLED_BY_ID[options.sledId] ? options.sledId : DEFAULT_SLED_ID;

    return {
      id: crypto.randomUUID(),
      name: finalName,
      seatNumber,
      skaterId,
      sledId,
      loadout: normalizeLoadout(options.loadout),
      isBot: false,
      botSkill: 1,
      botLineOffset: 0,
      ready: false,
      connected: true,
      socketId: null,
      userId: options.userId || null,
      joinedAt: this.clock(),
      disconnectTimer: null,
      // Race fields are populated when the countdown begins.
      x: null,
      z: null,
      y: 0,
      vy: 0,
      heading: 0,
      speed: 0,
      boostMs: 0,
      boostCooldownMs: 0,
      offTrack: false,
      airborne: false,
      surface: "packed",
      stamina: 100,
      jumpCooldownMs: 0,
      driftMs: 0,
      jumpHeld: false,
      slip: 0,
      rampCooldownMs: 0,
      knockVx: 0,
      knockVz: 0,
      knockMs: 0,
      drafting: false,
      drifting: false,
      trackS: null,
      input: emptyInput(),
      lapsCompleted: 0,
      armed: false,
      nextCheckpoint: 0,
      lapTimes: [],
      lapStartMs: 0,
      finished: false,
      finishTime: null,
      finishOrder: null,
      dnf: false,
      topSpeed: 0,
      distance: 0,
      driftTotalMs: 0,
      draftMs: 0,
      boostCount: 0,
      jumpCount: 0,
      collisions: 0,
    };
  }

  spawnQuickBots(room) {
    const humans = [...room.players.values()];
    const usedSkaters = new Set(humans.map((player) => player.skaterId));
    const usedNames = new Set(humans.map((player) => player.name.toLowerCase()));
    const freeSkaters = SKATERS.filter((skater) => !usedSkaters.has(skater.id));
    const freeSleds = SLEDS.filter((sled) => !humans.some((player) => player.sledId === sled.id));
    const halfWidth = getTrackGeometry(room.settings.mapId).halfWidth || 80;

    QUICK_BOT_ROSTER.forEach((config, index) => {
      const baseName = usedNames.has(config.name.toLowerCase()) ? `${config.name} Bot` : config.name;
      const skater = freeSkaters[index % Math.max(1, freeSkaters.length)] || SKATERS[(index + 3) % SKATERS.length];
      const sled = freeSleds[index % Math.max(1, freeSleds.length)] || SLEDS[index % SLEDS.length];
      const bot = this.createPlayer(baseName, room, {
        skaterId: skater?.id,
        sledId: sled?.id,
        loadout: DEFAULT_LOADOUT,
      });
      bot.isBot = true;
      bot.ready = true;
      bot.connected = true;
      bot.socketId = null;
      bot.botSkill = config.skill;
      bot.botLineOffset = clamp(config.line, -(halfWidth - 30), halfWidth - 30);
      room.players.set(bot.id, bot);
    });
  }

  createSession(room, player) {
    const sessionToken = crypto.randomUUID();
    this.sessions.set(sessionToken, { playerId: player.id, roomCode: room.code });
    player.socketId = `pending:${sessionToken}`;
    return sessionToken;
  }

  createRoom(rawName, options = {}) {
    const now = this.clock();
    const mode = options.mode || "private";
    const modeDef = GAME_MODES[mode];
    if (!modeDef) {
      throw new AppError("Choose a valid game mode.", 400, "INVALID_MODE");
    }
    const map = options.mapId ? getMapById(options.mapId) : (getMapById(DEFAULT_MAP_ID) || MAPS[0]);
    if (!map) throw new AppError("Choose a valid trail.", 400, "INVALID_MAP");
    const downhill = map.route === "downhill";
    const defaultLaps = downhill ? 1 : (modeDef.defaultLaps ?? map.laps);
    let requestedLaps = options.laps === undefined ? defaultLaps : Number(options.laps);
    if (
      !Number.isInteger(requestedLaps)
      || requestedLaps < RACE_CONFIG.MIN_LAPS
      || requestedLaps > RACE_CONFIG.MAX_LAPS
    ) {
      throw new AppError(`Laps must be between ${RACE_CONFIG.MIN_LAPS} and ${RACE_CONFIG.MAX_LAPS}.`, 400, "INVALID_LAPS");
    }
    // Point-to-point downhill trails are always a single summit-to-valley run.
    if (downhill) requestedLaps = 1;

    const code = generateRoomCode(new Set(this.rooms.keys()));
    const room = {
      code,
      hostId: null,
      status: "lobby",
      mode,
      settings: { mapId: map.id, laps: requestedLaps },
      players: new Map(),
      results: [],
      resultsClosesAt: null,
      countdownEndsAt: null,
      raceStartedAt: null,
      raceEndsAt: null,
      finishedRaceMs: null,
      finishCounter: 0,
      lastTickAt: now,
      tickAccumulatorMs: 0,
      lastSnapshotAt: now,
      createdAt: now,
      lastActivityAt: now,
      cleanupTimer: null,
      emptyTimer: null,
    };

    const player = this.createPlayer(rawName, room, options);
    player.ready = true; // The host is always ready.
    room.players.set(player.id, player);
    room.hostId = player.id;
    const sessionToken = this.createSession(room, player);
    this.rooms.set(code, room);

    // Solo modes skip the lobby and drop straight into the countdown.
    if (modeDef.solo) this.beginCountdown(room, now);
    return { room, player, sessionToken };
  }

  joinRoom(rawCode, rawName, options = {}) {
    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AppError(`Room not found. Check the room ID (example ${ROOM_CODE_PREFIX}-4821) and try again.`, 404, "ROOM_NOT_FOUND");
    }
    if (room.status !== "lobby" || GAME_MODES[room.mode]?.solo) {
      throw new AppError(
        "That race is already underway or finished. Ask your friend for a new room code.",
        409,
        "GAME_IN_PROGRESS",
      );
    }
    if (room.players.size >= this.maxPlayers) {
      throw new AppError(`This room is full (maximum ${this.maxPlayers} racers).`, 403, "ROOM_FULL");
    }
    const wantedName = String(rawName || "").trim().toLowerCase();
    const nameTaken = [...room.players.values()].some(
      (player) => !player.isBot && player.name.toLowerCase() === wantedName,
    );
    if (nameTaken) {
      throw new AppError("That player name is already taken in this room. Pick a different name.", 409, "NAME_TAKEN");
    }

    const player = this.createPlayer(rawName, room, options);
    room.players.set(player.id, player);
    room.lastActivityAt = this.clock();
    if (room.emptyTimer) {
      clearTimeout(room.emptyTimer);
      room.emptyTimer = null;
    }
    const sessionToken = this.createSession(room, player);
    return { room, player, sessionToken };
  }

  attachSocket(sessionToken, socketId) {
    const session = this.sessions.get(sessionToken);
    if (!session) return null;
    const room = this.rooms.get(session.roomCode);
    if (!room) {
      this.sessions.delete(sessionToken);
      return null;
    }
    const player = room.players.get(session.playerId);
    if (!player || player.isBot) {
      this.sessions.delete(sessionToken);
      return null;
    }
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    if (room.emptyTimer) {
      clearTimeout(room.emptyTimer);
      room.emptyTimer = null;
    }
    player.connected = true;
    player.socketId = socketId;
    room.lastActivityAt = this.clock();
    return { room, player, sessionToken };
  }

  leaveBySession(sessionToken) {
    const session = this.sessions.get(sessionToken);
    if (!session) return null;
    this.sessions.delete(sessionToken);
    const room = this.rooms.get(session.roomCode);
    if (!room) return null;
    const player = room.players.get(session.playerId);
    if (player) {
      if (player.disconnectTimer) {
        clearTimeout(player.disconnectTimer);
        player.disconnectTimer = null;
      }
      room.players.delete(player.id);
    }
    this.afterPlayerRemoval(room);
    return room;
  }

  removeDisconnectedPlayer(room, player) {
    if (!this.rooms.has(room.code)) return;
    const currentRoom = this.rooms.get(room.code);
    if (!currentRoom.players.has(player.id) || player.connected) return;
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    currentRoom.players.delete(player.id);
    for (const [token, session] of this.sessions.entries()) {
      if (session.playerId === player.id && session.roomCode === currentRoom.code) {
        this.sessions.delete(token);
      }
    }
    this.afterPlayerRemoval(currentRoom);
  }

  afterPlayerRemoval(room) {
    if (!this.rooms.has(room.code)) return;
    const humans = [...room.players.values()].filter((player) => !player.isBot);
    if (humans.length === 0) {
      this.destroyRoom(room.code, "empty");
      return;
    }

    if (!room.players.has(room.hostId) || room.players.get(room.hostId)?.isBot) {
      const nextHost = humans
        .filter((player) => player.connected)
        .sort((a, b) => a.seatNumber - b.seatNumber)[0]
        || humans.sort((a, b) => a.seatNumber - b.seatNumber)[0];
      room.hostId = nextHost.id;
      if (room.status === "lobby") nextHost.ready = true;
    }

    if (room.status === "racing" && allConnectedRacersFinished(room)) {
      this.finishRace(room, this.clock());
      return;
    }
    this.broadcast(room);
  }

  handleDisconnect(socketId) {
    const now = this.clock();
    for (const room of [...this.rooms.values()]) {
      let touched = false;
      for (const player of room.players.values()) {
        if (player.isBot || player.socketId !== socketId) continue;
        touched = true;
        player.connected = false;
        player.socketId = null;
        player.input = emptyInput();
        if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
        player.disconnectTimer = setTimeout(() => {
          player.disconnectTimer = null;
          this.removeDisconnectedPlayer(room, player);
        }, this.disconnectGraceMs);
        player.disconnectTimer.unref?.();
      }
      if (!touched) continue;

      if (room.status === "racing" && allConnectedRacersFinished(room)) {
        this.finishRace(room, now);
      } else {
        this.broadcast(room);
      }
    }
    this.scheduleEmptyRoomCleanup();
  }

  scheduleEmptyRoomCleanup() {
    for (const room of this.rooms.values()) {
      const anyoneConnected = [...room.players.values()].some((player) => !player.isBot && player.connected);
      if (anyoneConnected) {
        if (room.emptyTimer) {
          clearTimeout(room.emptyTimer);
          room.emptyTimer = null;
        }
        continue;
      }
      if (room.emptyTimer || room.status === "finished") continue;
      room.emptyTimer = setTimeout(() => {
        room.emptyTimer = null;
        const stillConnected = [...room.players.values()].some((player) => !player.isBot && player.connected);
        if (!stillConnected) this.destroyRoom(room.code, "idle");
      }, this.emptyRoomTtlMs);
      room.emptyTimer.unref?.();
    }
  }

  sweepStaleRooms() {
    const now = this.clock();
    for (const room of [...this.rooms.values()]) {
      if (
        room.status === "finished"
        && room.resultsClosesAt !== null
        && now >= room.resultsClosesAt + 1000
      ) {
        this.destroyRoom(room.code, "completed");
        continue;
      }
      const anyoneConnected = [...room.players.values()].some((player) => !player.isBot && player.connected);
      if (!anyoneConnected && now - room.lastActivityAt > this.roomIdleTtlMs) {
        this.destroyRoom(room.code, "idle");
      }
    }
  }

  destroyRoom(code, reason = "empty") {
    const normalized = normalizeCode(code);
    const room = this.rooms.get(normalized);
    if (!room) return false;

    this.clearRoomTimers(room);
    for (const [token, session] of this.sessions.entries()) {
      if (session.roomCode === normalized) this.sessions.delete(token);
    }
    this.rooms.delete(normalized);

    if (this.io) {
      const renderMessage = CLOSED_MESSAGES[reason] || CLOSED_MESSAGES.empty;
      this.io.to(roomChannel(normalized)).emit(SOCKET_EVENTS.ROOM_CLOSED, {
        code: normalized,
        reason,
        message: renderMessage(normalized),
      });
    }
    return true;
  }

  // ---------- Lobby commands ----------

  getRequiredRoom(rawCode) {
    const code = normalizeCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AppError(
        "Room not found. It may have finished and been cleared from memory.",
        404,
        "ROOM_NOT_FOUND",
      );
    }
    return room;
  }

  getRequiredPlayer(room, playerId) {
    const player = room.players.get(playerId);
    if (!player) throw new AppError("You are no longer in this room.", 404, "PLAYER_NOT_FOUND");
    return player;
  }

  assertHost(room, playerId) {
    if (room.hostId !== playerId) {
      throw new AppError("Only the host can do that.", 403, "HOST_ONLY");
    }
  }

  setReady(code, playerId, ready) {
    const room = this.getRequiredRoom(code);
    if (room.status !== "lobby") return room;
    const player = this.getRequiredPlayer(room, playerId);
    player.ready = player.id === room.hostId ? true : Boolean(ready);
    this.broadcast(room);
    return room;
  }

  selectSkater(code, playerId, skaterId) {
    const room = this.getRequiredRoom(code);
    if (room.status !== "lobby") {
      throw new AppError("Skaters can only be changed in the lobby.", 409, "NOT_IN_LOBBY");
    }
    const player = this.getRequiredPlayer(room, playerId);
    const skater = SKATERS.find((candidate) => candidate.id === skaterId);
    if (!skater) throw new AppError("Choose a valid skater.", 400, "INVALID_SKATER");
    const takenBy = [...room.players.values()].find(
      (other) => other.id !== player.id && other.skaterId === skater.id,
    );
    if (takenBy) {
      throw new AppError(`${skater.name} is already taken by ${takenBy.name}. Pick another skater!`, 409, "SKATER_TAKEN");
    }
    player.skaterId = skater.id;
    this.broadcast(room);
    return room;
  }

  selectSled(code, playerId, sledId) {
    const room = this.getRequiredRoom(code);
    if (room.status !== "lobby") {
      throw new AppError("Sleds can only be changed in the lobby.", 409, "NOT_IN_LOBBY");
    }
    const player = this.getRequiredPlayer(room, playerId);
    if (!SLEDS.some((candidate) => candidate.id === sledId)) {
      throw new AppError("Choose a valid sled.", 400, "INVALID_SLED");
    }
    player.sledId = sledId;
    this.broadcast(room);
    return room;
  }

  /** Host-only: remove another racer from a lobby and revoke their session. */
  kickPlayer(code, hostPlayerId, targetPlayerId) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, hostPlayerId);
    if (room.status !== "lobby") {
      throw new AppError("Players can only be removed in the lobby.", 409, "NOT_IN_LOBBY");
    }
    if (!targetPlayerId || targetPlayerId === hostPlayerId) {
      throw new AppError("The host cannot remove themselves. Use Leave Room instead.", 400, "CANNOT_KICK_HOST");
    }
    const target = room.players.get(targetPlayerId);
    if (!target || target.isBot) {
      throw new AppError("That player is no longer in the room.", 404, "PLAYER_NOT_FOUND");
    }
    if (target.disconnectTimer) {
      clearTimeout(target.disconnectTimer);
      target.disconnectTimer = null;
    }
    room.players.delete(target.id);
    for (const [token, session] of this.sessions.entries()) {
      if (session.roomCode === room.code && session.playerId === target.id) {
        this.sessions.delete(token);
      }
    }
    room.lastActivityAt = this.clock();
    this.broadcast(room);
    return { room, player: target };
  }

  updateSettings(code, playerId, settings) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status !== "lobby") {
      throw new AppError("Settings can only be changed in the lobby.", 409, "NOT_IN_LOBBY");
    }
    const map = getMapById(settings?.mapId);
    if (!map) throw new AppError("Choose a valid trail.", 400, "INVALID_MAP");
    let laps = Number(settings?.laps);
    if (!Number.isInteger(laps) || laps < RACE_CONFIG.MIN_LAPS || laps > RACE_CONFIG.MAX_LAPS) {
      throw new AppError(`Laps must be between ${RACE_CONFIG.MIN_LAPS} and ${RACE_CONFIG.MAX_LAPS}.`, 400, "INVALID_LAPS");
    }
    if (map.route === "downhill") laps = 1;
    room.settings = { mapId: map.id, laps };
    this.broadcast(room);
    return room;
  }

  // ---------- Race lifecycle ----------

  beginCountdown(room, now = this.clock()) {
    if (room.status !== "lobby") return room;
    if (room.mode === "quick" && ![...room.players.values()].some((player) => player.isBot)) {
      this.spawnQuickBots(room);
    }
    room.status = "countdown";
    room.results = [];
    room.resultsClosesAt = null;
    room.raceStartedAt = null;
    room.raceEndsAt = null;
    room.finishedRaceMs = null;
    room.countdownEndsAt = now + this.countdownMs;
    setupRaceGrid(room, now);
    room.lastTickAt = now;
    room.tickAccumulatorMs = 0;
    room.lastSnapshotAt = now;
    room.lastActivityAt = now;
    for (const player of room.players.values()) {
      player.topSpeed = 0;
      player.distance = 0;
      player.driftMs = 0;
      player.driftTotalMs = 0;
      player.draftMs = 0;
      player.boostCount = 0;
      player.jumpCount = 0;
      player.landingCount = 0;
      player.crashCount = 0;
      player.collisions = 0;
      player.drafting = false;
      player.drifting = false;
    }
    return room;
  }

  startRace(code, playerId) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status !== "lobby") {
      throw new AppError("This race has already started.", 409, "RACE_ALREADY_STARTED");
    }

    if (GAME_MODES[room.mode]?.solo) {
      this.beginCountdown(room, this.clock());
      this.broadcast(room);
      return room;
    }

    const connected = [...room.players.values()].filter((player) => player.connected && !player.isBot);
    if (connected.length === 0) {
      throw new AppError("There are no connected racers in this room.", 400, "NO_RACERS");
    }
    if (!connected.every((player) => player.ready)) {
      throw new AppError("Everyone needs to be ready before the race starts.", 409, "NOT_ALL_READY");
    }

    this.beginCountdown(room, this.clock());
    this.broadcast(room);
    return room;
  }

  beginRace(room, now = this.clock()) {
    if (room.status !== "countdown") return room;
    room.status = "racing";
    room.countdownEndsAt = null;
    room.raceStartedAt = now;
    room.raceEndsAt = room.mode === "practice" ? null : now + this.raceTimeLimitMs;
    for (const player of room.players.values()) {
      player.input = emptyInput();
      player.lapStartMs = now;
    }
    room.lastTickAt = now;
    room.tickAccumulatorMs = 0;
    room.lastSnapshotAt = now;
    this.broadcast(room);
    return room;
  }

  updateInput(code, playerId, rawInput) {
    const room = this.rooms.get(normalizeCode(code));
    if (!room || room.status !== "racing") return false;
    const player = room.players.get(playerId);
    if (!player || player.isBot || player.finished || !player.connected) return false;

    const checked = validateInputPacket(player, rawInput, this.clock());
    if (!checked.ok) return false;

    player.lastInputSeq = checked.input.seq;
    player.input = checked.input;
    return true;
  }

  stepRace(room, dt, now = this.clock()) {
    if (room.status !== "racing") return room;
    const geometry = getTrackGeometry(room.settings.mapId);
    advanceRaceStep(room, geometry, dt, now);

    if (room.status !== "racing") return room;
    const timedOut = room.mode !== "practice"
      && now - room.raceStartedAt >= this.raceTimeLimitMs - 1e-6;
    if ((room.mode !== "practice" && allConnectedRacersFinished(room)) || timedOut) {
      this.finishRace(room, now);
    }
    return room;
  }

  endPractice(code, playerId) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.mode !== "practice") {
      throw new AppError("Only practice runs can be ended early.", 400, "NOT_PRACTICE");
    }
    if (room.status !== "racing") {
      throw new AppError("Practice is not active right now.", 409, "RACE_NOT_ACTIVE");
    }
    this.finishRace(room, this.clock());
    return room;
  }

  finishRace(room, now = this.clock()) {
    if (room.status !== "racing") return room;
    const results = buildRaceResults(room);
    const mode = room.mode || "private";
    room.status = "finished";
    room.results = results;
    room.resultsClosesAt = now + this.finishedRoomTtlMs;
    room.finishedRaceMs = Math.max(0, now - room.raceStartedAt);
    room.raceEndsAt = null;
    room.countdownEndsAt = null;
    for (const player of room.players.values()) {
      if (!player.finished && mode !== "practice") player.dnf = true;
      player.input = emptyInput();
    }

    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    const code = room.code;
    room.cleanupTimer = setTimeout(() => {
      room.cleanupTimer = null;
      this.destroyRoom(code, "completed");
    }, this.finishedRoomTtlMs);
    room.cleanupTimer.unref?.();
    this.broadcast(room);

    if (typeof this.onRaceFinished === "function") {
      const host = room.players.get(room.hostId);
      const ranked = Boolean(GAME_MODES[mode]?.ranked);
      const payload = {
        code: room.code,
        mode,
        ranked,
        mapId: room.settings.mapId,
        laps: room.settings.laps,
        hostName: host?.name || "Host",
        startedAt: room.raceStartedAt,
        endedAt: now,
        durationMs: room.finishedRaceMs,
        results: results.map((result) => ({
          ...result,
          userId: room.players.get(result.playerId)?.userId || null,
        })),
      };
      Promise.resolve()
        .then(() => this.onRaceFinished(payload))
        .catch((error) => logger.error("Race persistence hook failed.", error));
    }
    return room;
  }

  endPracticeForRoom(room) {
    return this.finishRace(room, this.clock());
  }

  runSimulation() {
    const now = this.clock();
    for (const room of [...this.rooms.values()]) {
      if (room.status === "countdown") {
        if (now >= room.countdownEndsAt) {
          this.beginRace(room, now);
        } else if (now - room.lastSnapshotAt >= RACE_CONFIG.SNAPSHOT_INTERVAL_MS) {
          room.lastSnapshotAt = now;
          this.broadcast(room);
        }
        continue;
      }

      if (room.status !== "racing") continue;

      const elapsed = Math.max(0, Math.min(now - room.lastTickAt, RACE_CONFIG.TICK_MS * 6));
      room.lastTickAt = now;
      room.tickAccumulatorMs += elapsed;

      let steps = 0;
      while (
        room.tickAccumulatorMs >= RACE_CONFIG.TICK_MS
        && steps < 6
        && room.status === "racing"
      ) {
        const tickNow = now - room.tickAccumulatorMs + RACE_CONFIG.TICK_MS;
        try {
          this.stepRace(room, RACE_CONFIG.TICK_DT, tickNow);
        } catch (error) {
          logger.error("Race simulation tick failed.", error);
          this.finishRace(room, now);
          break;
        }
        room.tickAccumulatorMs -= RACE_CONFIG.TICK_MS;
        steps += 1;
      }

      if (room.status === "racing" && now - room.lastSnapshotAt >= RACE_CONFIG.SNAPSHOT_INTERVAL_MS) {
        room.lastSnapshotAt = now;
        this.broadcast(room);
      }
    }
  }
}
