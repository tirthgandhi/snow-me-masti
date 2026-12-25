import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { isOriginAllowed } from "./sockets/index.js";
import { AppError } from "./utils/app-error.js";
import { createHealthController } from "./controllers/health-controller.js";

export function createApp(manager = null) {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new AppError("Origin is not allowed.", 403, "CORS_ORIGIN_DENIED"));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: "32kb" }));

  const getHealth = createHealthController(manager);
  app.get("/api/health", getHealth);
  app.get("/api/rooms/:code", (req, res) => {
    const summary = manager?.getRoomSummary(req.params.code);
    if (!summary) {
      return res.status(404).json({
        exists: false,
        error: { code: "ROOM_NOT_FOUND", message: "Room not found. Check the 5-character code." },
      });
    }
    return res.json({ exists: true, room: summary });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export { env };
