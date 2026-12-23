import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { test } from "node:test";
import {
  Leaderboard,
  PlayerCustomization,
  RaceParticipant,
  Room,
  Route,
  User,
} from "../src/models/index.js";
import {
  createUserSchema,
  customizationUpdateSchema,
  finalizeRaceSchema,
} from "../src/validators/database-schemas.js";
import { buildPageMetadata, parsePagination } from "../src/utils/pagination.js";

test("user model accepts bcrypt hashes and never serializes the hash", async () => {
  const passwordHash = await bcrypt.hash("database-schema-test", 4);
  const user = new User({
    username: "SnowRacer",
    email: "Racer@example.test",
    passwordHash,
  });

  await user.validate();
  assert.equal(user.username, "snowracer");
  assert.equal(user.email, "racer@example.test");
  assert.equal(user.toJSON().passwordHash, undefined);
  assert.equal(User.schema.path("passwordHash").options.select, false);
});

test("user model rejects plaintext password values", async () => {
  const user = new User({
    username: "racer_one",
    email: "racer@example.test",
    passwordHash: "plaintext-password",
  });

  await assert.rejects(user.validate(), mongoose.Error.ValidationError);
});

test("user creation input rejects mass-assigned database fields", () => {
  const result = createUserSchema.safeParse({
    username: "racer_one",
    email: "racer@example.test",
    password: "a-long-test-password",
    accountStatus: "deleted",
    statistics: { wins: 999 },
  });

  assert.equal(result.success, false);
});

test("room schema enforces capacity and matching membership counts", async () => {
  const hostId = new mongoose.Types.ObjectId();
  const baseRoom = {
    roomCode: "A1B2C3D4E5F6",
    roomName: "Snow Test",
    hostId,
    memberIds: [hostId],
    currentPlayers: 1,
    maxPlayers: 10,
    selectedRoute: new mongoose.Types.ObjectId(),
    difficulty: "easy",
  };

  await new Room(baseRoom).validate();
  await assert.rejects(
    new Room({ ...baseRoom, maxPlayers: 11 }).validate(),
    mongoose.Error.ValidationError,
  );
  await assert.rejects(
    new Room({ ...baseRoom, currentPlayers: 2 }).validate(),
    mongoose.Error.ValidationError,
  );
});

test("route schema rejects shortcuts that skip or reverse checkpoints", async () => {
  const route = new Route({
    slug: "schema-test-route",
    version: 1,
    routeName: "Schema Test Route",
    difficulty: "easy",
    description: "A route used only to exercise the route schema.",
    environment: "forest",
    terrain: {
      surface: "packed_snow",
      trackWidth: 10,
      averageSlopeDegrees: 10,
      elevationProfile: [{ distance: 0, elevation: 100 }, { distance: 100, elevation: 50 }],
    },
    checkpoints: [
      { checkpointId: "first", sequence: 0, position: { x: 0, y: 0, z: 0 }, radius: 5 },
      { checkpointId: "second", sequence: 1, position: { x: 0, y: -5, z: -50 }, radius: 5 },
    ],
    shortcuts: [{
      shortcutId: "invalid",
      description: "This shortcut points backwards.",
      entryCheckpointId: "second",
      exitCheckpointId: "first",
      risk: "low",
    }],
    finishLine: {
      start: { x: -5, y: -10, z: -100 },
      end: { x: 5, y: -10, z: -100 },
      width: 10,
    },
    availableWeather: ["sunny"],
  });

  await assert.rejects(route.validate(), mongoose.Error.ValidationError);
  assert.equal(Route.schema.path("terrain").options.immutable, true);
  assert.equal(Route.schema.path("finishLine").options.immutable, true);
});

test("race result input enforces contiguous unique placements", () => {
  const playerId = new mongoose.Types.ObjectId().toString();
  const otherPlayerId = new mongoose.Types.ObjectId().toString();
  const valid = [
    { playerId, position: 1, finishTime: 34.2 },
    { playerId: otherPlayerId, position: 2, finishTime: 37.1 },
  ];

  assert.equal(finalizeRaceSchema.safeParse(valid).success, true);
  assert.equal(finalizeRaceSchema.safeParse([
    valid[0],
    { ...valid[1], position: 4 },
  ]).success, false);
  assert.equal(finalizeRaceSchema.safeParse([
    valid[0],
    { ...valid[1], playerId },
  ]).success, false);
});

test("race participants may start without a final position but validate finished states", async () => {
  const participant = new RaceParticipant({
    raceId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    character: {
      characterModel: "default",
      outfit: "default",
      helmet: "default",
      goggles: "default",
      gloves: "default",
      shoes: "default",
    },
    sled: { sledModel: "default", sledColor: "#EAF7FF" },
  });

  await participant.validate();
  participant.status = "finished";
  await assert.rejects(participant.validate(), mongoose.Error.ValidationError);
});

test("leaderboard validates wins and pagination bounds", async () => {
  const leaderboard = new Leaderboard({
    userId: new mongoose.Types.ObjectId(),
    totalRaces: 2,
    wins: 3,
  });
  await assert.rejects(leaderboard.validate(), mongoose.Error.ValidationError);

  assert.deepEqual(parsePagination({ page: "2", limit: "10" }), {
    page: 2,
    limit: 10,
    skip: 10,
  });
  assert.deepEqual(buildPageMetadata(21, { page: 2, limit: 10 }), {
    page: 2,
    limit: 10,
    totalItems: 21,
    totalPages: 3,
  });
  assert.throws(() => parsePagination({ limit: "101" }), /Pagination/);
});

test("customization arrays are bounded and the owner is unique by index", () => {
  const indexKeys = PlayerCustomization.schema.indexes().map(([keys]) => keys);
  assert.ok(indexKeys.some((keys) => keys.userId === 1));
  assert.equal(customizationUpdateSchema.safeParse({
    accessories: ["red-scarf", "red-scarf"],
  }).success, false);
});
