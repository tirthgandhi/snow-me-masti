import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SOCKET_EVENTS } from "@snow-me-masti/shared";
import { emitWithAck, getSocket } from "../socket/client.js";
import { useToast } from "../hooks/useToast.js";
import { useGameStore } from "../store/useGameStore.js";
import { RoomContext } from "./room-context.js";

const SESSION_KEY = "snowmasti:room-session:v1";
export const PLAYER_NAME_KEY = "snowmasti:racer-name";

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
    // sessionStorage unavailable — the in-memory session still works.
  }
}

function readStoredName() {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY) || "";
  } catch {
    return "";
  }
}

function rememberName(name) {
  try {
    if (name) window.localStorage.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // ignore storage errors
  }
}

export function RoomProvider({ children }) {
  const navigate = useNavigate();
  const { notify } = useToast();

  const [room, setRoom] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [socketReady, setSocketReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closureNotice, setClosureNotice] = useState(null);

  const roomCodeRef = useRef(null);
  const playerIdRef = useRef(null);
  const clockOffsetRef = useRef(0);
  const refreshedAccountForRef = useRef(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const rememberStoredName = useCallback((name) => {
    if (name) rememberName(name);
  }, []);

  const clearLocalSession = useCallback(() => {
    writeStoredSession(null);
    roomCodeRef.current = null;
    playerIdRef.current = null;
    clockOffsetRef.current = 0;
    setRoom(null);
    setPlayerId(null);
  }, []);

  const applyRoomState = useCallback((state, viewerPlayerId) => {
    if (!state) return;
    clockOffsetRef.current = (Number(state.serverNow) || Date.now()) - Date.now();
    setRoom({ ...state, myPlayerId: viewerPlayerId });
  }, []);

  const applySessionPayload = useCallback((result, fallbackName = "") => {
    const player = result.state?.players?.find((entry) => entry.id === result.playerId);
    const session = {
      code: result.code,
      playerId: result.playerId,
      sessionToken: result.sessionToken,
      name: player?.name || fallbackName,
    };
    writeStoredSession(session);
    rememberStoredName(fallbackName || player?.name || "");
    roomCodeRef.current = result.code;
    playerIdRef.current = result.playerId;
    refreshedAccountForRef.current = null;
    setPlayerId(result.playerId);
    setClosureNotice(null);
    applyRoomState(result.state, result.playerId);
  }, [applyRoomState, rememberStoredName]);

  const clearClosureNotice = useCallback(() => setClosureNotice(null), []);

  useEffect(() => {
    const socket = getSocket();

    const handleConnect = () => {
      setSocketReady(true);
      const saved = readStoredSession();
      if (!saved?.sessionToken || !saved?.code) return;

      emitWithAck(SOCKET_EVENTS.ROOM_REJOIN, { sessionToken: saved.sessionToken, code: saved.code })
        .then((result) => {
          if (result.ok) {
            applySessionPayload(result);
            return;
          }
          if (result.code !== "SESSION_EXPIRED" && result.code !== "ROOM_NOT_FOUND") return;

          if (roomCodeRef.current === saved.code) {
            clearLocalSession();
            const message = `Room ${saved.code} has closed and was cleared from memory.`;
            setClosureNotice({ code: saved.code, message, reason: "closed" });
            notify(message, "info");
            if (window.location.pathname.startsWith("/room/")) {
              navigateRef.current("/", { replace: true });
            }
          } else {
            writeStoredSession(null);
          }
        });
    };

    const handleDisconnect = () => setSocketReady(false);

    const handleRoomState = (state) => {
      if (!state || state.code !== roomCodeRef.current) return;
      applyRoomState(state, playerIdRef.current);
    };

    const handleRoomClosed = (payload) => {
      if (!payload?.code || payload.code !== roomCodeRef.current) return;
      clearLocalSession();
      const message = payload.message || `Room ${payload.code} was closed.`;
      setClosureNotice({ code: payload.code, message, reason: payload.reason });
      notify(message, "info");
      if (window.location.pathname.startsWith("/room/")) {
        navigateRef.current("/", { replace: true });
      }
    };

    const handleKicked = (payload) => {
      if (!payload?.code || payload.code !== roomCodeRef.current) return;
      clearLocalSession();
      const message = payload.message || `You were removed from room ${payload.code} by the host.`;
      setClosureNotice({ code: payload.code, message, reason: "kicked" });
      notify(message, "info");
      if (window.location.pathname.startsWith("/room/")) {
        navigateRef.current("/", { replace: true });
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
    socket.on(SOCKET_EVENTS.ROOM_CLOSED, handleRoomClosed);
    socket.on(SOCKET_EVENTS.PLAYER_KICKED, handleKicked);

    if (socket.connected) handleConnect();
    else socket.connect();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off(SOCKET_EVENTS.ROOM_STATE, handleRoomState);
      socket.off(SOCKET_EVENTS.ROOM_CLOSED, handleRoomClosed);
      socket.off(SOCKET_EVENTS.PLAYER_KICKED, handleKicked);
    };
  }, [applyRoomState, applySessionPayload, clearLocalSession, notify]);

  // Ranked races are persisted server-side when they finish. Pull the updated
  // XP, coins, level, stats and achievements once the results screen opens.
  useEffect(() => {
    if (room?.status !== "finished") return;
    if (refreshedAccountForRef.current === room.code) return;
    refreshedAccountForRef.current = room.code;
    const store = useGameStore.getState();
    if (store.token) store.refreshAccount();
  }, [room?.status, room?.code]);

  const createRoom = useCallback(async (name, options = {}) => {
    setBusy(true);
    try {
      const payload = { name };
      for (const key of ["mode", "mapId", "laps", "skaterId", "sledId"]) {
        if (options[key] !== undefined) payload[key] = options[key];
      }
      const result = await emitWithAck(SOCKET_EVENTS.ROOM_CREATE, payload);
      if (!result.ok) {
        const error = new Error(result.error || "Could not create the room. Please try again.");
        error.code = result.code || "CREATE_FAILED";
        throw error;
      }
      applySessionPayload(result, String(name || "").trim());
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
      if (!result.ok) {
        const error = new Error(result.error || "Could not join that room.");
        error.code = result.code || "JOIN_FAILED";
        throw error;
      }
      applySessionPayload(result, String(name || "").trim());
      return result.code;
    } finally {
      setBusy(false);
    }
  }, [applySessionPayload]);

  const rejoinRoom = useCallback(async (code) => {
    const normalized = String(code || "").trim().toUpperCase();
    const saved = readStoredSession();
    if (!saved?.sessionToken || saved.code !== normalized) {
      return { ok: false, reason: "NO_SESSION" };
    }

    const socket = getSocket();
    if (!socket.connected) {
      await new Promise((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          socket.off("connect", done);
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(done, 3500);
        socket.once("connect", done);
        socket.connect();
      });
    }
    if (!socket.connected) return { ok: false, reason: "NETWORK" };

    const result = await emitWithAck(SOCKET_EVENTS.ROOM_REJOIN, {
      sessionToken: saved.sessionToken,
      code: normalized,
    });
    if (!result.ok) {
      if (result.code === "SESSION_EXPIRED" || result.code === "ROOM_NOT_FOUND") {
        writeStoredSession(null);
      }
      return { ok: false, reason: result.code || "ERROR", message: result.error };
    }
    applySessionPayload(result);
    return { ok: true };
  }, [applySessionPayload]);

  const leaveRoom = useCallback(() => {
    clearLocalSession();
    emitWithAck(SOCKET_EVENTS.ROOM_LEAVE, {});
  }, [clearLocalSession]);

  const toggleReady = useCallback(async () => {
    if (!room || !playerId) return false;
    const me = room.players.find((player) => player.id === playerId);
    const result = await emitWithAck(SOCKET_EVENTS.PLAYER_READY, { ready: !me?.ready });
    if (!result.ok) notify(result.error || "Could not update ready status.", "error");
    return result.ok;
  }, [room, playerId, notify]);

  const selectSkater = useCallback(async (skaterId) => {
    const result = await emitWithAck(SOCKET_EVENTS.PLAYER_SKATER, { skaterId });
    if (!result.ok) notify(result.error || "Could not pick that skater.", "error");
    return result.ok;
  }, [notify]);

  const selectSled = useCallback(async (sledId) => {
    const result = await emitWithAck(SOCKET_EVENTS.PLAYER_SLED, { sledId });
    if (!result.ok) notify(result.error || "Could not pick that sled.", "error");
    return result.ok;
  }, [notify]);

  const updateSettings = useCallback(async (settings) => {
    const result = await emitWithAck(SOCKET_EVENTS.ROOM_SETTINGS, settings);
    if (!result.ok) notify(result.error || "Could not update the trail.", "error");
    return result.ok;
  }, [notify]);

  const startRace = useCallback(async () => {
    const result = await emitWithAck(SOCKET_EVENTS.RACE_START, {});
    if (!result.ok) notify(result.error || "Could not start the race.", "error");
    return result.ok;
  }, [notify]);

  const endPractice = useCallback(async () => {
    const result = await emitWithAck(SOCKET_EVENTS.PRACTICE_END, {});
    if (!result.ok) notify(result.error || "Could not end practice.", "error");
    return result.ok;
  }, [notify]);

  /** Host-only: remove another racer from the lobby (server enforces HOST_ONLY). */
  const kickPlayer = useCallback(async (targetPlayerId) => {
    const result = await emitWithAck(SOCKET_EVENTS.PLAYER_KICK, { playerId: targetPlayerId });
    if (!result.ok) notify(result.error || "Could not remove that player.", "error");
    return result.ok;
  }, [notify]);

  // Predictor supplies the monotonically increasing `seq`; the socket just
  // forwards the compact input frame without waiting for an acknowledgement.
  const sendInput = useCallback((input) => {
    const socket = getSocket();
    if (!socket.connected) return;
    socket.volatile.emit(SOCKET_EVENTS.RACE_INPUT, {
      seq: Math.max(0, Math.trunc(Number(input?.seq) || 0)),
      throttle: Math.max(-1, Math.min(1, Number(input?.throttle) || 0)),
      steer: Math.max(-1, Math.min(1, Number(input?.steer) || 0)),
      drift: Boolean(input?.drift),
      jump: Boolean(input?.jump),
    });
  }, []);

  const getServerNow = useCallback(() => Date.now() + clockOffsetRef.current, []);

  const myPlayer = room?.players?.find((player) => player.id === playerId) || null;

  const value = useMemo(() => ({
    room,
    playerId,
    myPlayer,
    socketReady,
    busy,
    closureNotice,
    clearClosureNotice,
    storedName: readStoredName,
    createRoom,
    joinRoom,
    rejoinRoom,
    leaveRoom,
    toggleReady,
    selectSkater,
    selectSled,
    updateSettings,
    startRace,
    endPractice,
    kickPlayer,
    sendInput,
    getServerNow,
  }), [
    room, playerId, myPlayer, socketReady, busy, closureNotice, clearClosureNotice,
    createRoom, joinRoom, rejoinRoom, leaveRoom, toggleReady, selectSkater,
    selectSled, updateSettings, startRace, endPractice, kickPlayer, sendInput, getServerNow,
  ]);

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}
