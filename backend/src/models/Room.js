import mongoose from "mongoose";
import { GAME_CONSTANTS, SURFACE_CONFIG, WEATHER_CONFIG } from "@snow-me-masti/shared/constants";

const { Schema } = mongoose;

const roomInviteSchema = new Schema({
  tokenHash: {
    type: String,
    required: true,
    match: /^[a-f0-9]{64}$/,
  },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true },
  usesRemaining: { type: Number, required: true, min: 1, max: 100, default: 10 },
}, { _id: false, strict: "throw" });

const roomSchema = new Schema({
  roomCode: {
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    match: /^[A-F0-9]{12}$/,
  },
  roomName: { type: String, required: true, trim: true, minLength: 1, maxLength: 48 },
  hostId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  memberIds: {
    type: [{ type: Schema.Types.ObjectId, ref: "User" }],
    default: [],
    validate: {
      validator(values) {
        return values.length <= GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM
          && new Set(values.map((value) => value.toString())).size === values.length;
      },
      message: `A room can contain at most ${GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM} unique players.`,
    },
  },
  privacy: { type: String, required: true, enum: ["public", "private"], default: "public" },
  maxPlayers: {
    type: Number,
    required: true,
    min: 2,
    max: GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM,
    validate: Number.isInteger,
    default: GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM,
  },
  currentPlayers: {
    type: Number,
    required: true,
    min: 0,
    max: GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM,
    validate: Number.isInteger,
    default: 0,
  },
  selectedRoute: { type: Schema.Types.ObjectId, ref: "Route", required: true },
  difficulty: { type: String, required: true, enum: ["easy", "medium", "hard"] },
  weather: { type: String, required: true, enum: WEATHER_CONFIG.TYPES, default: "light_snow" },
  snowEnabled: { type: Boolean, required: true, default: true },
  surface: { type: String, required: true, enum: SURFACE_CONFIG.TYPES, default: "packed_snow" },
  collisionsEnabled: { type: Boolean, required: true, default: true },
  powerUpsEnabled: { type: Boolean, required: true, default: false },
  status: { type: String, required: true, enum: ["waiting", "starting", "racing", "finished", "closed"], default: "waiting" },
  invites: {
    type: [roomInviteSchema],
    default: [],
    validate: (values) => values.length <= 10,
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 6 * 60 * 60 * 1000),
  },
}, {
  collection: "rooms",
  timestamps: true,
  strict: "throw",
});

roomSchema.pre("validate", function validateRoomCounts() {
  if (this.currentPlayers !== this.memberIds.length) {
    this.invalidate("currentPlayers", "currentPlayers must match the memberIds count.");
  }
  if (this.currentPlayers > this.maxPlayers) {
    this.invalidate("currentPlayers", "currentPlayers cannot exceed maxPlayers.");
  }
  if (this.memberIds.length > 0 && !this.memberIds.some((memberId) => memberId.equals(this.hostId))) {
    this.invalidate("memberIds", "The host must be included in the room members.");
  }
});

roomSchema.index({ roomCode: 1 }, { unique: true, name: "room_code_unique" });
roomSchema.index({ privacy: 1, status: 1, createdAt: -1 }, { name: "room_public_lobby" });
roomSchema.index({ hostId: 1, status: 1 }, { name: "room_host_status" });
roomSchema.index({ memberIds: 1, status: 1 }, { name: "room_member_status" });
roomSchema.index({ "invites.tokenHash": 1, status: 1 }, { name: "room_invite_lookup" });
roomSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "room_expiration_ttl" });

export const Room = mongoose.models.Room || mongoose.model("Room", roomSchema);
