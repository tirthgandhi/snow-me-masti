import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useRoom } from "../../hooks/useRoom.js";
import { useToast } from "../../hooks/useToast.js";
import { useGameStore } from "../../store/useGameStore.js";

/**
 * Shared "get me into a race" workflow for every menu and landing screen:
 * validates the racer name, merges local skater/sled choices, calls the room
 * socket and routes to /room/:code on success.
 */
export function useRaceLauncher() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { createRoom, joinRoom, busy } = useRoom();
  const account = useGameStore((state) => state.account);
  const guestName = useGameStore((state) => state.guestName);
  const setGuestName = useGameStore((state) => state.setGuestName);
  const skaterId = useGameStore((state) => state.skaterId);
  const sledId = useGameStore((state) => state.sledId);
  const [submitting, setSubmitting] = useState(false);

  const isAccount = Boolean(account?.profile?.displayName);
  const racerName = String(account?.profile?.displayName || guestName || "").trim();
  const needsName = !racerName;

  const missingName = useCallback(() => {
    notify("Enter your player name first — that's how friends see you on the grid.", "error");
    return { ok: false, error: "Enter your player name first.", errorCode: "NAME_REQUIRED" };
  }, [notify]);

  const runDetailed = useCallback(async (action) => {
    if (submitting || busy) {
      return { ok: false, error: "Hold on — another room action is still finishing.", errorCode: "BUSY" };
    }
    setSubmitting(true);
    try {
      const code = await action();
      if (!code) return { ok: false, error: "That action did not return a room.", errorCode: "FAILED" };
      navigate(`/room/${code}`);
      return { ok: true, code };
    } catch (error) {
      const message = error?.message || "Could not start the race. Please try again.";
      notify(message, "error");
      return { ok: false, error: message, errorCode: error?.code || "FAILED" };
    } finally {
      setSubmitting(false);
    }
  }, [submitting, busy, navigate, notify]);

  const run = useCallback(async (action) => {
    const result = await runDetailed(action);
    return result.ok ? result.code : null;
  }, [runDetailed]);

  const startSolo = useCallback((mode, { mapId, laps } = {}) => {
    if (!racerName) {
      missingName();
      return Promise.resolve(null);
    }
    const options = { mode, skaterId, sledId };
    if (mapId) options.mapId = mapId;
    if (laps) options.laps = laps;
    return run(() => createRoom(racerName, options));
  }, [racerName, missingName, skaterId, sledId, run, createRoom]);

  const hostRoomDetailed = useCallback(({ mode = "private", mapId, laps } = {}) => {
    if (!racerName) return Promise.resolve(missingName());
    const options = { mode, skaterId, sledId };
    if (mapId) options.mapId = mapId;
    if (laps) options.laps = laps;
    return runDetailed(() => createRoom(racerName, options));
  }, [racerName, missingName, skaterId, sledId, runDetailed, createRoom]);

  const hostRoom = useCallback(async (options = {}) => {
    const result = await hostRoomDetailed(options);
    return result.ok ? result.code : null;
  }, [hostRoomDetailed]);

  const joinByCodeDetailed = useCallback((code) => {
    if (!racerName) return Promise.resolve(missingName());
    return runDetailed(() => joinRoom(code, racerName));
  }, [racerName, missingName, runDetailed, joinRoom]);

  const joinByCode = useCallback(async (code) => {
    const result = await joinByCodeDetailed(code);
    return result.ok ? result.code : null;
  }, [joinByCodeDetailed]);

  return useMemo(() => ({
    racerName,
    isAccount,
    needsName,
    guestName,
    setGuestName,
    skaterId,
    sledId,
    submitting: submitting || busy,
    startSolo,
    hostRoom,
    hostRoomDetailed,
    joinByCode,
    joinByCodeDetailed,
  }), [
    racerName, isAccount, needsName, guestName, setGuestName, skaterId, sledId,
    submitting, busy, startSolo, hostRoom, hostRoomDetailed, joinByCode, joinByCodeDetailed,
  ]);
}
