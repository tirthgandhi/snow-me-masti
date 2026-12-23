import mongoose from "mongoose";

const { Schema } = mongoose;

function boundedUniqueList(maxItems) {
  return {
    type: [{
      type: String,
      trim: true,
      minLength: 1,
      maxLength: 64,
    }],
    default: [],
    validate: {
      validator(values) {
        return values.length <= maxItems && new Set(values).size === values.length;
      },
      message: `List must contain at most ${maxItems} unique values.`,
    },
  };
}

const customizationSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
  characterModel: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  outfit: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  helmet: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  goggles: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  gloves: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  shoes: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  accessories: boundedUniqueList(20),
  sledModel: { type: String, trim: true, required: true, maxLength: 96, default: "default" },
  sledColor: {
    type: String,
    trim: true,
    required: true,
    match: /^#[0-9A-Fa-f]{6}$/,
    default: "#EAF7FF",
  },
  sledPatterns: boundedUniqueList(10),
}, {
  collection: "player_customizations",
  timestamps: { createdAt: false, updatedAt: true },
  strict: "throw",
});

customizationSchema.index({ userId: 1 }, { unique: true, name: "customization_user_unique" });

export const PlayerCustomization = mongoose.models.PlayerCustomization
  || mongoose.model("PlayerCustomization", customizationSchema);
