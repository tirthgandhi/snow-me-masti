import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { AccountService } from "./services/account-service.js";
import { RoomManager } from "./services/room-manager.js";
import { initializeSocketServer } from "./sockets/index.js";
import { MemoryStore } from "./stores/memory-store.js";
import { MongoStore } from "./stores/mongo-store.js";
import { logger } from "./utils/logger.js";

async function pickStore() {
  if (env.MONGODB_URI) {
    const store = new MongoStore(env.MONGODB_URI, { dbName: env.MONGODB_DB });
    try {
      await store.init();
      logger.info("Connected to MongoDB Atlas for accounts, races and leaderboards.");
      return store;
    } catch (error) {
      if (env.NODE_ENV === "production") throw error;
      logger.error("MongoDB connection failed; falling back to in-memory accounts (non-production only).", error);
    }
  }
  if (env.NODE_ENV === "production") {
    throw new Error("MONGODB_URI is required in production.");
  }
  logger.info("Using in-memory account store (no MONGODB_URI configured).");
  return new MemoryStore();
}

async function main() {
  const store = await pickStore();
  const accountService = new AccountService(store);
  const manager = new RoomManager(null, {
    onRaceFinished: (payload) => accountService.recordRace(payload),
  });
  const app = createApp(manager, { accountService });
  const httpServer = createServer(app);
  initializeSocketServer(httpServer, manager, { accountService });

  httpServer.listen(env.PORT, "0.0.0.0", () => {
    logger.info(`SNOW ME MASTI racing server listening on port ${env.PORT}.`);
  });

  let shuttingDown = false;
  function shutDown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}; shutting down.`);
    manager.dispose();
    httpServer.close(() => {
      Promise.resolve(store.close?.()).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 4000).unref();
  }

  process.on("SIGINT", () => shutDown("SIGINT"));
  process.on("SIGTERM", () => shutDown("SIGTERM"));
}

main().catch((error) => {
  logger.error("Server failed to start.", error);
  process.exit(1);
});
