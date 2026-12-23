import { getDatabaseStatus } from "../config/database.js";

export function getHealth(_req, res) {
  const database = getDatabaseStatus();
  const ready = database === "connected";

  return res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "degraded",
    service: "snow-me-masti-api",
    database,
    timestamp: new Date().toISOString(),
  });
}
