import mongoose from "mongoose";

const { Schema } = mongoose;

const participantRaceLoadoutSchema = new Schema({
  characterModel: { type: String, required: true, maxLength: 96 },
  outfit: { type: String, required: true, maxLength: 96 },
  helmet: { type: String, required: true, maxLength: 96 },
  goggles: { type: String, required: true, maxLength: 96 },
  gloves: { type: String, required: true, maxLength: 96 },
  shoes: { type: String, required: true, maxLength: 96 },
  accessories: {
    type: [{ type: String, trim: true, maxLength: 64 }],
    default: [],
    validate: (values) => values.length <= 20 && new Set(values).size === values.length,
  },
}, { _id: false, strict: "throw" });

const participantSledSchema = new Schema({
  sledModel: { type: String, required: true, maxLength: 96 },
  sledColor: { type: String, required: true, match: /^#[0-9A-Fa-f]{6}$/ },
  sledPatterns: {
    type: [{ type: String, trim: true, maxLength: 64 }],
    default: [],
    validate: (values) => values.length <= 10 && new Set(values).size === values.length,
  },
}, { _id: false, strict: "throw" });

const checkpointProgressSchema = new Schema({
  completedCount: { type: Number, min: 0, max: 100, validate: Number.isInteger, default: 0 },
  checkpointIds: {
    type: [{ type: String, trim: true, maxLength: 64 }],
    default: [],
    validate: (values) => values.length <= 100 && new Set(values).size === values.length,
  },
}, { _id: false, strict: "throw" });

const participantSchema = new Schema({
  raceId: { type: Schema.Types.ObjectId, ref: "Race", required: true, immutable: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  character: { type: participantRaceLoadoutSchema, required: true },
  sled: { type: participantSledSchema, required: true },
  finishTime: { type: Number, min: 0, default: null },
  finalPosition: {
    type: Number,
    min: 1,
    max: 10,
    validate: (value) => value === null || Number.isInteger(value),
    default: null,
  },
  checkpointProgress: { type: checkpointProgressSchema, default: () => ({}) },
  status: {
    type: String,
    required: true,
    enum: ["joined", "racing", "finished", "disconnected", "dnf"],
    default: "joined",
  },
  joinedAt: { type: Date, required: true, default: Date.now },
  finishedAt: { type: Date, default: null },
}, {
  collection: "race_participants",
  timestamps: true,
  strict: "throw",
});

participantSchema.index(
  { raceId: 1, userId: 1 },
  { unique: true, name: "race_participant_unique" },
);
participantSchema.index({ raceId: 1, status: 1, finishTime: 1 }, { name: "race_participant_standings" });
participantSchema.index({ userId: 1, createdAt: -1 }, { name: "participant_user_history" });

participantSchema.pre("validate", function validateParticipantProgress() {
  if (this.checkpointProgress.completedCount !== this.checkpointProgress.checkpointIds.length) {
    this.invalidate("checkpointProgress", "Completed count must match the checkpoint ID list.");
  }
  if (this.status === "finished" && (this.finishTime === null || this.finalPosition === null)) {
    this.invalidate("status", "Finished participants require a finish time and position.");
  }
  if (this.status === "dnf" && (this.finishTime !== null || this.finalPosition === null)) {
    this.invalidate("status", "DNF participants require a position and no finish time.");
  }
});

export const RaceParticipant = mongoose.models.RaceParticipant
  || mongoose.model("RaceParticipant", participantSchema);
