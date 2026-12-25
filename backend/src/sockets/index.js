import { Server } from "socket.io";
import {
  SOCKET_EVENTS,
  answersPayloadSchema,
  createRoomSchema,
  joinRoomSchema,
  reviewOverrideSchema,
  roomSettingsSchema,
} from "@snow-me-masti/shared";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";
import { logger } from "../utils/logger.js";
import { roomChannel } from "../services/room-manager.js";

export function isOriginAllowed(origin) {
  if (!origin) return true;
  if (origin === env.CLIENT_URL) return true;
  if (env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return true;
  }
  return false;
}

export function initializeSocketServer(httpServer, manager) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isOriginAllowed(origin)),
      credentials: true,
    },
  });

  if (manager) manager.io = io;

  function leaveCurrentSocket(socket) {
    const previousToken = socket.data.sessionToken;
    const previousCode = socket.data.roomCode;
    if (previousToken) {
      manager.leaveBySession(previousToken);
    }
    if (previousCode) {
      socket.leave(roomChannel(previousCode));
    }
    socket.data.sessionToken = null;
    socket.data.playerId = null;
    socket.data.roomCode = null;
  }

  function bindSession(socket, attached) {
    const { room, player, sessionToken } = attached;
    socket.data.sessionToken = sessionToken;
    socket.data.playerId = player.id;
    socket.data.roomCode = room.code;
    socket.join(roomChannel(room.code));
  }

  function withAck(handler) {
    return async (...args) => {
      const ack = typeof args[args.length - 1] === "function" ? args.pop() : null;
      try {
        const result = (await handler(...args)) || {};
        if (ack) ack({ ok: true, ...result });
      } catch (error) {
        let message = "Something went wrong. Please try again.";
        if (error instanceof AppError) message = error.message;
        else if (error?.name === "ZodError") message = error.issues?.[0]?.message || "Invalid input.";
        else logger.error("Socket event failed.", error);

        if (ack) ack({ ok: false, error: message, code: error.code || "ERROR" });
        else socketErrorFallback(args, message);
      }
    };
  }

  function socketErrorFallback(_args, message) {
    logger.error("Unacknowledged socket error.", new Error(message));
  }

  io.on(SOCKET_EVENTS.CONNECTION, (socket) => {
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
      const { name } = createRoomSchema.parse(payload || {});
      leaveCurrentSocket(socket);
      const created = manager.createRoom(name);
      const attached = manager.attachSocket(created.sessionToken, socket.id);
      bindSession(socket, attached);
      const state = manager.serializeRoom(attached.room, attached.player.id);
      manager.broadcast(attached.room);
      return {
        code: attached.room.code,
        playerId: attached.player.id,
        sessionToken: attached.sessionToken,
        state,
      };
    }));

    socket.on(SOCKET_EVENTS.ROOM_JOIN, withAck(async (payload) => {
      const { code, name } = joinRoomSchema.parse(payload || {});
      if (socket.data.roomCode !== code) {
        leaveCurrentSocket(socket);
      }
      const joined = manager.joinRoom(code, name);
      const attached = manager.attachSocket(joined.sessionToken, socket.id);
      bindSession(socket, attached);
      const state = manager.serializeRoom(attached.room, attached.player.id);
      manager.broadcast(attached.room);
      return {
        code: attached.room.code,
        playerId: attached.player.id,
        sessionToken: attached.sessionToken,
        state,
      };
    }));

    socket.on(SOCKET_EVENTS.ROOM_REJOIN, withAck(async (payload) => {
      const sessionToken = String(payload?.sessionToken || "");
      const expectedCode = String(payload?.code || "").trim().toUpperCase();
      const attached = manager.attachSocket(sessionToken, socket.id);
      if (!attached || (expectedCode && attached.room.code !== expectedCode)) {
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
    }));

    socket.on(SOCKET_EVENTS.ROOM_LEAVE, withAck(async () => {
      leaveCurrentSocket(socket);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PLAYER_READY, (payload) => {
      const { roomCode, playerId } = socket.data;
      if (roomCode && playerId) {
        manager.setReady(roomCode, playerId, payload?.ready);
      }
    });

    socket.on(SOCKET_EVENTS.ANSWERS_UPDATE, withAck(async (payload) => {
      const { answers } = answersPayloadSchema.parse(payload || {});
      const { roomCode, playerId } = socket.data;
      if (roomCode && playerId) manager.updateAnswers(roomCode, playerId, answers);
      return {};
    }));

    socket.on(SOCKET_EVENTS.PLAYER_DONE, (payload) => {
      const { roomCode, playerId } = socket.data;
      if (roomCode && playerId) manager.setDone(roomCode, playerId, payload?.done);
    });

    socket.on(SOCKET_EVENTS.GAME_SETTINGS, withAck(async (payload) => {
      const settings = roomSettingsSchema.parse(payload || {});
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new AppError("Join a room first.", 400, "NOT_IN_ROOM");
      manager.updateSettings(roomCode, playerId, settings);
      return {};
    }));

    socket.on(SOCKET_EVENTS.GAME_START, withAck(async () => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new AppError("Join a room first.", 400, "NOT_IN_ROOM");
      manager.startGame(roomCode, playerId);
      return {};
    }));

    socket.on(SOCKET_EVENTS.REVIEW_OVERRIDE, withAck(async (payload) => {
      const parsed = reviewOverrideSchema.parse(payload || {});
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new AppError("Join a room first.", 400, "NOT_IN_ROOM");
      manager.overrideAnswer(roomCode, playerId, {
        targetPlayerId: parsed.playerId,
        categoryIndex: parsed.categoryIndex,
        accepted: parsed.accepted,
      });
      return {};
    }));

    socket.on(SOCKET_EVENTS.GAME_NEXT_ROUND, withAck(async () => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new AppError("Join a room first.", 400, "NOT_IN_ROOM");
      manager.nextRound(roomCode, playerId);
      return {};
    }));

    socket.on(SOCKET_EVENTS.GAME_TO_LOBBY, withAck(async () => {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new AppError("Join a room first.", 400, "NOT_IN_ROOM");
      manager.backToLobby(roomCode, playerId);
      return {};
    }));

    socket.on(SOCKET_EVENTS.DISCONNECT, () => {
      manager.handleDisconnect(socket.id);
    });
  });

  return io;
}
