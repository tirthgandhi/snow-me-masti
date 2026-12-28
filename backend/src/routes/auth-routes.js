import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  loginSchema,
  profileUpdateSchema,
  registerSchema,
} from "@snow-me-masti/shared";
import { asyncHandler } from "../middleware/async-handler.js";
import { AppError } from "../utils/app-error.js";

export function createAuthRouter(accountService, authMiddleware) {
  const router = express.Router();

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many account attempts. Please wait a few minutes and try again.",
      },
    }),
  });

  router.post("/auth/register", authLimiter, asyncHandler(async (req, res) => {
    const payload = registerSchema.parse(req.body || {});
    const account = await accountService.register(payload);
    res.status(201).json(account);
  }));

  router.post("/auth/login", authLimiter, asyncHandler(async (req, res) => {
    const payload = loginSchema.parse(req.body || {});
    const account = await accountService.login(payload);
    res.json(account);
  }));

  router.get("/auth/me", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    if (!accountService) throw new AppError("Accounts are not available.", 503, "ACCOUNTS_UNAVAILABLE");
    const account = await accountService.getAccountOrThrow(req.userId);
    res.json(account);
  }));

  router.patch("/profile", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    if (!accountService) throw new AppError("Accounts are not available.", 503, "ACCOUNTS_UNAVAILABLE");
    const { displayName } = profileUpdateSchema.parse(req.body || {});
    const profile = await accountService.updateDisplayName(req.userId, displayName);
    res.json({ profile });
  }));

  return router;
}
