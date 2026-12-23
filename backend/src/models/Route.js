import mongoose from "mongoose";
import { SURFACE_CONFIG, WEATHER_CONFIG } from "@snow-me-masti/shared/constants";

const { Schema } = mongoose;

const pointSchema = new Schema({
  x: { type: Number, required: true, min: -100_000, max: 100_000 },
  y: { type: Number, required: true, min: -10_000, max: 10_000 },
  z: { type: Number, required: true, min: -100_000, max: 100_000 },
}, { _id: false, strict: "throw" });

const elevationPointSchema = new Schema({
  distance: { type: Number, required: true, min: 0 },
  elevation: { type: Number, required: true, min: -10_000, max: 10_000 },
}, { _id: false, strict: "throw" });

const terrainSchema = new Schema({
  surface: { type: String, required: true, enum: SURFACE_CONFIG.TYPES },
  trackWidth: { type: Number, required: true, min: 3, max: 200 },
  averageSlopeDegrees: { type: Number, required: true, min: 0, max: 80 },
  elevationProfile: {
    type: [elevationPointSchema],
    required: true,
    validate: (values) => values.length >= 2 && values.length <= 1000,
  },
}, { _id: false, strict: "throw" });

const finishLineSchema = new Schema({
  start: { type: pointSchema, required: true },
  end: { type: pointSchema, required: true },
  width: { type: Number, required: true, min: 3, max: 200 },
}, { _id: false, strict: "throw" });

const checkpointSchema = new Schema({
  checkpointId: { type: String, required: true, trim: true, maxLength: 64 },
  sequence: { type: Number, required: true, min: 0, max: 999, validate: Number.isInteger },
  position: { type: pointSchema, required: true },
  radius: { type: Number, required: true, min: 1, max: 100 },
}, { _id: false, strict: "throw" });

const obstacleSchema = new Schema({
  obstacleId: { type: String, required: true, trim: true, maxLength: 64 },
  kind: {
    type: String,
    required: true,
    enum: ["tree", "rock", "ice_pillar", "snowbank", "ice_crack", "gate", "drift", "wind_wall"],
  },
  position: { type: pointSchema, required: true },
  radius: { type: Number, required: true, min: 0.1, max: 100 },
}, { _id: false, strict: "throw" });

const shortcutSchema = new Schema({
  shortcutId: { type: String, required: true, trim: true, maxLength: 64 },
  description: { type: String, required: true, trim: true, maxLength: 300 },
  entryCheckpointId: { type: String, required: true, trim: true, maxLength: 64 },
  exitCheckpointId: { type: String, required: true, trim: true, maxLength: 64 },
  risk: { type: String, required: true, enum: ["low", "medium", "high"] },
}, { _id: false, strict: "throw" });

const routeSchema = new Schema({
  slug: {
    type: String,
    required: true,
    immutable: true,
    trim: true,
    lowercase: true,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    maxLength: 64,
  },
  version: { type: Number, required: true, min: 1, validate: Number.isInteger, default: 1, immutable: true },
  routeName: { type: String, required: true, trim: true, minLength: 2, maxLength: 96, immutable: true },
  difficulty: { type: String, required: true, enum: ["easy", "medium", "hard"], immutable: true },
  description: { type: String, required: true, trim: true, minLength: 10, maxLength: 1000, immutable: true },
  environment: {
    type: String,
    required: true,
    enum: ["forest", "river", "alpine", "valley", "canyon", "blizzard"],
    immutable: true,
  },
  terrain: { type: terrainSchema, required: true, immutable: true },
  checkpoints: {
    type: [checkpointSchema],
    required: true,
    validate: {
      validator(checkpoints) {
        if (checkpoints.length < 1 || checkpoints.length > 100) return false;
        const ids = checkpoints.map((item) => item.checkpointId);
        const sequences = checkpoints.map((item) => item.sequence);
        return new Set(ids).size === ids.length
          && new Set(sequences).size === sequences.length
          && sequences.every((value, index) => value === index);
      },
      message: "Checkpoints must have unique IDs and contiguous sequences starting at zero.",
    },
    immutable: true,
  },
  obstacles: {
    type: [obstacleSchema],
    default: [],
    validate: (values) => values.length <= 500,
    immutable: true,
  },
  shortcuts: {
    type: [shortcutSchema],
    default: [],
    validate: (values) => values.length <= 20,
    immutable: true,
  },
  finishLine: { type: finishLineSchema, required: true, immutable: true },
  availableWeather: {
    type: [{ type: String, enum: WEATHER_CONFIG.TYPES }],
    required: true,
    validate: {
      validator(values) {
        return values.length > 0 && new Set(values).size === values.length;
      },
      message: "At least one unique weather type is required.",
    },
    immutable: true,
  },
  assetReferences: {
    type: [{
      kind: { type: String, required: true, enum: ["scene", "texture", "model", "audio"] },
      uri: { type: String, required: true, trim: true, maxLength: 2048 },
      version: { type: String, required: true, trim: true, maxLength: 64 },
    }],
    default: [],
    validate: (values) => values.length <= 100,
    immutable: true,
  },
  isActive: { type: Boolean, default: true, required: true },
}, {
  collection: "routes",
  timestamps: true,
  strict: "throw",
});

routeSchema.pre("validate", function validateRouteRelationships() {
  const checkpointSequences = new Map(
    this.checkpoints.map(({ checkpointId, sequence }) => [checkpointId, sequence]),
  );

  for (const shortcut of this.shortcuts) {
    const entrySequence = checkpointSequences.get(shortcut.entryCheckpointId);
    const exitSequence = checkpointSequences.get(shortcut.exitCheckpointId);
    if (entrySequence === undefined || exitSequence === undefined || entrySequence >= exitSequence) {
      this.invalidate(
        "shortcuts",
        "Each shortcut must connect existing checkpoints in forward route order.",
      );
      break;
    }
  }
});

routeSchema.index({ slug: 1, version: 1 }, { unique: true, name: "route_slug_version_unique" });
routeSchema.index(
  { slug: 1 },
  { unique: true, partialFilterExpression: { isActive: true }, name: "route_active_slug_unique" },
);
routeSchema.index({ isActive: 1, difficulty: 1, routeName: 1 }, { name: "route_catalog" });

export const Route = mongoose.models.Route || mongoose.model("Route", routeSchema);
