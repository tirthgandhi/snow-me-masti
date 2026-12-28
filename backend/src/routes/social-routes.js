import express from "express";
import {
  friendRequestSchema,
  leaderboardQuerySchema,
} from "@snow-me-masti/shared";
import { asyncHandler } from "../middleware/async-handler.js";
import { AppError } from "../utils/app-error.js";

export function createSocialRouter(accountService, authMiddleware) {
  const router = express.Router();

  function ensureAccounts() {
    if (!accountService) throw new AppError("Accounts are not available.", 503, "ACCOUNTS_UNAVAILABLE");
  }

  router.get("/friends", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    res.json(await accountService.getFriends(req.userId));
  }));

  router.post("/friends", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    const { username } = friendRequestSchema.parse(req.body || {});
    res.status(201).json(await accountService.addFriend(req.userId, username));
  }));

  router.delete("/friends/:friendId", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    const friendId = String(req.params.friendId || "").trim();
    if (!friendId) throw new AppError("Choose a friend to remove.", 400, "INVALID_FRIEND");
    res.json(await accountService.removeFriend(req.userId, friendId));
  }));

  router.get("/leaderboards", authMiddleware.optionalAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    const query = leaderboardQuerySchema.parse(req.query || {});
    res.json(await accountService.getLeaderboard({
      mapId: query.mapId,
      scope: query.scope,
      mode: query.mode,
      userId: req.userId || null,
    }));
  }));

  return router;
}
