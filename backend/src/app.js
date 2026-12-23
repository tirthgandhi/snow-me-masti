import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { apiRateLimiter } from "./middleware/rate-limiter.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import healthRoutes from "./routes/health-routes.js";
import { AppError } from "./utils/app-error.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      if (origin === env.CLIENT_URL) {
        return callback(null, true);
      }
      return callback(new AppError("Origin is not allowed.", 403, "CORS_ORIGIN_DENIED"));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: "32kb" }));
  app.use("/api", apiRateLimiter);
  app.use("/api", healthRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
