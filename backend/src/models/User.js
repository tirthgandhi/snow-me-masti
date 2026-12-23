import mongoose from "mongoose";

const { Schema } = mongoose;

const statisticsSchema = new Schema({
  totalRaces: { type: Number, min: 0, default: 0 },
  wins: { type: Number, min: 0, default: 0 },
  totalXP: { type: Number, min: 0, default: 0 },
  bestTime: { type: Number, min: 0, default: null },
}, { _id: false, strict: "throw" });

const userSchema = new Schema({
  username: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    minLength: 3,
    maxLength: 24,
    match: /^[a-z0-9_]+$/,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxLength: 254,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
    match: /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/,
  },
  avatar: {
    type: String,
    trim: true,
    maxLength: 2048,
    default: null,
    validate: {
      validator(value) {
        if (value === null) return true;
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      },
      message: "Avatar must be an HTTPS URL.",
    },
  },
  accountStatus: {
    type: String,
    enum: ["active", "suspended", "deleted"],
    default: "active",
    required: true,
  },
  statistics: { type: statisticsSchema, default: () => ({}) },
}, {
  collection: "users",
  timestamps: true,
  strict: "throw",
  toJSON: {
    transform(_document, value) {
      delete value.passwordHash;
      delete value.__v;
      return value;
    },
  },
  toObject: {
    transform(_document, value) {
      delete value.passwordHash;
      delete value.__v;
      return value;
    },
  },
});

userSchema.index({ email: 1 }, { unique: true, name: "user_email_unique" });
userSchema.index({ username: 1 }, { unique: true, name: "user_username_unique" });
userSchema.index({ accountStatus: 1, createdAt: -1 }, { name: "user_status_created" });

userSchema.pre("validate", function validateStatistics() {
  if (this.statistics.wins > this.statistics.totalRaces) {
    this.invalidate("statistics.wins", "wins cannot exceed totalRaces.");
  }
});

export const User = mongoose.models.User || mongoose.model("User", userSchema);
