import mongoose from "mongoose";

const { Schema } = mongoose;

const leaderboardSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  totalRaces: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 0 },
  wins: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 0 },
  bestTime: { type: Number, min: 0, default: null },
  totalXP: { type: Number, required: true, min: 0, validate: Number.isInteger, default: 0 },
  currentLevel: { type: Number, required: true, min: 1, validate: Number.isInteger, default: 1 },
}, {
  collection: "leaderboards",
  timestamps: { createdAt: false, updatedAt: true },
  strict: "throw",
});

leaderboardSchema.pre("validate", function validateWins() {
  if (this.wins > this.totalRaces) {
    this.invalidate("wins", "wins cannot exceed totalRaces.");
  }
});

leaderboardSchema.index({ userId: 1 }, { unique: true, name: "leaderboard_user_unique" });
leaderboardSchema.index({ totalXP: -1, userId: 1 }, { name: "leaderboard_xp_rank" });
leaderboardSchema.index({ wins: -1, totalXP: -1, userId: 1 }, { name: "leaderboard_wins_rank" });
leaderboardSchema.index(
  { bestTime: 1, userId: 1 },
  { partialFilterExpression: { bestTime: { $type: "number" } }, name: "leaderboard_best_time_rank" },
);

export const Leaderboard = mongoose.models.Leaderboard
  || mongoose.model("Leaderboard", leaderboardSchema);
