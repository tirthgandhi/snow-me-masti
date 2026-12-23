import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectDatabase() {
  if (!env.MONGODB_URI) {
    return { status: "not_configured" };
  }

  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 5_000,
    autoIndex: env.NODE_ENV !== "production",
  });

  return { status: "connected" };
}

export function getDatabaseStatus() {
  if (!env.MONGODB_URI) {
    return "not_configured";
  }

  return mongoose.connection.readyState === 1 ? "connected" : "disconnected";
}
