import mongoose from "mongoose";

const { Schema } = mongoose;

const rewardsSchema = new Schema({
  xp: { type: Number, min: 0, max: 1_000_000, validate: Number.isInteger, default: 0 },
  coins: { type: Number, min: 0, max: 1_000_000, validate: Number.isInteger, default: 0 },
  itemIds: {
    type: [{ type: String, trim: true, maxLength: 96 }],
    default: [],
    validate: (values) => values.length <= 50 && new Set(values).size === values.length,
  },
}, { _id: false, strict: "throw" });

const raceResultSchema = new Schema({
  raceId: { type: Schema.Types.ObjectId, ref: "Race", required: true, immutable: true },
  playerId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  position: { type: Number, required: true, min: 1, max: 10, validate: Number.isInteger },
  finishTime: { type: Number, min: 0, default: null },
  rewards: { type: rewardsSchema, default: () => ({}) },
}, {
  collection: "race_results",
  timestamps: { createdAt: true, updatedAt: false },
  strict: "throw",
});

raceResultSchema.index(
  { raceId: 1, playerId: 1 },
  { unique: true, name: "race_result_player_unique" },
);
raceResultSchema.index(
  { raceId: 1, position: 1 },
  { unique: true, name: "race_result_position_unique" },
);
raceResultSchema.index({ playerId: 1, createdAt: -1 }, { name: "result_player_history" });

raceResultSchema.pre("validate", function validateWinner() {
  if (this.position === 1 && this.finishTime === null) {
    this.invalidate("finishTime", "The winner must have a valid finish time.");
  }
});

export const RaceResult = mongoose.models.RaceResult || mongoose.model("RaceResult", raceResultSchema);
