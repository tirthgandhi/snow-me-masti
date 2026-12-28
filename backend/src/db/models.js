import mongoose from "mongoose";
import { DEFAULT_LOADOUT, DEFAULT_OWNED_ITEMS, STARTER_COINS } from "@snow-me-masti/shared";

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true },
    usernameLower: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true, collection: "users" },
);

const profileSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    displayName: { type: String, required: true, maxlength: 20 },
    xp: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    coins: { type: Number, default: STARTER_COINS },
    races: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    podiums: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    dnf: { type: Number, default: 0 },
    totalDistance: { type: Number, default: 0 },
    totalDriftMs: { type: Number, default: 0 },
    bestSpeed: { type: Number, default: 0 },
    bestTimes: { type: Schema.Types.Mixed, default: () => ({}) },
    mapsPlayed: { type: [String], default: [] },
    achievements: { type: [String], default: [] },
    loadout: { type: Schema.Types.Mixed, default: () => ({ ...DEFAULT_LOADOUT }) },
    friends: { type: [String], default: [] },
  },
  { timestamps: true, minimize: false, collection: "profiles" },
);

const inventorySchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    items: { type: [String], default: () => [...DEFAULT_OWNED_ITEMS] },
  },
  { timestamps: true, collection: "inventories" },
);

const achievementSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    achievementId: { type: String, required: true },
    unlockedAt: { type: Date, default: Date.now },
  },
  { collection: "achievements" },
);
achievementSchema.index({ userId: 1, achievementId: 1 }, { unique: true });

const raceSchema = new Schema(
  {
    raceId: { type: String, required: true, unique: true, index: true },
    roomCode: { type: String, required: true, index: true },
    mode: { type: String, required: true },
    ranked: { type: Boolean, default: true },
    mapId: { type: String, required: true, index: true },
    laps: { type: Number, default: 1 },
    hostName: { type: String, default: "Host" },
    playerCount: { type: Number, default: 0 },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "races" },
);

const raceResultSchema = new Schema(
  {
    raceId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    playerId: { type: String, required: true },
    name: { type: String, required: true },
    skaterId: { type: String, required: true },
    sledId: { type: String, default: null },
    place: { type: Number, required: true },
    finishTime: { type: Number, default: null },
    bestLap: { type: Number, default: null },
    lapsCompleted: { type: Number, default: 0 },
    dnf: { type: Boolean, default: false },
    mode: { type: String, required: true },
    mapId: { type: String, required: true },
    stats: { type: Schema.Types.Mixed, default: {} },
    xpAwarded: { type: Number, default: 0 },
    coinsAwarded: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "race_results" },
);
raceResultSchema.index({ userId: 1, mapId: 1, finishTime: 1 });
raceResultSchema.index({ userId: 1, createdAt: -1 });

const roomRecordSchema = new Schema(
  {
    roomCode: { type: String, required: true, index: true },
    raceId: { type: String, required: true, index: true },
    mode: { type: String, required: true },
    mapId: { type: String, required: true },
    laps: { type: Number, default: 1 },
    hostName: { type: String, default: "Host" },
    playerCount: { type: Number, default: 0 },
    winnerName: { type: String, default: null },
    finishedAt: { type: Date, default: Date.now },
  },
  { collection: "rooms" },
);

const leaderboardSchema = new Schema(
  {
    board: { type: String, default: "time" },
    mapId: { type: String, required: true, index: true },
    mode: { type: String, required: true },
    period: { type: String, required: true },
    userId: { type: String, required: true },
    name: { type: String, required: true },
    bestTime: { type: Number, required: true },
    xp: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { collection: "leaderboards" },
);
leaderboardSchema.index(
  { board: 1, mapId: 1, mode: 1, period: 1, userId: 1 },
  { unique: true },
);
leaderboardSchema.index({ board: 1, mapId: 1, mode: 1, period: 1, bestTime: 1 });

export function buildModels(connection) {
  return {
    User: connection.model("User", userSchema),
    Profile: connection.model("Profile", profileSchema),
    Inventory: connection.model("Inventory", inventorySchema),
    Achievement: connection.model("Achievement", achievementSchema),
    Race: connection.model("Race", raceSchema),
    RaceResult: connection.model("RaceResult", raceResultSchema),
    Room: connection.model("Room", roomRecordSchema),
    LeaderboardEntry: connection.model("LeaderboardEntry", leaderboardSchema),
  };
}

export {
  userSchema,
  profileSchema,
  inventorySchema,
  achievementSchema,
  raceSchema,
  raceResultSchema,
  roomRecordSchema,
  leaderboardSchema,
};
