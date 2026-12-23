import mongoose from "mongoose";
import { Leaderboard, Race, RaceParticipant, RaceResult, Room, User } from "../models/index.js";
import { finalizeRaceSchema } from "../validators/database-schemas.js";
import { toObjectId } from "../utils/object-id.js";
import { AppError } from "../utils/app-error.js";

function sameFinalizedResults(existing, placements) {
  if (existing.length !== placements.length) return false;

  const actualByPlayer = new Map(existing.map((result) => [result.playerId.toString(), result]));
  return placements.every((placement) => {
    const result = actualByPlayer.get(placement.playerId.toLowerCase());
    return result
      && result.position === placement.position
      && result.finishTime === placement.finishTime;
  });
}

async function updateLeaderboard(placement, raceUserId, now, session) {
  const xp = placement.rewards.xp;
  const nextTotalXP = { $add: [{ $ifNull: ["$totalXP", 0] }, xp] };
  const bestTime = placement.finishTime === null
    ? { $ifNull: ["$bestTime", null] }
    : {
        $cond: [
          {
            $or: [
              { $eq: [{ $ifNull: ["$bestTime", null] }, null] },
              { $lt: [placement.finishTime, "$bestTime"] },
            ],
          },
          placement.finishTime,
          "$bestTime",
        ],
      };

  await Leaderboard.collection.updateOne(
    { userId: raceUserId },
    [{
      $set: {
        userId: { $ifNull: ["$userId", raceUserId] },
        totalRaces: { $add: [{ $ifNull: ["$totalRaces", 0] }, 1] },
        wins: { $add: [{ $ifNull: ["$wins", 0] }, placement.position === 1 ? 1 : 0] },
        totalXP: nextTotalXP,
        currentLevel: { $add: [1, { $floor: { $divide: [nextTotalXP, 1000] } }] },
        bestTime,
        createdAt: { $ifNull: ["$createdAt", now] },
        updatedAt: now,
      },
    }],
    { upsert: true, session },
  );
}

async function updateUserStatistics(placement, userId, session) {
  const xp = placement.rewards.xp;
  const bestTime = placement.finishTime === null
    ? { $ifNull: ["$statistics.bestTime", null] }
    : {
        $cond: [
          {
            $or: [
              { $eq: [{ $ifNull: ["$statistics.bestTime", null] }, null] },
              { $lt: [placement.finishTime, "$statistics.bestTime"] },
            ],
          },
          placement.finishTime,
          "$statistics.bestTime",
        ],
      };

  await User.collection.updateOne(
    { _id: userId },
    [{
      $set: {
        "statistics.totalRaces": { $add: [{ $ifNull: ["$statistics.totalRaces", 0] }, 1] },
        "statistics.wins": {
          $add: [{ $ifNull: ["$statistics.wins", 0] }, placement.position === 1 ? 1 : 0],
        },
        "statistics.totalXP": { $add: [{ $ifNull: ["$statistics.totalXP", 0] }, xp] },
        "statistics.bestTime": bestTime,
      },
    }],
    { session },
  );
}

export async function finalizeRaceResults(raceIdValue, input) {
  const raceId = toObjectId(raceIdValue, "raceId");
  const placements = finalizeRaceSchema.parse(input);
  const session = await mongoose.startSession();
  let finalResults;

  try {
    await session.withTransaction(async () => {
      const race = await Race.findById(raceId).session(session);
      if (!race) {
        throw new AppError("Race not found.", 404, "RACE_NOT_FOUND");
      }

      if (race.raceStatus === "finished") {
        const previousResults = await RaceResult.find({ raceId }).session(session).lean();
        if (sameFinalizedResults(previousResults, placements)) {
          finalResults = previousResults;
          return;
        }
        throw new AppError("Race has already been finalized with different results.", 409, "RACE_ALREADY_FINALIZED");
      }
      if (race.raceStatus !== "racing") {
        throw new AppError("Only a running race can be finalized.", 409, "RACE_NOT_RUNNING");
      }

      const participants = await RaceParticipant.find({ raceId }).session(session);
      const participantByUser = new Map(
        participants.map((participant) => [participant.userId.toString(), participant]),
      );
      if (participants.length !== placements.length
        || placements.some((placement) => !participantByUser.has(placement.playerId.toLowerCase()))) {
        throw new AppError("Results must include every race participant exactly once.", 409, "RACE_PARTICIPANTS_MISMATCH");
      }

      const now = new Date();
      const resultDocuments = placements.map((placement) => ({
        raceId,
        playerId: new mongoose.Types.ObjectId(placement.playerId),
        position: placement.position,
        finishTime: placement.finishTime,
        rewards: placement.rewards,
      }));
      finalResults = await RaceResult.create(resultDocuments, { session, ordered: true });

      for (const placement of placements) {
        const participant = participantByUser.get(placement.playerId.toLowerCase());
        participant.status = placement.finishTime === null ? "dnf" : "finished";
        participant.finishTime = placement.finishTime;
        participant.finalPosition = placement.position;
        participant.finishedAt = placement.finishTime === null ? null : now;
        await participant.save({ session });
        await updateLeaderboard(
          placement,
          participant.userId,
          now,
          session,
        );
        await updateUserStatistics(placement, participant.userId, session);
      }

      race.raceStatus = "finished";
      race.endTime = now;
      await race.save({ session });

      const roomUpdate = await Room.updateOne(
        { _id: race.roomId, status: "racing" },
        { $set: { status: "finished", expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) } },
        { session },
      );
      if (roomUpdate.modifiedCount !== 1) {
        throw new AppError("Race room is not in the racing state.", 409, "ROOM_NOT_RACING");
      }
    });

    return finalResults;
  } finally {
    await session.endSession();
  }
}
