import mongoose from "mongoose";
import {
  PlayerCustomization,
  Race,
  RaceParticipant,
  Room,
  Route,
} from "../models/index.js";
import { toObjectId } from "../utils/object-id.js";
import { AppError } from "../utils/app-error.js";

const DEFAULT_CHARACTER = {
  characterModel: "default",
  outfit: "default",
  helmet: "default",
  goggles: "default",
  gloves: "default",
  shoes: "default",
  accessories: [],
};

const DEFAULT_SLED = {
  sledModel: "default",
  sledColor: "#EAF7FF",
  sledPatterns: [],
};

export async function startRaceFromRoom(roomIdValue, hostIdValue) {
  const roomId = toObjectId(roomIdValue, "roomId");
  const hostId = toObjectId(hostIdValue, "hostId");
  const session = await mongoose.startSession();
  let startedRace;

  try {
    await session.withTransaction(async () => {
      const room = await Room.findOne({
        _id: roomId,
        hostId,
        status: "waiting",
      }).session(session);

      if (!room) {
        throw new AppError("Room not found or host permission denied.", 403, "ROOM_HOST_REQUIRED");
      }
      if (room.currentPlayers < 2) {
        throw new AppError("At least two players are required to start.", 409, "ROOM_NOT_READY");
      }

      const route = await Route.findOne({ _id: room.selectedRoute, isActive: true }).session(session);
      if (!route) {
        throw new AppError("Selected route is unavailable.", 409, "ROUTE_NOT_FOUND");
      }

      const customizations = await PlayerCustomization.find({
        userId: { $in: room.memberIds },
      }).session(session).lean();
      const customizationByUser = new Map(
        customizations.map((item) => [item.userId.toString(), item]),
      );

      room.status = "starting";
      room.expiresAt = undefined;
      await room.save({ session });

      const [race] = await Race.create([{
        roomId: room._id,
        routeId: route._id,
        raceStatus: "starting",
        settingsSnapshot: {
          weather: room.weather,
          snowEnabled: room.snowEnabled,
          surface: room.surface,
          collisionsEnabled: room.collisionsEnabled,
          powerUpsEnabled: room.powerUpsEnabled,
          difficulty: route.difficulty,
          routeVersion: route.version,
          maxPlayers: room.maxPlayers,
        },
      }], { session });

      const participants = room.memberIds.map((userId) => {
        const loadout = customizationByUser.get(userId.toString());
        return {
          raceId: race._id,
          userId,
          character: loadout
            ? {
                characterModel: loadout.characterModel,
                outfit: loadout.outfit,
                helmet: loadout.helmet,
                goggles: loadout.goggles,
                gloves: loadout.gloves,
                shoes: loadout.shoes,
                accessories: loadout.accessories,
              }
            : DEFAULT_CHARACTER,
          sled: loadout
            ? {
                sledModel: loadout.sledModel,
                sledColor: loadout.sledColor,
                sledPatterns: loadout.sledPatterns,
              }
            : DEFAULT_SLED,
          status: "joined",
        };
      });

      await RaceParticipant.insertMany(participants, { session, ordered: true });
      startedRace = race;
    });

    return startedRace;
  } finally {
    await session.endSession();
  }
}

export async function markRaceAsRunning(raceIdValue, hostIdValue) {
  const raceId = toObjectId(raceIdValue, "raceId");
  const hostId = toObjectId(hostIdValue, "hostId");
  const session = await mongoose.startSession();
  let updatedRace;

  try {
    await session.withTransaction(async () => {
      const race = await Race.findOne({ _id: raceId, raceStatus: "starting" }).session(session);
      if (!race) {
        throw new AppError("Race is not in the starting state.", 409, "RACE_NOT_STARTING");
      }

      const room = await Room.findOne({
        _id: race.roomId,
        hostId,
        status: "starting",
      }).session(session);
      if (!room) {
        throw new AppError("Room not found or host permission denied.", 403, "ROOM_HOST_REQUIRED");
      }

      const startTime = new Date();
      race.raceStatus = "racing";
      race.startTime = startTime;
      await race.save({ session });

      room.status = "racing";
      room.expiresAt = undefined;
      await room.save({ session });
      updatedRace = race;
    });

    return updatedRace;
  } finally {
    await session.endSession();
  }
}
