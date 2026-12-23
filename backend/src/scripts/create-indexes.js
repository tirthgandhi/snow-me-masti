import mongoose from "mongoose";
import { connectDatabase } from "../config/database.js";
import {
  Leaderboard,
  PlayerCustomization,
  Race,
  RaceParticipant,
  RaceResult,
  Room,
  Route,
  User,
} from "../models/index.js";

async function createIndexes() {
  const connection = await connectDatabase();
  if (connection.status !== "connected") {
    throw new Error("MONGODB_URI is required to create Atlas indexes.");
  }

  const models = [
    User,
    PlayerCustomization,
    Room,
    Route,
    Race,
    RaceParticipant,
    RaceResult,
    Leaderboard,
  ];
  for (const model of models) {
    await model.createIndexes();
    console.info(`Indexes ensured for ${model.collection.collectionName}.`);
  }
}

createIndexes()
  .catch((error) => {
    console.error("Index creation failed.", { name: error.name, code: error.code });
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
