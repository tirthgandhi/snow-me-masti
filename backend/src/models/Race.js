import mongoose from "mongoose";
import { SURFACE_CONFIG, WEATHER_CONFIG } from "@snow-me-masti/shared/constants";

const { Schema } = mongoose;

const settingsSnapshotSchema = new Schema({
  weather: { type: String, required: true, enum: WEATHER_CONFIG.TYPES },
  snowEnabled: { type: Boolean, required: true },
  surface: { type: String, required: true, enum: SURFACE_CONFIG.TYPES },
  collisionsEnabled: { type: Boolean, required: true },
  powerUpsEnabled: { type: Boolean, required: true },
  difficulty: { type: String, required: true, enum: ["easy", "medium", "hard"] },
  routeVersion: { type: Number, required: true, min: 1, validate: Number.isInteger },
  maxPlayers: { type: Number, required: true, min: 2, max: 10, validate: Number.isInteger },
}, { _id: false, strict: "throw" });

const raceSchema = new Schema({
  roomId: { type: Schema.Types.ObjectId, ref: "Room", required: true, immutable: true },
  routeId: { type: Schema.Types.ObjectId, ref: "Route", required: true, immutable: true },
  raceStatus: {
    type: String,
    required: true,
    enum: ["starting", "racing", "finished", "cancelled"],
    default: "starting",
  },
  settingsSnapshot: { type: settingsSnapshotSchema, required: true, immutable: true },
  startTime: { type: Date, default: null },
  endTime: { type: Date, default: null },
}, {
  collection: "races",
  timestamps: true,
  strict: "throw",
});

raceSchema.index({ roomId: 1, createdAt: -1 }, { name: "race_room_history" });
raceSchema.index({ raceStatus: 1, createdAt: -1 }, { name: "race_status_created" });
raceSchema.index({ routeId: 1, createdAt: -1 }, { name: "race_route_history" });

export const Race = mongoose.models.Race || mongoose.model("Race", raceSchema);
