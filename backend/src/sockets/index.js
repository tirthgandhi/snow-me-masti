import { Server } from "socket.io";
import { SOCKET_EVENTS } from "@snow-me-masti/shared";
import { env } from "../config/env.js";
import { authenticateSocket } from "./authenticate-socket.js";
import { logger } from "../utils/logger.js";

export function initializeSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use(authenticateSocket);
  io.on(SOCKET_EVENTS.CONNECTION, (socket) => {
    logger.info("Authenticated socket connected.", { userId: socket.data.userId });
    socket.on(SOCKET_EVENTS.DISCONNECT, (reason) => {
      logger.info("Socket disconnected.", { userId: socket.data.userId, reason });
    });
  });

  return io;
}
