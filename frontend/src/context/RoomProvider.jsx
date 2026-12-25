import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SOCKET_EVENTS } from "@snow-me-masti/shared";
import { emitWithAck, getSocket } from "../socket/client.js";
import { useToast } from "../hooks/useToast.js";
import { RoomContext } from "./room-context.js";

const SESSION_KEY = "scatter:room-session:v1";
export const PLAYER_NAME_KEY = "scatter:player-name";

function readStoredSession() {
  try {
    return JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function writeStoredSession(session) {
  try {
    if (session) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // sessionStorage unavailable (private mode) — in-memory session still works.
  }
}

export function RoomProvider({ children }) {
  const { notify } = useToast();
  const [room, setRoom] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [socketReady, setSocketReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const roomCodeRef = useRef(null);
  const playerIdRef = useRef(null);
  const answersBufferRef = useRef(null);
  const answersTimerRef = useRef(null);

  const rememberSession = useCallback((code, name) => {
    try {
      window.localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // ignore storage errors
    }
  }, []);

  const applySessionPayload = useCallback((result, fallbackName = "") => {
    const player = result.state?.players?.find((p) => p.id === result.playerId);
    const session = {
      code: result.code,
      playerId: result.playerId,
      sessionToken: result.sessionToken,
      name: player?.name || fallbackName,
    };
    writeStoredSession(session);
    rememberSession(fallbackName || player?.name || "");
    roomCodeRef.current = result.code;
    playerIdRef.current = result.playerId;
    setPlayerId(result.playerId);
    setRoom({ ...result.state, myPlayerId: result.playerId });
  }, [rememberSession]);

  useEffect(() => {
    const socket = getSocket();

    const handleConnect = () => {
      setSocketReady(true);
      const saved = readStoredSession();
      if (saved?.sessionToken && saved?.code) {
        emitWithAck(SOCKET_EVENTS.ROOM_REJOIN, { sessionToken: saved.sessionToken, code: saved.code })
          .then((res) => {
            if (res.ok) {
              applySessionPayload(res);
            }
          });
      }
    };

    const handleDisconnect = () => setSocketReady(false);

    const handleRoomState = (state) => {
      if (!state || state.code !== roomCodeRef.current) return;
      setRoom({ ...state, myPlayerId: playerIdRef.current });
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on(SOCKET_EVENTS.ROOM_STATE, handleRoomState);

    if (socket.connected) {
      handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
    };
  }, [applySessionPayload]);

  useEffect(() => () => {
    window.clearTimeout(answersTimerRef.current);
  }, []);

  const createRoom = useCallback(async (name) => {
    setBusy(true);
    try {
      const result = await emitWithAck(SOCKET_EVENTS.ROOM_CREATE, { name });
      if (!result.ok) throw new Error(result.error || "Could not create room.");
      applySessionPayload(result, name.trim());
      return result.code;
    } finally {
      setBusy(false);
    }
  }, [applySessionPayload]);

  const joinRoom = useCallback(async (code, name) => {
    setBusy(true);
    try {
      const normalized = String(code || "").trim().toUpperCase();
      const result = await emitWithAck(SOCKET_EVENTS.ROOM_JOIN, { code: normalized, name });
      if (!result.ok) throw new Error(result.error || "Could not join room.");
      applySessionPayload(result, name.trim());
      return result.code;
    } finally {
      setBusy(false);
    }
  }, [applySessionPayload]);

  const rejoinRoom = useCallback(async (code) => {
    const normalized = String(code || "").trim().toUpperCase();
    const saved = readStoredSession();
    if (!saved?.sessionToken || saved.code !== normalized) return false;

    const socket = getSocket();
    if (!socket.connected) {
      await new Promise((resolve) => {
        const done = () => {
          socket.off("connect", done);
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(done, 3500);
        socket.once("connect", done);
        socket.connect();
      });
    }
    if (!socket.connected) return false;

    const result = await emitWithAck(SOCKET_EVENTS.ROOM_REJOIN, {
      sessionToken: saved.sessionToken,
      code: normalized,
    });
    if (!result.ok) {
      if (result.code === "SESSION_EXPIRED" || result.code === "ROOM_NOT_FOUND") {
        writeStoredSession(null);
      }
      return false;
    }
    applySessionPayload(result);
    return true;
  }, [applySessionPayload]);

  const leaveRoom = useCallback(() => {
    window.clearTimeout(answersTimerRef.current);
    answersBufferRef.current = null;
    emitWithAck(SOCKET_EVENTS.ROOM_LEAVE, {});
    writeStoredSession(null);
    roomCodeRef.current = null;
    playerIdRef.current = null;
    setRoom(null);
    setPlayerId(null);
  }, []);

  const toggleReady = useCallback(() => {
    if (!room || !playerId) return;
    const me = room.players.find((p) => p.id === playerId);
    getSocket().emit(SOCKET_EVENTS.PLAYER_READY, { ready: !me?.ready });
  }, [room, playerId]);

  const updateSettings = useCallback(async (settings) => {
    const res = await emitWithAck(SOCKET_EVENTS.GAME_SETTINGS, settings);
    if (!res.ok) notify(res.error, "error");
    return res.ok;
  }, [notify]);

  const startGame = useCallback(async () => {
    const res = await emitWithAck(SOCKET_EVENTS.GAME_START, {});
    if (!res.ok) notify(res.error, "error");
    return res.ok;
  }, [notify]);

  const sendAnswers = useCallback((answers, immediate = false) => {
    answersBufferRef.current = answers;
    window.clearTimeout(answersTimerRef.current);
    if (immediate) {
      emitWithAck(SOCKET_EVENTS.ANSWERS_UPDATE, { answers });
    } else {
      answersTimerRef.current = window.setTimeout(() => {
        const latest = answersBufferRef.current;
        if (latest) emitWithAck(SOCKET_EVENTS.ANSWERS_UPDATE, { answers: latest });
      }, 400);
    }
  }, []);

  const setDone = useCallback((done, currentAnswers) => {
    window.clearTimeout(answersTimerRef.current);
    if (Array.isArray(currentAnswers)) {
      emitWithAck(SOCKET_EVENTS.ANSWERS_UPDATE, { answers: currentAnswers });
    }
    getSocket().emit(SOCKET_EVENTS.PLAYER_DONE, { done });
  }, []);

  const overrideAnswer = useCallback((targetPlayerId, categoryIndex, accepted) => {
    emitWithAck(SOCKET_EVENTS.REVIEW_OVERRIDE, { playerId: targetPlayerId, categoryIndex, accepted });
  }, []);

  const nextRound = useCallback(async () => {
    const res = await emitWithAck(SOCKET_EVENTS.GAME_NEXT_ROUND, {});
    if (!res.ok) notify(res.error, "error");
    return res.ok;
  }, [notify]);

  const backToLobby = useCallback(async () => {
    const res = await emitWithAck(SOCKET_EVENTS.GAME_TO_LOBBY, {});
    if (!res.ok) notify(res.error, "error");
    return res.ok;
  }, [notify]);

  const value = useMemo(() => {
    const myPlayer = room?.players?.find((p) => p.id === playerId) || null;
    return {
      room,
      playerId,
      myPlayer,
      socketReady,
      busy,
      createRoom,
      joinRoom,
      rejoinRoom,
      leaveRoom,
      toggleReady,
      updateSettings,
      startGame,
      sendAnswers,
      setDone,
      overrideAnswer,
      nextRound,
      backToLobby,
    };
  }, [
    room, playerId, socketReady, busy, createRoom, joinRoom, rejoinRoom, leaveRoom,
    toggleReady, updateSettings, startGame, sendAnswers, setDone, overrideAnswer, nextRound, backToLobby,
  ]);

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}
