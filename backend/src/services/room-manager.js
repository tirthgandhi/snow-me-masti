import crypto from "node:crypto";
import { AppError } from "../utils/app-error.js";
import {
  CATEGORY_LISTS,
  PLAYER_COLORS,
  AVATAR_ICONS,
  SCATTER_CONFIG,
} from "@snow-me-masti/shared";
import {
  computeReview,
  generateRoomCode,
  pickCategoryList,
  rollLetter,
  sanitizeAnswer,
  shuffle,
} from "../game/scatter-game.js";

export function roomChannel(code) {
  return `scatter-room:${code}`;
}

export function countFilledAnswers(answers) {
  if (!Array.isArray(answers)) return 0;
  return answers.filter((answer) => sanitizeAnswer(answer).length > 0).length;
}

export class RoomManager {
  constructor(io, options = {}) {
    this.io = io;
    this.rooms = new Map();
    this.sessions = new Map();
    this.disconnectGraceMs = options.disconnectGraceMs ?? SCATTER_CONFIG.DISCONNECT_GRACE_MS;
    this.roomIdleTtlMs = options.roomIdleTtlMs ?? 60_000;
    this.rollingDurationMs = options.rollingDurationMs ?? SCATTER_CONFIG.ROLLING_DURATION_MS;
    this.cleanupInterval = setInterval(() => this.sweepStaleRooms(), 60_000);
    this.cleanupInterval.unref?.();
  }

  dispose() {
    clearInterval(this.cleanupInterval);
    for (const room of this.rooms.values()) {
      this.clearRoomTimers(room);
      for (const player of room.players.values()) {
        if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      }
    }
    this.rooms.clear();
    this.sessions.clear();
  }

  clearRoomTimers(room) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    if (room.emptyTimer) {
      clearTimeout(room.emptyTimer);
      room.emptyTimer = null;
    }
  }

  broadcast(room) {
    this.io.to(roomChannel(room.code)).emit("room:state", this.serializeRoom(room));
  }

  serializeRoom(room, viewerId = null) {
    const review = room.status === "review" || room.status === "finished"
      ? computeReview(room)
      : null;

    const players = [...room.players.values()]
      .sort((a, b) => a.seatNumber - b.seatNumber || a.joinedAt - b.joinedAt)
      .map((player) => {
        const lastRoundPoints = review?.totals[player.id] || 0;
        return {
          id: player.id,
          name: player.name,
          seatNumber: player.seatNumber,
          colorIndex: player.colorIndex,
          iconIndex: player.iconIndex,
          ready: player.ready,
          connected: player.connected,
          done: room.status === "playing" ? player.done : false,
          progress: room.status === "playing" ? countFilledAnswers(player.answers) : 0,
          score: player.score,
          roundScore: lastRoundPoints,
          totalScore: room.status === "review" ? player.score + lastRoundPoints : player.score,
          isHost: player.id === room.hostId,
        };
      });

    const viewer = viewerId ? room.players.get(viewerId) : null;

    return {
      code: room.code,
      hostId: room.hostId,
      status: room.status,
      settings: { ...room.settings },
      roundNumber: room.roundNumber,
      totalRounds: room.settings.rounds,
      letter: room.letter,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: Date.now(),
      categoryListNumber: room.categoryListIndex + 1,
      categories: room.status === "lobby" ? CATEGORY_LISTS[room.categoryListIndex] : room.categories,
      reviewCategories: review ? review.categories : null,
      roundResults: room.roundResults,
      players,
      myPlayerId: viewer?.id ?? null,
      myAnswers: viewer ? [...viewer.answers] : [],
      myDone: viewer ? viewer.done : false,
    };
  }

  stateFor(room, playerId) {
    return this.serializeRoom(room, playerId);
  }

  getStats() {
    let playerCount = 0;
    for (const room of this.rooms.values()) playerCount += room.players.size;
    return { activeRooms: this.rooms.size, players: playerCount };
  }

  getRoomSummary(code) {
    const normalized = String(code || "").trim().toUpperCase();
    const room = this.rooms.get(normalized);
    if (!room) return null;
    return {
      code: room.code,
      status: room.status,
      playerCount: room.players.size,
      maxPlayers: SCATTER_CONFIG.MAX_PLAYERS,
    };
  }

  createPlayer(name, room) {
    const usedColors = new Set([...room.players.values()].map((p) => p.colorIndex));
    const usedSeats = new Set([...room.players.values()].map((p) => p.seatNumber));
    const usedIcons = new Set([...room.players.values()].map((p) => p.iconIndex));

    let colorIndex = PLAYER_COLORS.findIndex((_, idx) => !usedColors.has(idx));
    if (colorIndex < 0) colorIndex = room.players.size % PLAYER_COLORS.length;
    let iconIndex = AVATAR_ICONS.findIndex((_, idx) => !usedIcons.has(idx));
    if (iconIndex < 0) iconIndex = room.players.size % AVATAR_ICONS.length;

    let seatNumber = 1;
    while (usedSeats.has(seatNumber) && seatNumber <= SCATTER_CONFIG.MAX_PLAYERS + 10) {
      seatNumber += 1;
    }

    // Keep display names distinct inside a room so scoring sheets are clear.
    const existingNames = new Set(
      [...room.players.values()].map((p) => p.name.toLowerCase()),
    );
    let finalName = name.trim().slice(0, SCATTER_CONFIG.MAX_NAME_LENGTH);
    let suffix = 2;
    while (existingNames.has(finalName.toLowerCase())) {
      const tail = ` (${suffix})`;
      finalName = `${name.trim().slice(0, SCATTER_CONFIG.MAX_NAME_LENGTH - tail.length)}${tail}`;
      suffix += 1;
    }

    const id = crypto.randomUUID();
    return {
      id,
      name: finalName,
      seatNumber,
      colorIndex,
      iconIndex,
      ready: false,
      connected: true,
      socketId: null,
      answers: Array(SCATTER_CONFIG.CATEGORIES_PER_ROUND).fill(""),
      done: false,
      score: 0,
      joinedAt: Date.now(),
      disconnectTimer: null,
    };
  }

  createRoom(rawName) {
    const code = generateRoomCode(this.rooms);
    const room = {
      code,
      hostId: null,
      status: "lobby",
      settings: {
        rounds: SCATTER_CONFIG.DEFAULT_ROUNDS,
        durationSec: SCATTER_CONFIG.DEFAULT_DURATION_SEC,
      },
      players: new Map(),
      roundNumber: 0,
      letter: null,
      letterHistory: [],
      listDeck: shuffle(CATEGORY_LISTS.map((_, index) => index)),
      listCursor: 0,
      categoryListIndex: 0,
      categories: [],
      reviewOverrides: {},
      roundResults: [],
      phaseEndsAt: null,
      timer: null,
      emptyTimer: null,
      createdAt: Date.now(),
    };
    pickCategoryList(room);

    const player = this.createPlayer(rawName, room);
    player.ready = true;
    room.players.set(player.id, player);
    room.hostId = player.id;

    const sessionToken = crypto.randomUUID();
    player.socketId = `pending:${sessionToken}`;
    this.rooms.set(code, room);
    this.sessions.set(sessionToken, { playerId: player.id, roomCode: code });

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
    if (!player) {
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
    return { room, player, sessionToken };
  }

  joinRoom(rawCode, rawName) {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      throw new AppError("Room not found. Check the 5-character code.", 404, "ROOM_NOT_FOUND");
    }
    if (room.status !== "lobby") {
      throw new AppError("This game has already started. Try again once it returns to the lobby.", 409, "GAME_IN_PROGRESS");
    }
    if (room.players.size >= SCATTER_CONFIG.MAX_PLAYERS) {
      throw new AppError(`This room is full (maximum ${SCATTER_CONFIG.MAX_PLAYERS} players).`, 403, "ROOM_FULL");
    }

    const player = this.createPlayer(rawName, room);
    room.players.set(player.id, player);
    if (room.emptyTimer) {
      clearTimeout(room.emptyTimer);
      room.emptyTimer = null;
    }

    const sessionToken = crypto.randomUUID();
    this.sessions.set(sessionToken, { playerId: player.id, roomCode: code });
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
      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      room.players.delete(player.id);
    }
    this.afterPlayerRemoval(room);
    return room;
  }

  afterPlayerRemoval(room) {
    if (room.players.size === 0) {
      this.destroyRoom(room.code);
      return;
    }
    if (!room.players.has(room.hostId)) {
      const nextHost = [...room.players.values()]
        .sort((a, b) => Number(b.connected) - Number(a.connected) || a.seatNumber - b.seatNumber)[0];
      room.hostId = nextHost.id;
    }
    if (room.status === "playing") {
      this.checkAllDone(room);
    }
    this.broadcast(room);
  }

  destroyRoom(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    this.clearRoomTimers(room);
    for (const player of room.players.values()) {
      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    }
    for (const [token, session] of this.sessions.entries()) {
      if (session.roomCode === code) this.sessions.delete(token);
    }
    this.rooms.delete(code);
  }

  handleDisconnect(socketId) {
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.socketId === socketId) {
          player.connected = false;
          player.socketId = null;
          if (!player.disconnectTimer) {
            player.disconnectTimer = setTimeout(() => {
              player.disconnectTimer = null;
              if (player.connected) return;
              // Only clean disconnected seats out of the lobby automatically;
              // keep mid-game players' answers intact.
              if (room.status === "lobby" && room.players.has(player.id)) {
                room.players.delete(player.id);
                for (const [token, session] of this.sessions.entries()) {
                  if (session.playerId === player.id) this.sessions.delete(token);
                }
                this.afterPlayerRemoval(room);
              }
            }, this.disconnectGraceMs);
            player.disconnectTimer.unref?.();
          }
          this.broadcast(room);
          break;
        }
      }
    }
    this.scheduleEmptyRoomCleanup();
  }

  scheduleEmptyRoomCleanup() {
    for (const room of this.rooms.values()) {
      const anyoneConnected = [...room.players.values()].some((p) => p.connected);
      if (!anyoneConnected && !room.emptyTimer) {
        room.emptyTimer = setTimeout(() => {
          room.emptyTimer = null;
          const stillConnected = [...room.players.values()].some((p) => p.connected);
          if (!stillConnected) this.destroyRoom(room.code);
        }, this.roomIdleTtlMs);
        room.emptyTimer.unref?.();
      }
    }
  }

  sweepStaleRooms() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const anyoneConnected = [...room.players.values()].some((p) => p.connected);
      if (!anyoneConnected && now - room.createdAt > SCATTER_CONFIG.ROOM_IDLE_TTL_MS) {
        this.destroyRoom(room.code);
      }
    }
  }

  setReady(code, playerId, ready) {
    const room = this.getRequiredRoom(code);
    if (room.status !== "lobby") return room;
    const player = room.players.get(playerId);
    if (player) player.ready = Boolean(ready);
    this.broadcast(room);
    return room;
  }

  updateSettings(code, playerId, settings) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status !== "lobby") {
      throw new AppError("Settings can only be changed in the lobby.", 409, "NOT_IN_LOBBY");
    }
    room.settings.rounds = settings.rounds;
    room.settings.durationSec = settings.durationSec;
    this.broadcast(room);
    return room;
  }

  getRequiredRoom(code) {
    const room = this.rooms.get(code);
    if (!room) throw new AppError("Room no longer exists.", 404, "ROOM_NOT_FOUND");
    return room;
  }

  assertHost(room, playerId) {
    if (room.hostId !== playerId) {
      throw new AppError("Only the host can do that.", 403, "HOST_ONLY");
    }
  }

  startGame(code, playerId) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status !== "lobby") {
      throw new AppError("The game has already started.", 409, "GAME_ALREADY_STARTED");
    }
    room.roundNumber = 0;
    room.letterHistory = [];
    room.roundResults = [];
    room.listDeck = shuffle(CATEGORY_LISTS.map((_, index) => index));
    room.listCursor = 0;
    for (const player of room.players.values()) {
      player.score = 0;
    }
    this.startRound(room);
    return room;
  }

  startRound(room) {
    if (room.timer) clearTimeout(room.timer);
    room.roundNumber += 1;
    room.letter = rollLetter(room.letterHistory);
    room.letterHistory.push(room.letter);
    pickCategoryList(room);
    room.reviewOverrides = {};
    for (const player of room.players.values()) {
      player.answers = Array(SCATTER_CONFIG.CATEGORIES_PER_ROUND).fill("");
      player.done = false;
    }
    room.status = "rolling";
    room.phaseEndsAt = Date.now() + this.rollingDurationMs;
    this.broadcast(room);

    const code = room.code;
    room.timer = setTimeout(() => this.beginPlaying(code), this.rollingDurationMs);
  }

  beginPlaying(code) {
    const room = this.rooms.get(code);
    if (!room || room.status !== "rolling") return;
    room.status = "playing";
    room.phaseEndsAt = Date.now() + room.settings.durationSec * 1000;
    this.broadcast(room);

    room.timer = setTimeout(() => this.endPlaying(code), room.settings.durationSec * 1000);
  }

  updateAnswers(code, playerId, answers) {
    const room = this.rooms.get(code);
    if (!room) return null;
    const inGraceWindow = room.status === "review"
      && room.reviewStartedAt
      && Date.now() - room.reviewStartedAt < 3000;
    if (room.status !== "playing" && !inGraceWindow) return room;
    const player = room.players.get(playerId);
    if (!player || (player.done && !inGraceWindow) || !Array.isArray(answers)) return room;

    player.answers = Array.from({ length: SCATTER_CONFIG.CATEGORIES_PER_ROUND }, (_, index) =>
      sanitizeAnswer(answers[index]),
    );
    this.broadcast(room);
    return room;
  }

  setDone(code, playerId, done) {
    const room = this.rooms.get(code);
    if (!room || room.status !== "playing") return null;
    const player = room.players.get(playerId);
    if (!player) return room;
    player.done = Boolean(done);
    this.checkAllDone(room);
    if (this.rooms.has(code)) this.broadcast(room);
    return this.rooms.get(code) || room;
  }

  checkAllDone(room) {
    if (room.status !== "playing") return;
    const activePlayers = [...room.players.values()].filter((p) => p.connected);
    const allDone = activePlayers.length > 0 && activePlayers.every((p) => p.done);
    if (allDone) {
      this.endPlaying(room.code);
    }
  }

  endPlaying(code) {
    const room = this.rooms.get(code);
    if (!room || room.status !== "playing") return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    room.status = "review";
    room.phaseEndsAt = null;
    room.reviewStartedAt = Date.now();
    this.broadcast(room);
  }

  overrideAnswer(code, playerId, { targetPlayerId, categoryIndex, accepted }) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status !== "review") {
      throw new AppError("Answers can only be reviewed after the timer ends.", 409, "NOT_IN_REVIEW");
    }
    if (!room.players.has(targetPlayerId)) {
      throw new AppError("Player is not in this room.", 404, "PLAYER_NOT_FOUND");
    }
    const key = `${targetPlayerId}:${categoryIndex}`;
    if (typeof accepted === "boolean") {
      room.reviewOverrides[key] = accepted;
    } else {
      delete room.reviewOverrides[key];
    }
    this.broadcast(room);
    return room;
  }

  nextRound(code, playerId) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status !== "review") {
      throw new AppError("Round review is not open yet.", 409, "NOT_IN_REVIEW");
    }
    const review = computeReview(room);
    for (const player of room.players.values()) {
      player.score += review.totals[player.id] || 0;
    }
    room.roundResults.push({
      roundNumber: room.roundNumber,
      letter: room.letter,
      categoryListNumber: room.categoryListIndex + 1,
      totals: review.totals,
    });

    if (room.roundNumber >= room.settings.rounds) {
      room.status = "finished";
      room.phaseEndsAt = null;
      this.broadcast(room);
    } else {
      this.startRound(room);
    }
    return room;
  }

  backToLobby(code, playerId) {
    const room = this.getRequiredRoom(code);
    this.assertHost(room, playerId);
    if (room.status === "lobby") return room;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    room.status = "lobby";
    room.phaseEndsAt = null;
    room.roundNumber = 0;
    room.letter = null;
    room.letterHistory = [];
    room.roundResults = [];
    room.reviewOverrides = {};
    room.listDeck = shuffle(CATEGORY_LISTS.map((_, index) => index));
    room.listCursor = 0;
    pickCategoryList(room);
    for (const player of room.players.values()) {
      player.score = 0;
      player.answers = Array(SCATTER_CONFIG.CATEGORIES_PER_ROUND).fill("");
      player.done = false;
      player.ready = player.id === room.hostId;
    }
    this.broadcast(room);
    return room;
  }
}
