import mongoose from "mongoose";
import { connectDatabase } from "../config/database.js";

async function verifyDatabase() {
  const connection = await connectDatabase();
  if (connection.status !== "connected") {
    throw new Error("MONGODB_URI is required to verify the Atlas database.");
  }

  const ping = await mongoose.connection.db.admin().command({ ping: 1 });
  if (ping.ok !== 1) {
    throw new Error("MongoDB Atlas ping failed.");
  }

  console.info(`MongoDB Atlas connection verified for database "${mongoose.connection.name}".`);
}

verifyDatabase()
  .catch((error) => {
    console.error("Database verification failed.", { name: error.name, code: error.code });
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
