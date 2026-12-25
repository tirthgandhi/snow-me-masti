import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { io as createClient } from "socket.io-client";
import { createApp } from "../src/app.js";
import { RoomManager } from "../src/services/room-manager.js";
import { initializeSocketServer } from "../src/sockets/index.js";
import { SOCKET_EVENTS } from "@snow-me-masti/shared";

function emitAck(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    const handler = (payload) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    };
    socket.on(event, handler);
  });
}

test("two browser clients create and join via 5-character code and play over Socket.IO", async () => {
  const manager = new RoomManager(null, { rollingDurationMs: 60 });
  const app = createApp(manager);
  const server = http.createServer(app);
  const ioServer = initializeSocketServer(server, manager);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}`;

  const c1 = createClient(url, { transports: ["websocket"] });
  const c2 = createClient(url, { transports: ["websocket"] });

  try {
    await Promise.all([
      new Promise((resolve) => c1.once("connect", resolve)),
      new Promise((resolve) => c2.once("connect", resolve)),
    ]);

    const created = await emitAck(c1, SOCKET_EVENTS.ROOM_CREATE, { name: "Tirth" });
    assert.equal(created.ok, true);
    assert.equal(created.code.length, 5);
    assert.ok(created.sessionToken);

    // Room exists check over REST
    const restRes = await fetch(`${url}/api/rooms/${created.code.toLowerCase()}`);
    assert.equal(restRes.status, 200);
    const restBody = await restRes.json();
    assert.equal(restBody.room.code, created.code);

    const seenByHost = waitForEvent(
      c1,
      SOCKET_EVENTS.ROOM_STATE,
      (s) => s.players.length === 2,
    );

    const joined = await emitAck(c2, SOCKET_EVENTS.ROOM_JOIN, { code: created.code.toLowerCase(), name: "Maya" });
    assert.equal(joined.ok, true);
    assert.equal(joined.state.players.length, 2);
    const hostState = await seenByHost;
    assert.equal(hostState.players[1].name, "Maya");

    // Non-host cannot change settings or start game
    const badSettings = await emitAck(c2, SOCKET_EVENTS.GAME_SETTINGS, { rounds: 1, durationSec: 60 });
    assert.equal(badSettings.ok, false);

    const c2Playing = waitForEvent(c2, SOCKET_EVENTS.ROOM_STATE, (s) => s.status === "playing");
    const started = await emitAck(c1, SOCKET_EVENTS.GAME_START, {});
    assert.equal(started.ok, true);
    const playingState = await c2Playing;
    assert.equal(playingState.letter.length, 1);
    assert.equal(playingState.categories.length, 12);

    // Answers update and done flow to review
    const letter = playingState.letter;
    const reviewSeen = waitForEvent(c2, SOCKET_EVENTS.ROOM_STATE, (s) => s.status === "review");
    c1.emit(SOCKET_EVENTS.ANSWERS_UPDATE, { answers: [`${letter}ngel`, ...Array(11).fill("")] });
    c2.emit(SOCKET_EVENTS.ANSWERS_UPDATE, { answers: [`${letter}nt`, ...Array(11).fill("")] });
    await new Promise((resolve) => setTimeout(resolve, 60));
    c1.emit(SOCKET_EVENTS.PLAYER_DONE, { done: true });
    c2.emit(SOCKET_EVENTS.PLAYER_DONE, { done: true });

    const reviewState = await reviewSeen;
    assert.equal(reviewState.reviewCategories.length, 12);
    assert.equal(reviewState.reviewCategories[0].entries.filter((e) => e.accepted).length, 2);

    // Rejoin restores session after disconnect
    c2.disconnect();
    const c3 = createClient(url, { transports: ["websocket"], auth: { sessionToken: joined.sessionToken } });
    const rejoinedState = await waitForEvent(c3, SOCKET_EVENTS.ROOM_STATE, (s) => s.code === created.code);
    assert.ok(rejoinedState.players.some((p) => p.id === joined.playerId && p.connected));
    c3.disconnect();
  } finally {
    c1.disconnect();
    c2.disconnect();
    ioServer.close();
    manager.dispose();
    await new Promise((resolve) => server.close(resolve));
  }
});
