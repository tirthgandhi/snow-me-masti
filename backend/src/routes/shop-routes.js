import express from "express";
import { shopEquipSchema, shopPurchaseSchema } from "@snow-me-masti/shared";
import { asyncHandler } from "../middleware/async-handler.js";
import { AppError } from "../utils/app-error.js";

export function createShopRouter(accountService, authMiddleware) {
  const router = express.Router();

  function ensureAccounts() {
    if (!accountService) throw new AppError("Accounts are not available.", 503, "ACCOUNTS_UNAVAILABLE");
  }

  router.get("/shop", authMiddleware.optionalAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    const shop = await accountService.getShop(req.userId || null);
    res.json(shop);
  }));

  router.post("/shop/buy", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    const { itemId } = shopPurchaseSchema.parse(req.body || {});
    const result = await accountService.purchase(req.userId, itemId);
    res.json(result);
  }));

  router.post("/shop/equip", authMiddleware.requireAuth, asyncHandler(async (req, res) => {
    ensureAccounts();
    const { itemId } = shopEquipSchema.parse(req.body || {});
    const result = await accountService.equip(req.userId, itemId);
    res.json(result);
  }));

  return router;
}
