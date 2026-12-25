import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { RoomManager } from "./services/room-manager.js";
import { initializeSocketServer } from "./sockets/index.js";
import { logger } from "./utils/logger.js";

const manager = new RoomManager(null);
const app = createApp(manager);
const httpServer = createServer(app);
initializeSocketServer(httpServer, manager);

httpServer.listen(env.PORT, "0.0.0.0", () => {
  logger.info(`SCATTER MASTI multiplayer server listening on port ${env.PORT}.`);
});

function shutDown(signal) {
  logger.info(`Received ${signal}; shutting down.`);
  manager.dispose();
  httpServer.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutDown("SIGINT"));
process.on("SIGTERM", () => shutDown("SIGTERM"));
