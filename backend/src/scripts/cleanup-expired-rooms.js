import mongoose from "mongoose";
import { connectDatabase } from "../config/database.js";
import { cleanupExpiredRoomData } from "../services/room-cleanup-service.js";

async function cleanExpiredData() {
  const connection = await connectDatabase();
  if (connection.status !== "connected") {
    throw new Error("MONGODB_URI is required to clean expired Atlas room data.");
  }

  const result = await cleanupExpiredRoomData();
  console.info("Expired room cleanup completed.", result);
}

cleanExpiredData()
  .catch((error) => {
    console.error("Expired room cleanup failed.", { name: error.name, code: error.code });
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
