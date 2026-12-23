import { createServer } from "node:http";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { initializeSocketServer } from "./sockets/index.js";
import { logger } from "./utils/logger.js";

const app = createApp();
const httpServer = createServer(app);
initializeSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  logger.info(`SNOW ME MASTI API listening on port ${env.PORT}.`);

  connectDatabase()
    .then(({ status }) => {
      logger.info(`MongoDB connection status: ${status}.`);
    })
    .catch((error) => {
      logger.error("MongoDB connection failed; readiness remains degraded.", error);
    });
});

function shutDown(signal) {
  logger.info(`Received ${signal}; shutting down.`);
  httpServer.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutDown("SIGINT"));
process.on("SIGTERM", () => shutDown("SIGTERM"));
