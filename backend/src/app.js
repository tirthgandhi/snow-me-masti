import cors from "cors";
import express from "express";
import helmet from "helmet";
import { MAPS, RACE_CONFIG, ROOM_CODE_LENGTH } from "@snow-me-masti/shared";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { isOriginAllowed } from "./sockets/index.js";
import { AppError } from "./utils/app-error.js";
import { createHealthController } from "./controllers/health-controller.js";
import { createAuthRouter } from "./routes/auth-routes.js";
import { createShopRouter } from "./routes/shop-routes.js";
import { createSocialRouter } from "./routes/social-routes.js";

export function createApp(manager = null, options = {}) {
  const accountService = options.accountService || null;
  const authMiddleware = createAuthMiddleware(accountService);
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

  app.get("/api/maps", (_req, res) => {
    res.json({
      maps: MAPS.map((map) => ({
        id: map.id,
        name: map.name,
        tagline: map.tagline,
        difficulty: map.difficulty,
        laps: map.laps,
        envType: map.envType,
        weather: map.weather,
        theme: map.theme,
      })),
      maxPlayers: RACE_CONFIG.MAX_PLAYERS,
      roomCodeLength: ROOM_CODE_LENGTH,
    });
  });

  // Rooms are invite-only: there is no public lobby listing or discovery endpoint.
  app.get("/api/rooms", (_req, res) => {
    res.status(404).json({
      error: {
        code: "ROOM_DISCOVERY_DISABLED",
        message: "Room browsing is disabled. Join with a unique room code shared by the host.",
      },
    });
  });

  app.get("/api/rooms/:code", (req, res) => {
    const summary = manager?.getRoomSummary(req.params.code);
    if (!summary) {
      return res.status(404).json({
        exists: false,
        error: { code: "ROOM_NOT_FOUND", message: "Room not found. It may have finished and been cleared from memory." },
      });
    }
    return res.json({ exists: true, room: summary });
  });

  app.use("/api", createAuthRouter(accountService, authMiddleware));
  app.use("/api", createShopRouter(accountService, authMiddleware));
  app.use("/api", createSocialRouter(accountService, authMiddleware));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export { env };
