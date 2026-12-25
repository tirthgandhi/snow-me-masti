import test from "node:test";
import assert from "node:assert/strict";
import { SCATTER_CONFIG } from "@snow-me-masti/shared";
import { RoomManager } from "../src/services/room-manager.js";

function createManager(options = {}) {
  const events = [];
  const io = {
    to: (channel) => ({
      emit: (event, payload) => events.push({ channel, event, payload }),
    }),
  };
  const manager = new RoomManager(io, options);
  return { manager, events };
}

test("create, join, queue seats, and host permissions work", () => {
  const { manager } = createManager();
  try {
    const { room, player: host } = manager.createRoom("Tirth");
    assert.equal(room.code.length, 5);
    assert.equal(room.hostId, host.id);

    const { player: guest } = manager.joinRoom(room.code.toLowerCase(), "tirth");
    assert.notEqual(guest.name, host.name, "duplicate names get a suffix");
    assert.equal(guest.seatNumber, 2);

    assert.throws(() => manager.joinRoom("ZZZZZ", "Nobody"), /Room not found/);
    assert.throws(
      () => manager.updateSettings(room.code, guest.id, { rounds: 1, durationSec: 60 }),
      /Only the host/,
    );
    assert.throws(
      () => manager.startGame(room.code, guest.id),
      /Only the host/,
    );

    manager.updateSettings(room.code, host.id, { rounds: 1, durationSec: 60 });
    assert.equal(room.settings.rounds, 1);

    manager.leaveBySession(manager.sessions.size ? [...manager.sessions.entries()].find(([, s]) => s.playerId === host.id)[0] : "");
    assert.equal(room.players.has(host.id), false);
    assert.equal(room.hostId, guest.id, "host migrates when host leaves");
  } finally {
    manager.dispose();
  }
});

test("room capacity is limited to 12 players", () => {
  const { manager } = createManager();
  try {
    const { room } = manager.createRoom("Host");
    for (let i = 0; i < SCATTER_CONFIG.MAX_PLAYERS - 1; i += 1) {
      manager.joinRoom(room.code, `Player ${i}`);
    }
    assert.equal(room.players.size, SCATTER_CONFIG.MAX_PLAYERS);
    assert.throws(() => manager.joinRoom(room.code, "Extra"), /room is full/);
  } finally {
    manager.dispose();
  }
});

test("full round lifecycle: rolling -> playing -> early done -> review -> finished -> lobby", async () => {
  const { manager } = createManager({ rollingDurationMs: 20 });
  try {
    const { room, player: host, sessionToken: hostToken } = manager.createRoom("Host");
    const { player: guest } = manager.joinRoom(room.code, "Guest");

    manager.updateSettings(room.code, host.id, { rounds: 1, durationSec: 60 });
    manager.startGame(room.code, host.id);
    assert.equal(room.status, "rolling");

    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(room.status, "playing");
    assert.equal(room.categories.length, 12);
    assert.ok(SCATTER_CONFIG.DIE_LETTERS.includes(room.letter));

    const letter = room.letter;
    manager.updateAnswers(room.code, host.id, [`${letter}pple`, ...Array(11).fill("")]);
    manager.updateAnswers(room.code, guest.id, [`${letter}pricot`, ...Array(11).fill("")]);

    manager.setDone(room.code, host.id, true);
    assert.equal(room.status, "playing", "waits until all connected players are done");
    manager.setDone(room.code, guest.id, true);
    assert.equal(room.status, "review", "ends early when everyone is done");

    const state = manager.serializeRoom(room, host.id);
    assert.equal(state.reviewCategories[0].title.length > 0, true);
    assert.equal(state.players.find((p) => p.id === host.id).totalScore, 1);
    assert.equal(state.players.find((p) => p.id === guest.id).totalScore, 1);

    // Host overrides guest's answer to rejected -> live score recalculates.
    manager.overrideAnswer(room.code, host.id, { targetPlayerId: guest.id, categoryIndex: 0, accepted: false });
    const afterOverride = manager.serializeRoom(room, host.id);
    assert.equal(afterOverride.players.find((p) => p.id === guest.id).totalScore, 0);

    manager.nextRound(room.code, host.id);
    assert.equal(room.status, "finished");
    assert.equal(room.players.get(host.id).score, 1);
    assert.equal(room.players.get(guest.id).score, 0);

    manager.backToLobby(room.code, host.id);
    assert.equal(room.status, "lobby");
    assert.equal(room.players.get(host.id).score, 0);
    assert.equal(manager.rooms.size, 1);

    manager.leaveBySession(hostToken);
    assert.equal(room.players.size, 1);
  } finally {
    manager.dispose();
  }
});
