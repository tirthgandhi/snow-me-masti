import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { connectDatabase } from "../src/config/database.js";
import {
  Leaderboard,
  Race,
  RaceParticipant,
  RaceResult,
  Room,
  Route,
  User,
} from "../src/models/index.js";
import { createRoom, createRoomInvite, joinWaitingRoom } from "../src/services/room-service.js";
import { startRaceFromRoom, markRaceAsRunning } from "../src/services/race-lifecycle-service.js";
import { finalizeRaceResults } from "../src/services/race-results-service.js";

const enabled = process.env.RUN_DB_INTEGRATION === "1";

test("Atlas integration: unique constraints, atomic room capacity, and transactional results", {
  skip: enabled ? false : "Set RUN_DB_INTEGRATION=1 to run integration tests against Atlas.",
}, async () => {
  const fixtures = {
    userIds: [],
    routeIds: [],
    roomIds: [],
    raceIds: [],
  };
  let connected = false;

  try {
    const connection = await connectDatabase();
    assert.equal(connection.status, "connected", "Atlas MONGODB_URI must be configured.");
    connected = true;

    const models = [User, Route, Room, Race, RaceParticipant, RaceResult, Leaderboard];
    await Promise.all(models.map((model) => model.createIndexes()));

    const suffix = randomBytes(6).toString("hex");
    const passwordHash = await bcrypt.hash("atlas-integration-test-password", 4);
    const users = await User.create([
      { username: `it_${suffix}_host`, email: `it-${suffix}-host@example.test`, passwordHash },
      { username: `it_${suffix}_one`, email: `it-${suffix}-one@example.test`, passwordHash },
      { username: `it_${suffix}_two`, email: `it-${suffix}-two@example.test`, passwordHash },
    ]);
    fixtures.userIds.push(...users.map((user) => user._id));

    const [route] = await Route.create([{
      slug: `integration-${suffix}`,
      version: 1,
      routeName: `Integration ${suffix}`,
      difficulty: "easy",
      description: "Temporary route fixture for Atlas integration testing.",
      environment: "forest",
      terrain: {
        surface: "packed_snow",
        trackWidth: 12,
        averageSlopeDegrees: 10,
        elevationProfile: [{ distance: 0, elevation: 100 }, { distance: 100, elevation: 50 }],
      },
      checkpoints: [
        { checkpointId: "start", sequence: 0, position: { x: 0, y: 0, z: 0 }, radius: 5 },
      ],
      finishLine: {
        start: { x: -5, y: -50, z: -100 },
        end: { x: 5, y: -50, z: -100 },
        width: 10,
      },
      availableWeather: ["sunny"],
      assetReferences: [],
    }]);
    fixtures.routeIds.push(route._id);

    const room = await createRoom(users[0]._id, {
      roomName: "Temporary integration room",
      privacy: "private",
      maxPlayers: 2,
      selectedRoute: route._id.toString(),
      weather: "sunny",
      snowEnabled: true,
      surface: "packed_snow",
      collisionsEnabled: true,
      powerUpsEnabled: false,
    });
    fixtures.roomIds.push(room._id);
    const { inviteToken } = await createRoomInvite(room._id, users[0]._id);

    const joins = await Promise.allSettled([
      joinWaitingRoom(room._id, users[1]._id, inviteToken),
      joinWaitingRoom(room._id, users[2]._id, inviteToken),
    ]);
    assert.equal(joins.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(joins.filter((result) => result.status === "rejected").length, 1);

    const storedRoom = await Room.findById(room._id).lean();
    assert.equal(storedRoom.currentPlayers, 2);
    assert.equal(storedRoom.memberIds.length, 2);

    const race = await startRaceFromRoom(room._id, users[0]._id);
    fixtures.raceIds.push(race._id);
    await markRaceAsRunning(race._id, users[0]._id);

    const joinedUser = joins.find((result) => result.status === "fulfilled").value.room.memberIds
      .find((memberId) => !memberId.equals(users[0]._id));
    const placements = [
      { playerId: users[0]._id.toString(), position: 1, finishTime: 35.4, rewards: { xp: 100, coins: 25 } },
      { playerId: joinedUser.toString(), position: 2, finishTime: 39.1, rewards: { xp: 50, coins: 10 } },
    ];

    const results = await finalizeRaceResults(race._id, placements);
    assert.equal(results.length, 2);
    await assert.rejects(
      RaceParticipant.create({
        raceId: race._id,
        userId: users[0]._id,
        character: {
          characterModel: "default",
          outfit: "default",
          helmet: "default",
          goggles: "default",
          gloves: "default",
          shoes: "default",
        },
        sled: { sledModel: "default", sledColor: "#EAF7FF" },
      }),
      (error) => error.code === 11000,
    );
    await assert.rejects(
      RaceResult.create({
        raceId: race._id,
        playerId: users[0]._id,
        position: 1,
        finishTime: 35.4,
      }),
      (error) => error.code === 11000,
    );

    await finalizeRaceResults(race._id, placements);
    const leaderboard = await Leaderboard.findOne({ userId: users[0]._id }).lean();
    assert.equal(leaderboard.totalRaces, 1);
    assert.equal(leaderboard.wins, 1);
    assert.equal(leaderboard.bestTime, 35.4);
    assert.equal((await Race.findById(race._id).lean()).raceStatus, "finished");
    assert.equal((await Room.findById(room._id).lean()).status, "finished");
  } finally {
    if (connected) {
      if (fixtures.raceIds.length > 0) {
        await RaceResult.deleteMany({ raceId: { $in: fixtures.raceIds } });
        await RaceParticipant.deleteMany({ raceId: { $in: fixtures.raceIds } });
        await Race.deleteMany({ _id: { $in: fixtures.raceIds } });
      }
      if (fixtures.userIds.length > 0) {
        await Leaderboard.deleteMany({ userId: { $in: fixtures.userIds } });
      }
      if (fixtures.roomIds.length > 0) {
        await Room.deleteMany({ _id: { $in: fixtures.roomIds } });
      }
      if (fixtures.routeIds.length > 0) {
        await Route.deleteMany({ _id: { $in: fixtures.routeIds } });
      }
      if (fixtures.userIds.length > 0) {
        await User.deleteMany({ _id: { $in: fixtures.userIds } });
      }
      await mongoose.disconnect();
    }
  }
});
