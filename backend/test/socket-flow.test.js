import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { io as createClientIo } from "socket.io-client";
import { SOCKET_EVENTS } from "@snow-me-masti/shared";
import { createApp } from "../src/app.js";
import { RoomManager } from "../src/services/room-manager.js";
import { initializeSocketServer } from "../src/sockets/index.js";

function emitAck(socket, event, payload, timeoutMs = 4000) {
  return new Promise((resolve) => {
    socket.timeout(timeoutMs).emit(event, payload, (error, response) => {
      if (error) resolve({ ok: false, error: "timeout" });
      else resolve(response || { ok: false, error: "empty response" });
    });
  });
}

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

function newClient(url, options = {}) {
  return createClientIo(url, {
    transports: ["websocket"],
    autoConnect: false,
    reconnection: false,
    ...options,
  });
}

async function connectClient(client) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Client connect timed out")), 4000);
    client.once("connect", () => {
      clearTimeout(timer);
      resolve();
    });
    client.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    client.connect();
  });
}

test("two browsers create, join, race, reconnect, and leave over Socket.IO", async () => {
  const manager = new RoomManager(null, {
    countdownMs: 90,
    raceTimeLimitMs: 10_000,
    finishedRoomTtlMs: 500,
    disconnectGraceMs: 900,
    autoTick: true,
  });
  const app = createApp(manager);
  const server = http.createServer(app);
  const ioServer = initializeSocketServer(server, manager);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}`;

  const host = newClient(url);
  const guest = newClient(url);
  let reconnected = null;

  try {
    await Promise.all([connectClient(host), connectClient(guest)]);

    const created = await emitAck(host, SOCKET_EVENTS.ROOM_CREATE, { name: "Tirth" });
    assert.equal(created.ok, true);
    assert.match(created.code, /^SNOW-\d{4}$/);
    assert.equal(created.code.length, 9);
    assert.equal(created.state.status, "lobby");
    assert.equal(created.state.players.length, 1);
    assert.ok(created.sessionToken);

    const restRoom = await fetch(`${url}/api/rooms/${created.code.toLowerCase()}`);
    assert.equal(restRoom.status, 200);
    const summary = await restRoom.json();
    assert.equal(summary.exists, true);
    assert.equal(summary.room.playerCount, 1);
    assert.equal(summary.room.maxPlayers, 10);
    assert.equal(summary.room.players.length, 1);
    assert.equal(summary.room.players[0].isHost, true);
    assert.equal(summary.room.joinable, true);

    const health = await (await fetch(`${url}/api/health`)).json();
    assert.equal(health.status, "ok");
    assert.equal(health.activeRooms, 1);

    const hostSeesGuest = waitForEvent(
      host,
      SOCKET_EVENTS.ROOM_STATE,
      (state) => state.code === created.code && state.players.length === 2,
    );
    const joined = await emitAck(guest, SOCKET_EVENTS.ROOM_JOIN, {
      code: created.code.toLowerCase(),
      name: "Maya",
    });
    assert.equal(joined.ok, true);
    assert.equal(joined.state.players.length, 2);
    await hostSeesGuest;

    // A failed join attempt must not remove the guest's existing seat.
    const failedJoin = await emitAck(guest, SOCKET_EVENTS.ROOM_JOIN, { code: "SNOW-0000", name: "Maya" });
    assert.equal(failedJoin.ok, false);
    assert.match(failedJoin.error, /Room not found/);
    assert.equal(manager.getRoomSummary(created.code).playerCount, 2);

    // Non-host cannot change settings or start the race.
    const badSettings = await emitAck(guest, SOCKET_EVENTS.ROOM_SETTINGS, { mapId: "frozen-lake-challenge", laps: 1 });
    assert.equal(badSettings.ok, false);
    assert.match(badSettings.error, /Only the host/);
    const badStart = await emitAck(guest, SOCKET_EVENTS.RACE_START, {});
    assert.equal(badStart.ok, false);
    assert.match(badStart.error, /Only the host/);

    const skaterResult = await emitAck(guest, SOCKET_EVENTS.PLAYER_SKATER, { skaterId: "polar-blaze" });
    assert.equal(skaterResult.ok, true);
    const takeover = await emitAck(host, SOCKET_EVENTS.PLAYER_SKATER, { skaterId: "polar-blaze" });
    assert.equal(takeover.ok, false);
    assert.match(takeover.error, /already taken/);

    const settingsResult = await emitAck(host, SOCKET_EVENTS.ROOM_SETTINGS, { mapId: "frozen-lake-challenge", laps: 1 });
    assert.equal(settingsResult.ok, true);

    const notReady = await emitAck(host, SOCKET_EVENTS.RACE_START, {});
    assert.equal(notReady.ok, false);
    assert.match(notReady.error, /ready/);

    const readyResult = await emitAck(guest, SOCKET_EVENTS.PLAYER_READY, { ready: true });
    assert.equal(readyResult.ok, true);

    const countdownSeen = waitForEvent(guest, SOCKET_EVENTS.ROOM_STATE, (state) => state.status === "countdown");
    const racingSeen = waitForEvent(guest, SOCKET_EVENTS.ROOM_STATE, (state) => state.status === "racing");
    const started = await emitAck(host, SOCKET_EVENTS.RACE_START, {});
    assert.equal(started.ok, true);

    const countdown = await countdownSeen;
    assert.equal(countdown.mapId, "frozen-lake-challenge");
    assert.equal(countdown.laps, 1);
    assert.ok(countdown.players.every((player) => Number.isFinite(player.x) && Number.isFinite(player.z)));
    assert.equal(countdown.players.find((player) => player.id === joined.playerId).skaterId, "polar-blaze");

    const racing = await racingSeen;
    assert.equal(racing.status, "racing");
    assert.equal(racing.raceElapsedMs >= 0, true);

    const movingSeen = waitForEvent(
      guest,
      SOCKET_EVENTS.ROOM_STATE,
      (state) => state.status === "racing"
        && (state.players.find((player) => player.id === joined.playerId)?.speed ?? 0) > 3,
      3000,
    );
    guest.emit(SOCKET_EVENTS.RACE_INPUT, { seq: 1, throttle: 1, steer: 0.1, drift: false });
    const moving = await movingSeen;
    const movingGuest = moving.players.find((player) => player.id === joined.playerId);
    assert.ok(movingGuest.speed > 3, "server-authoritative physics advances the racer");
    assert.equal(typeof movingGuest.position, "number");

    // Reconnect with the saved session token and restore the seat mid-race.
    guest.disconnect();
    reconnected = newClient(url, { auth: { sessionToken: joined.sessionToken } });
    const rejoinedState = waitForEvent(
      reconnected,
      SOCKET_EVENTS.ROOM_STATE,
      (state) => state.code === created.code
        && state.players.some((player) => player.id === joined.playerId && player.connected),
    );
    await connectClient(reconnected);
    const restored = await rejoinedState;
    assert.equal(restored.status === "racing" || restored.status === "countdown", true);
    assert.equal(manager.getRoomSummary(created.code).playerCount, 2);

    const hostSeesLeave = waitForEvent(
      host,
      SOCKET_EVENTS.ROOM_STATE,
      (state) => state.code === created.code && state.players.length === 1,
    );
    const leave = await emitAck(reconnected, SOCKET_EVENTS.ROOM_LEAVE, {});
    assert.equal(leave.ok, true);
    await hostSeesLeave;

    await emitAck(host, SOCKET_EVENTS.ROOM_LEAVE, {});
    const gone = await fetch(`${url}/api/rooms/${created.code}`);
    assert.equal(gone.status, 404);
    assert.equal(manager.rooms.size, 0);
    assert.equal(manager.sessions.size, 0);
  } finally {
    host.disconnect();
    guest.disconnect();
    reconnected?.disconnect();
    ioServer.close();
    manager.dispose();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("a completed race broadcasts results and is then removed from memory", async () => {
  const manager = new RoomManager(null, {
    countdownMs: 30,
    raceTimeLimitMs: 140,
    finishedRoomTtlMs: 110,
    autoTick: true,
  });
  const app = createApp(manager);
  const server = http.createServer(app);
  const ioServer = initializeSocketServer(server, manager);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const client = newClient(url);

  try {
    await connectClient(client);
    const created = await emitAck(client, SOCKET_EVENTS.ROOM_CREATE, { name: "Solo" });
    assert.equal(created.ok, true);
    assert.ok(manager.rooms.has(created.code));

    const finishedSeen = waitForEvent(client, SOCKET_EVENTS.ROOM_STATE, (state) => state.status === "finished", 3000);
    const closedSeen = waitForEvent(client, SOCKET_EVENTS.ROOM_CLOSED, (payload) => payload.code === created.code, 3000);
    const started = await emitAck(client, SOCKET_EVENTS.RACE_START, {});
    assert.equal(started.ok, true);

    const finished = await finishedSeen;
    assert.equal(finished.results.length, 1);
    assert.equal(finished.results[0].dnf, true, "no input means the racer does not finish before timeout");
    assert.ok(finished.resultsClosesAt > finished.serverNow);

    const closed = await closedSeen;
    assert.equal(closed.reason, "completed");
    assert.match(closed.message, /cleared from memory/);
    assert.equal(manager.rooms.size, 0);
    assert.equal(manager.sessions.size, 0);
    assert.equal(manager.getStats().activeRooms, 0);

    const restRoom = await fetch(`${url}/api/rooms/${created.code}`);
    assert.equal(restRoom.status, 404);
  } finally {
    client.disconnect();
    ioServer.close();
    manager.dispose();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("host kick notifies the removed racer and duplicate player names are rejected", async () => {
  const manager = new RoomManager(null, { autoTick: true, countdownMs: 90 });
  const app = createApp(manager);
  const server = http.createServer(app);
  const ioServer = initializeSocketServer(server, manager);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const host = newClient(url);
  const guest = newClient(url);

  try {
    await Promise.all([connectClient(host), connectClient(guest)]);

    const invalidName = await emitAck(host, SOCKET_EVENTS.ROOM_CREATE, { name: "ab" });
    assert.equal(invalidName.ok, false);
    assert.match(invalidName.error, /at least 3/);

    const invalidChars = await emitAck(host, SOCKET_EVENTS.ROOM_CREATE, { name: "Bad Name!" });
    assert.equal(invalidChars.ok, false);
    assert.match(invalidChars.error, /letters, numbers and underscores/);

    const created = await emitAck(host, SOCKET_EVENTS.ROOM_CREATE, { name: "Host_1" });
    assert.equal(created.ok, true);

    const duplicate = await emitAck(guest, SOCKET_EVENTS.ROOM_JOIN, { code: created.code, name: "host_1" });
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.code, "NAME_TAKEN");

    const joined = await emitAck(guest, SOCKET_EVENTS.ROOM_JOIN, { code: created.code, name: "Guest_2" });
    assert.equal(joined.ok, true);

    const guestKick = await emitAck(guest, SOCKET_EVENTS.PLAYER_KICK, { playerId: joined.playerId });
    assert.equal(guestKick.ok, false);
    assert.equal(guestKick.code, "HOST_ONLY");

    const kickedSeen = waitForEvent(guest, SOCKET_EVENTS.PLAYER_KICKED, (payload) => payload.code === created.code);
    const kicked = await emitAck(host, SOCKET_EVENTS.PLAYER_KICK, { playerId: joined.playerId });
    assert.equal(kicked.ok, true);
    const notice = await kickedSeen;
    assert.equal(notice.reason, "kicked");
    assert.equal(manager.getRoomSummary(created.code).players.length, 1);
    assert.equal(manager.getRoomSummary(created.code).players[0].isHost, true);

    const invalidJoin = await emitAck(guest, SOCKET_EVENTS.ROOM_JOIN, { code: "not-a-code", name: "Guest_2" });
    assert.equal(invalidJoin.ok, false);
    assert.equal(invalidJoin.code, "INVALID_INPUT");
  } finally {
    host.disconnect();
    guest.disconnect();
    ioServer.close();
    manager.dispose();
    await new Promise((resolve) => server.close(resolve));
  }
});
