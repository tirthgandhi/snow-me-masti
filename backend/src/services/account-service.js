import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  DEFAULT_LOADOUT,
  DEFAULT_OWNED_ITEMS,
  MAPS,
  SHOP_ITEMS,
  SHOP_ITEM_BY_ID,
  SHOP_SLOT_LABELS,
  STARTER_COINS,
  formatSpeedKmh,
  getMapById,
  xpProgress,
} from "@snow-me-masti/shared";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

export { STARTER_COINS } from "@snow-me-masti/shared";
const JWT_ISSUER = "snow-me-masti";
const VALID_LEADERBOARD_MODES = new Set(["all", "quick", "private", "trial"]);

/** ISO-8601 week key in UTC, e.g. 2026-W52. */
export function weekKey(date = new Date()) {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target - yearStart) / 86_400_000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function withProgress(profile) {
  if (!profile) return profile;
  return { ...profile, progress: xpProgress(profile.xp) };
}

function publicUser(user) {
  return {
    id: user.userId,
    email: user.email,
    username: user.username,
    createdAt: user.createdAt,
  };
}

export class AccountService {
  constructor(store, options = {}) {
    this.store = store;
    const fallbackSecret = env.NODE_ENV === "production"
      ? null
      : crypto.randomBytes(32).toString("hex");
    this.jwtSecret = options.jwtSecret || env.JWT_SECRET || fallbackSecret;
    if (!this.jwtSecret) throw new Error("JWT_SECRET is required in production.");
    this.tokenTtl = options.tokenTtl || "7d";
    this.bcryptRounds = options.bcryptRounds ?? (env.NODE_ENV === "test" ? 4 : 10);
  }

  // ---------- Tokens & auth ----------

  signToken(user) {
    return jwt.sign(
      { sub: user.userId, username: user.username },
      this.jwtSecret,
      { expiresIn: this.tokenTtl, issuer: JWT_ISSUER },
    );
  }

  verifyToken(token) {
    if (!token || typeof token !== "string") return null;
    try {
      const payload = jwt.verify(token, this.jwtSecret, { issuer: JWT_ISSUER });
      if (typeof payload?.sub !== "string" || !payload.sub) return null;
      return payload;
    } catch {
      return null;
    }
  }

  async register({ email, username, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim();
    const usernameLower = normalizedUsername.toLowerCase();

    if (await this.store.findUserByEmail(normalizedEmail)) {
      throw new AppError("An account with that email already exists.", 409, "EMAIL_TAKEN");
    }
    if (await this.store.findUserByUsername(usernameLower)) {
      throw new AppError("That username is already taken.", 409, "USERNAME_TAKEN");
    }

    const passwordHash = await bcrypt.hash(password, this.bcryptRounds);
    const userId = crypto.randomUUID();
    const user = {
      userId,
      email: normalizedEmail,
      username: normalizedUsername,
      usernameLower,
      passwordHash,
    };
    const profile = {
      displayName: normalizedUsername,
      coins: STARTER_COINS,
      loadout: { ...DEFAULT_LOADOUT },
    };
    const inventory = { items: [...DEFAULT_OWNED_ITEMS] };
    await this.store.createAccount({ user, profile, inventory });
    const account = await this.getAccountOrThrow(userId);
    return { token: this.signToken(user), ...account };
  }

  async login({ identifier, password }) {
    const value = identifier.trim().toLowerCase();
    const user = value.includes("@")
      ? await this.store.findUserByEmail(value)
      : await this.store.findUserByUsername(value);
    const matches = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !matches) {
      throw new AppError("Invalid email/username or password.", 401, "INVALID_CREDENTIALS");
    }
    const account = await this.getAccountOrThrow(user.userId);
    return { token: this.signToken(user), ...account };
  }

  // ---------- Accounts & profiles ----------

  async getAccount(userId) {
    const result = await this.store.getAccount(userId);
    if (!result) return null;
    const achievements = await this.store.getAchievements(userId);
    return {
      user: publicUser(result.user),
      profile: withProgress(result.profile),
      inventory: { items: result.inventory.items },
      achievements: achievements.map((entry) => ({
        achievementId: entry.achievementId,
        unlockedAt: entry.unlockedAt,
      })),
    };
  }

  async getAccountOrThrow(userId) {
    const account = await this.getAccount(userId);
    if (!account) throw new AppError("Account not found.", 404, "ACCOUNT_NOT_FOUND");
    return account;
  }

  async updateDisplayName(userId, displayName) {
    const profile = await this.store.updateProfileDisplayName(userId, displayName);
    return withProgress(profile);
  }

  async evaluateAchievements(userId, { wonMultiplayer = false } = {}) {
    const account = await this.store.getAccount(userId);
    if (!account) return [];
    const { profile, inventory } = account;
    const unlocked = new Set((await this.store.getAchievements(userId)).map((entry) => entry.achievementId));
    const candidates = [];
    if ((profile.races || 0) >= 1) candidates.push("first-race");
    if (wonMultiplayer) candidates.push("first-win");
    if ((profile.podiums || 0) >= 1) candidates.push("podium-finish");
    if (formatSpeedKmh(profile.bestSpeed || 0) >= 120) candidates.push("speed-demon");
    if ((profile.mapsPlayed?.length || 0) >= MAPS.length) candidates.push("globe-trotter");
    if ((profile.totalDriftMs || 0) >= 20_000) candidates.push("drift-master");
    const purchased = SHOP_ITEMS.filter(
      (item) => item.price > 0 && inventory.items.includes(item.id),
    ).length;
    if (purchased >= 5) candidates.push("collector");
    if ((profile.level || 1) >= 5) candidates.push("level-5");

    const newlyUnlocked = [];
    for (const achievementId of candidates) {
      if (unlocked.has(achievementId)) continue;
      const isNew = await this.store.unlockAchievement(userId, achievementId);
      if (isNew) newlyUnlocked.push(achievementId);
    }
    return newlyUnlocked;
  }

  // ---------- Shop ----------

  async getShop(userId = null) {
    let signedIn = false;
    let owned = [];
    let loadout = { ...DEFAULT_LOADOUT };
    let coins = 0;
    if (userId) {
      const account = await this.getAccountOrThrow(userId);
      signedIn = true;
      owned = account.inventory.items;
      loadout = { ...DEFAULT_LOADOUT, ...account.profile.loadout };
      coins = account.profile.coins;
    }
    const items = SHOP_ITEMS.map((item) => ({
      ...item,
      owned: signedIn ? owned.includes(item.id) : Boolean(item.default || item.price === 0),
      equipped: loadout[item.slot] === item.id,
    }));
    return { items, slots: SHOP_SLOT_LABELS, loadout, coins, signedIn };
  }

  async purchase(userId, itemId) {
    const item = SHOP_ITEM_BY_ID[itemId];
    if (!item) throw new AppError("Choose a valid shop item.", 400, "INVALID_ITEM");
    const { profile, inventory } = await this.store.purchaseItem(userId, item.id, item.price);
    const unlockedAchievements = await this.evaluateAchievements(userId);
    const fresh = await this.store.getAccount(userId);
    return {
      profile: withProgress(profile),
      inventory: { items: inventory.items },
      item: { ...item, owned: true, equipped: (fresh?.profile?.loadout || DEFAULT_LOADOUT)[item.slot] === item.id },
      unlockedAchievements,
    };
  }

  async equip(userId, itemId) {
    const item = SHOP_ITEM_BY_ID[itemId];
    if (!item) throw new AppError("Choose a valid shop item.", 400, "INVALID_ITEM");
    const account = await this.getAccountOrThrow(userId);
    if (!account.inventory.items.includes(itemId)) {
      throw new AppError("Buy that item before equipping it.", 403, "ITEM_NOT_OWNED");
    }
    const loadout = { ...DEFAULT_LOADOUT, ...account.profile.loadout, [item.slot]: item.id };
    const profile = await this.store.updateProfileLoadout(userId, loadout);
    return { profile: withProgress(profile), loadout };
  }

  // ---------- Friends ----------

  async getFriends(userId) {
    const friends = await this.store.getFriends(userId);
    return { friends };
  }

  async addFriend(userId, username) {
    const target = await this.store.findUserByUsername(username.trim().toLowerCase());
    if (!target) throw new AppError("No racer with that username was found.", 404, "RACER_NOT_FOUND");
    if (target.userId === userId) {
      throw new AppError("You can't add yourself as a friend.", 400, "CANNOT_FRIEND_SELF");
    }
    await this.store.addFriend(userId, target.userId);
    return this.getFriends(userId);
  }

  async removeFriend(userId, friendId) {
    await this.store.removeFriend(userId, friendId);
    return this.getFriends(userId);
  }

  // ---------- Race persistence & rewards ----------

  /**
   * Persists a finished ranked race, updates every signed-in racer's profile
   * (XP, coins, records, achievements) and refreshes leaderboard entries.
   * Guest-only seats are stored as part of the race archive but have no profile.
   */
  async recordRace(payload) {
    if (!payload || !payload.ranked) return { persisted: false, reason: "unranked" };

    const raceId = `race_${crypto.randomUUID()}`;
    const endedAt = new Date(payload.endedAt || Date.now());
    const startedAt = new Date(payload.startedAt || endedAt.getTime() - (payload.durationMs || 0));
    const raceDoc = {
      raceId,
      roomCode: payload.code,
      mode: payload.mode,
      ranked: true,
      mapId: payload.mapId,
      laps: payload.laps,
      hostName: payload.hostName || "Host",
      playerCount: payload.results.length,
      startedAt,
      endedAt,
      durationMs: Number(payload.durationMs) || 0,
    };

    const week = weekKey(endedAt);
    const resultDocs = [];
    const leaderboardEntries = [];
    let updatedProfiles = 0;

    for (const result of payload.results) {
      if (!result.userId) continue;
      const stats = result.stats || {};
      resultDocs.push({
        raceId,
        userId: result.userId,
        playerId: result.playerId,
        name: result.name,
        skaterId: result.skaterId,
        sledId: result.sledId || null,
        place: result.place,
        finishTime: result.finishTime ?? null,
        bestLap: result.bestLap ?? null,
        lapsCompleted: result.lapsCompleted || 0,
        dnf: Boolean(result.dnf),
        mode: payload.mode,
        mapId: payload.mapId,
        stats,
        xpAwarded: result.xp || 0,
        coinsAwarded: result.coins || 0,
        createdAt: endedAt,
      });

      const updatedProfile = await this.store.applyRaceStats(result.userId, {
        xp: result.xp || 0,
        coins: result.coins || 0,
        place: result.place,
        dnf: Boolean(result.dnf),
        finishTime: result.finishTime ?? null,
        mapId: payload.mapId,
        stats,
        mode: payload.mode,
      });
      updatedProfiles += 1;

      await this.evaluateAchievements(result.userId, {
        wonMultiplayer: payload.mode === "private"
          && result.place === 1
          && !result.dnf,
      });

      if (Number.isFinite(result.finishTime) && result.finishTime !== null) {
        for (const modeVariant of [payload.mode, "all"]) {
          for (const period of ["all-time", week]) {
            leaderboardEntries.push({
              board: "time",
              mapId: payload.mapId,
              mode: modeVariant,
              period,
              userId: result.userId,
              name: result.name,
              bestTime: result.finishTime,
              xp: updatedProfile.xp,
              updatedAt: endedAt,
            });
          }
        }
      }
    }

    const winner = payload.results.find((result) => !result.dnf && result.finishTime !== null);
    await this.store.saveRace(raceDoc);
    await this.store.saveRaceResults(resultDocs);
    await this.store.archiveRoom({
      roomCode: payload.code,
      raceId,
      mode: payload.mode,
      mapId: payload.mapId,
      laps: payload.laps,
      hostName: payload.hostName || "Host",
      playerCount: payload.results.length,
      winnerName: winner?.name || null,
      finishedAt: endedAt,
    });
    await this.store.upsertLeaderboardEntries(leaderboardEntries);

    return {
      persisted: true,
      raceId,
      updatedProfiles,
      leaderboardEntries: leaderboardEntries.length,
    };
  }

  // ---------- Leaderboards ----------

  async getLeaderboard({ mapId, scope = "global", mode = "all", userId = null } = {}) {
    const map = getMapById(mapId || MAPS[0].id);
    if (!map) throw new AppError("Choose a valid trail.", 400, "INVALID_MAP");
    const boardMode = VALID_LEADERBOARD_MODES.has(mode) ? mode : "all";
    if ((scope === "friends" || scope === "personal") && !userId) {
      throw new AppError("Sign in to view that leaderboard.", 401, "AUTH_REQUIRED");
    }

    const now = new Date();
    const week = weekKey(now);
    const period = scope === "weekly" ? week : "all-time";
    let userIds = null;
    if (scope === "personal") {
      userIds = [userId];
    } else if (scope === "friends") {
      const friends = await this.store.getFriends(userId);
      userIds = [userId, ...friends.map((friend) => friend.userId)];
    }

    const raw = await this.store.queryLeaderboard({
      mapId: map.id,
      mode: boardMode,
      period,
      userIds,
      limit: scope === "personal" ? 1 : 50,
      board: "time",
    });
    const entries = raw.map((entry, index) => ({
      rank: index + 1,
      userId: entry.userId,
      name: entry.name,
      bestTime: entry.bestTime,
      xp: entry.xp || 0,
      updatedAt: entry.updatedAt,
    }));

    let personalBest = null;
    let recent = [];
    if (scope === "personal") {
      personalBest = entries[0] || null;
      const runs = await this.store.getRecentResults(userId, { mapId: map.id, mode: boardMode, limit: 8 });
      recent = runs.map((run) => ({
        raceId: run.raceId,
        place: run.place,
        finishTime: run.finishTime,
        bestLap: run.bestLap,
        mode: run.mode,
        createdAt: run.createdAt,
      }));
    }

    return {
      mapId: map.id,
      mapName: map.name,
      scope,
      mode: boardMode,
      period,
      weekKey: week,
      entries,
      personalBest,
      recent,
      updatedAt: now.toISOString(),
    };
  }
}
