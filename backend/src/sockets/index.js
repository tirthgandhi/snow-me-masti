import { Server } from "socket.io";
import {
  RACE_CONFIG,
  SOCKET_EVENTS,
  createRoomSchema,
  joinRoomSchema,
  raceInputSchema,
  readyPayloadSchema,
  rejoinRoomSchema,
  kickPlayerSchema,
  roomSettingsSchema,
  skaterPayloadSchema,
  sledPayloadSchema,
} from "@snow-me-masti/shared";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { logger } from "../utils/logger.js";
import { roomChannel } from "../services/room-manager.js";

export function isOriginAllowed(origin) {
  if (!origin) return true;
  if (origin === env.CLIENT_URL) return true;
  if (env.NODE_ENV !== "production" && isLocalDevOrigin(origin)) {
    return true;
  }
  return false;
}

function isLocalDevOrigin(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname;
  if (host === "localhost" || host === "127.0.0.1") return true;
  // Allow temporary Cloudflare quick tunnels used to share a local dev session.
  if (env.NODE_ENV !== "production" && url.protocol === "https:" && host.endsWith(".trycloudflare.com")) return true;
  // Allow phones/tablets on the same Wi-Fi to test the dev server.
  if (/^10\.\d+\.\d+\.\d+$/.test(host)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host)) return true;
  return false;
}

export function initializeSocketServer(httpServer, manager, options = {}) {
  const accountService = options.accountService || null;
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isOriginAllowed(origin)),
      credentials: true,
    },
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  manager.io = io;

  function clearSocketSession(socket) {
    if (socket.data.roomCode) socket.leave(roomChannel(socket.data.roomCode));
    socket.data.sessionToken = null;
    socket.data.playerId = null;
    socket.data.roomCode = null;
    socket.data.inputWindow = null;
  }

  function leaveCurrentSocket(socket) {
    const previousToken = socket.data.sessionToken;
    clearSocketSession(socket);
    if (previousToken) manager.leaveBySession(previousToken);
  }

  function bindSession(socket, attached) {
    const { room, player, sessionToken } = attached;
    socket.data.sessionToken = sessionToken;
    socket.data.playerId = player.id;
    socket.data.roomCode = room.code;
    socket.data.inputWindow = null;
    socket.join(roomChannel(room.code));
  }

  function requireSession(socket) {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) {
      throw new AppError("Join a room first.", 400, "NOT_IN_ROOM");
    }
    return { roomCode, playerId };
  }

  /**
   * Loads the signed-in account (if the socket handshake carried a valid JWT)
   * so lobby seats use the server-side loadout and display name. The client
   * is never trusted to send its own inventory or equipped items.
   */
  async function resolveIdentity(socket, fallbackName, extra = {}) {
    const options = { ...extra };

    if (socket.data.userId && accountService) {
      try {
        const account = await accountService.getAccount(socket.data.userId);
        if (account) {
          options.userId = account.user.id;
          options.loadout = account.profile.loadout;
          return account.profile.displayName || fallbackName;
        }
      } catch (error) {
        logger.error("Failed to load account for socket.", error);
      }
    }

    // Guests can still pick a sled, but accounting loadout stays the default.
    return fallbackName;
  }

  function withAck(handler) {
    return async (...args) => {
      const ack = typeof args[args.length - 1] === "function" ? args.pop() : null;
      try {
        const result = (await handler(...args)) || {};
        if (ack) ack({ ok: true, ...result });
      } catch (error) {
        let message = "Something went wrong. Please try again.";
        let code = "ERROR";
        if (error instanceof AppError) {
          message = error.message;
          code = error.code || code;
        } else if (error?.name === "ZodError" || Array.isArray(error?.issues)) {
          message = error.issues?.[0]?.message || "Invalid input.";
          code = "INVALID_INPUT";
        } else {
          logger.error("Socket event failed.", error);
        }
        if (ack) ack({ ok: false, error: message, code });
      }
    };
  }

  function completeEntry(socket, entry) {
    const attached = manager.attachSocket(entry.sessionToken, socket.id);
    if (!attached) {
      throw new AppError("Your seat in this room expired. Please join again.", 401, "SESSION_EXPIRED");
    }
    bindSession(socket, attached);
    const state = manager.serializeRoom(attached.room, attached.player.id);
    manager.broadcast(attached.room);
    return {
      code: attached.room.code,
      playerId: attached.player.id,
      sessionToken: attached.sessionToken,
      state,
    };
  }

  io.on(SOCKET_EVENTS.CONNECTION, (socket) => {
    socket.data.sessionToken = null;
    socket.data.playerId = null;
    socket.data.roomCode = null;
    socket.data.inputWindow = null;
    socket.data.userId = null;

    // Optional JWT auth for account-aware lobbies. A bad token simply means guest.
    const authToken = socket.handshake.auth?.token;
    if (authToken && accountService) {
      const payload = accountService.verifyToken(authToken);
      if (payload) socket.data.userId = payload.sub;
    }

    const token = socket.handshake.auth?.sessionToken;
    if (token) {
      const attached = manager.attachSocket(token, socket.id);
      if (attached) {
        bindSession(socket, attached);
        socket.emit(SOCKET_EVENTS.ROOM_STATE, manager.serializeRoom(attached.room, attached.player.id));
        manager.broadcast(attached.room);
      }
    }

    socket.on(SOCKET_EVENTS.ROOM_CREATE, withAck(async (payload) => {
      const parsed = createRoomSchema.parse(payload || {});
      const { name, ...options } = parsed;
      const identityName = await resolveIdentity(socket, name, options);
      leaveCurrentSocket(socket);
      const created = manager.createRoom(identityName, options);
      return completeEntry(socket, created);
    }));

    socket.on(SOCKET_EVENTS.ROOM_JOIN, withAck(async (payload) => {
      const { code, name } = joinRoomSchema.parse(payload || {});
      const identityName = await resolveIdentity(socket, name);
      // Join first so a failed attempt never kicks the socket out of its current room.
      const joined = manager.joinRoom(code, identityName);
      leaveCurrentSocket(socket);
      return completeEntry(socket, joined);
    }));

    socket.on(SOCKET_EVENTS.ROOM_REJOIN, withAck(async (payload) => {
      const { sessionToken, code } = rejoinRoomSchema.parse(payload || {});
      if (socket.data.sessionToken && socket.data.sessionToken !== sessionToken) {
        leaveCurrentSocket(socket);
      }
      const attached = manager.attachSocket(sessionToken, socket.id);
      if (!attached || (code && attached.room.code !== code)) {
        throw new AppError("Your seat in this room expired. Please join again.", 401, "SESSION_EXPIRED");
      }
      bindSession(socket, attached);
      manager.broadcast(attached.room);
      return {
        code: attached.room.code,
        playerId: attached.player.id,
        sessionToken: attached.sessionToken,
        state: manager.serializeRoom(attached.room, attached.player.id),
      };
    }));

    socket.on(SOCKET_EVENTS.ROOM_LEAVE, withAck(async () => {
      leaveCurrentSocket(socket);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PLAYER_READY, withAck(async (payload) => {
      const { ready } = readyPayloadSchema.parse(payload || {});
      const { roomCode, playerId } = requireSession(socket);
      manager.setReady(roomCode, playerId, ready);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PLAYER_SKATER, withAck(async (payload) => {
      const { skaterId } = skaterPayloadSchema.parse(payload || {});
      const { roomCode, playerId } = requireSession(socket);
      manager.selectSkater(roomCode, playerId, skaterId);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PLAYER_SLED, withAck(async (payload) => {
      const { sledId } = sledPayloadSchema.parse(payload || {});
      const { roomCode, playerId } = requireSession(socket);
      manager.selectSled(roomCode, playerId, sledId);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PLAYER_KICK, withAck(async (payload) => {
      const { playerId: targetPlayerId } = kickPlayerSchema.parse(payload || {});
      const { roomCode, playerId } = requireSession(socket);
      const { room, player: target } = manager.kickPlayer(roomCode, playerId, targetPlayerId);
      const targetSocketId = target.socketId;
      if (targetSocketId && !String(targetSocketId).startsWith("pending:")) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket) {
          targetSocket.leave(roomChannel(room.code));
          clearSocketSession(targetSocket);
          targetSocket.emit(SOCKET_EVENTS.PLAYER_KICKED, {
            code: room.code,
            message: `You were removed from room ${room.code} by the host.`,
            reason: "kicked",
          });
        }
      }
      return { playerId: targetPlayerId };
    }));

    socket.on(SOCKET_EVENTS.ROOM_SETTINGS, withAck(async (payload) => {
      const settings = roomSettingsSchema.parse(payload || {});
      const { roomCode, playerId } = requireSession(socket);
      manager.updateSettings(roomCode, playerId, settings);
      return {};
    }));

    socket.on(SOCKET_EVENTS.RACE_START, withAck(async () => {
      const { roomCode, playerId } = requireSession(socket);
      manager.startRace(roomCode, playerId);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PRACTICE_END, withAck(async () => {
      const { roomCode, playerId } = requireSession(socket);
      manager.endPractice(roomCode, playerId);
      return {};
    }));

    // High-frequency input is validated and rate limited per socket; no acknowledgement round-trip.
    socket.on(SOCKET_EVENTS.RACE_INPUT, (payload) => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) return;
      const now = Date.now();
      if (!socket.data.inputWindow || now - socket.data.inputWindow.start >= 1000) {
        socket.data.inputWindow = { start: now, count: 0 };
      }
      socket.data.inputWindow.count += 1;
      if (socket.data.inputWindow.count > RACE_CONFIG.INPUT_RATE_LIMIT) return;

      const parsed = raceInputSchema.safeParse(payload);
      if (!parsed.success) return;
      manager.updateInput(roomCode, playerId, parsed.data);
    });

    socket.on(SOCKET_EVENTS.DISCONNECT, () => {
      manager.handleDisconnect(socket.id);
    });
  });

  return io;
}
