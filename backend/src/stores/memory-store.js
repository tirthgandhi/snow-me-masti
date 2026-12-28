import { STARTER_COINS, levelFromXp } from "@snow-me-masti/shared";
import { AppError } from "../utils/app-error.js";

const clone = (value) => (value === undefined ? undefined : structuredClone(value));

/**
 * In-process implementation of the account store. Used by tests and as a
 * development fallback when MongoDB is not configured. Production refuses
 * to start without MongoDB (see server.js).
 */
export class MemoryStore {
  constructor() {
    this.mode = "memory";
    this.users = new Map();
    this.usersByEmail = new Map();
    this.usersByUsername = new Map();
    this.profiles = new Map();
    this.inventories = new Map();
    this.achievements = new Map();
    this.races = new Map();
    this.results = [];
    this.roomsArchive = [];
    this.leaderboards = new Map();
  }

  async init() {}
  async close() {}

  async findUserByEmail(email) {
    const id = this.usersByEmail.get(String(email || "").toLowerCase());
    return id ? clone(this.users.get(id)) : null;
  }

  async findUserByUsername(usernameLower) {
    const id = this.usersByUsername.get(String(usernameLower || "").toLowerCase());
    return id ? clone(this.users.get(id)) : null;
  }

  async findUserById(userId) {
    return clone(this.users.get(userId) || null);
  }

  async createAccount({ user, profile, inventory }) {
    if (this.usersByEmail.has(user.email)) {
      throw new AppError("An account with that email already exists.", 409, "EMAIL_TAKEN");
    }
    if (this.usersByUsername.has(user.usernameLower)) {
      throw new AppError("That username is already taken.", 409, "USERNAME_TAKEN");
    }
    const now = new Date();
    const storedUser = { ...clone(user), createdAt: now, updatedAt: now };
    const storedProfile = {
      userId: user.userId,
      displayName: profile.displayName,
      xp: 0,
      level: 1,
      coins: profile.coins ?? STARTER_COINS,
      races: 0,
      wins: 0,
      podiums: 0,
      losses: 0,
      dnf: 0,
      totalDistance: 0,
      totalDriftMs: 0,
      bestSpeed: 0,
      bestTimes: {},
      mapsPlayed: [],
      achievements: [],
      loadout: clone(profile.loadout),
      friends: [],
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(storedUser.userId, storedUser);
    this.usersByEmail.set(storedUser.email, storedUser.userId);
    this.usersByUsername.set(storedUser.usernameLower, storedUser.userId);
    this.profiles.set(storedUser.userId, storedProfile);
    this.inventories.set(storedUser.userId, { userId: storedUser.userId, items: [...inventory.items] });
  }

  async getAccount(userId) {
    const user = this.users.get(userId);
    const profile = this.profiles.get(userId);
    const inventory = this.inventories.get(userId);
    if (!user || !profile || !inventory) return null;
    return {
      user: clone(user),
      profile: clone(profile),
      inventory: clone(inventory),
    };
  }

  async updateProfileDisplayName(userId, displayName) {
    const profile = this.profiles.get(userId);
    if (!profile) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    profile.displayName = displayName;
    profile.updatedAt = new Date();
    return clone(profile);
  }

  async updateProfileLoadout(userId, loadout) {
    const profile = this.profiles.get(userId);
    if (!profile) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    profile.loadout = { ...loadout };
    profile.updatedAt = new Date();
    return clone(profile);
  }

  async purchaseItem(userId, itemId, price) {
    const profile = this.profiles.get(userId);
    const inventory = this.inventories.get(userId);
    if (!profile || !inventory) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    if (inventory.items.includes(itemId)) {
      throw new AppError("You already own that item.", 409, "ALREADY_OWNED");
    }
    if (profile.coins < price) {
      throw new AppError("Not enough coins for that item yet. Win races to earn more.", 400, "INSUFFICIENT_COINS");
    }
    profile.coins -= price;
    profile.updatedAt = new Date();
    inventory.items.push(itemId);
    return { profile: clone(profile), inventory: clone(inventory) };
  }

  async addFriend(userId, friendId) {
    const mine = this.profiles.get(userId);
    const theirs = this.profiles.get(friendId);
    if (!mine || !theirs) throw new AppError("Racer not found.", 404, "ACCOUNT_NOT_FOUND");
    if (!mine.friends.includes(friendId)) mine.friends.push(friendId);
    if (!theirs.friends.includes(userId)) theirs.friends.push(userId);
  }

  async removeFriend(userId, friendId) {
    const mine = this.profiles.get(userId);
    const theirs = this.profiles.get(friendId);
    if (mine) mine.friends = mine.friends.filter((id) => id !== friendId);
    if (theirs) theirs.friends = theirs.friends.filter((id) => id !== userId);
  }

  async getFriends(userId) {
    const mine = this.profiles.get(userId);
    if (!mine) return [];
    return mine.friends
      .map((id) => this.profiles.get(id))
      .filter(Boolean)
      .map((profile) => ({
        userId: profile.userId,
        displayName: profile.displayName,
        xp: profile.xp,
        level: profile.level,
      }));
  }

  async unlockAchievement(userId, achievementId, unlockedAt = new Date()) {
    const key = `${userId}:${achievementId}`;
    const newlyUnlocked = !this.achievements.has(key);
    if (newlyUnlocked) {
      this.achievements.set(key, { userId, achievementId, unlockedAt });
    }
    const profile = this.profiles.get(userId);
    if (profile && !profile.achievements.includes(achievementId)) {
      profile.achievements.push(achievementId);
    }
    return newlyUnlocked;
  }

  async getAchievements(userId) {
    return [...this.achievements.values()]
      .filter((entry) => entry.userId === userId)
      .sort((a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt))
      .map(clone);
  }

  async applyRaceStats(userId, update) {
    const profile = this.profiles.get(userId);
    if (!profile) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    const stats = update.stats || {};
    profile.xp = Math.max(0, (profile.xp || 0) + (update.xp || 0));
    profile.level = levelFromXp(profile.xp);
    profile.coins = Math.max(0, (profile.coins || 0) + (update.coins || 0));
    profile.races = (profile.races || 0) + 1;
    if (update.place <= 3) profile.podiums = (profile.podiums || 0) + 1;
    if (update.place === 1) profile.wins = (profile.wins || 0) + 1;
    else profile.losses = (profile.losses || 0) + 1;
    if (update.dnf) profile.dnf = (profile.dnf || 0) + 1;
    profile.totalDistance = (profile.totalDistance || 0) + (Number(stats.distance) || 0);
    profile.totalDriftMs = (profile.totalDriftMs || 0) + (Number(stats.driftMs) || 0);
    profile.bestSpeed = Math.max(profile.bestSpeed || 0, Number(stats.topSpeed) || 0);
    if (!profile.bestTimes) profile.bestTimes = {};
    if (Number.isFinite(update.finishTime) && update.finishTime !== null) {
      const existing = profile.bestTimes[update.mapId];
      if (!Number.isFinite(existing) || update.finishTime < existing) {
        profile.bestTimes[update.mapId] = update.finishTime;
      }
    }
    if (!profile.mapsPlayed.includes(update.mapId)) profile.mapsPlayed.push(update.mapId);
    profile.updatedAt = new Date();
    return clone(profile);
  }

  async saveRace(race) {
    this.races.set(race.raceId, clone(race));
  }

  async saveRaceResults(results) {
    for (const result of results) this.results.push(clone(result));
  }

  async archiveRoom(room) {
    this.roomsArchive.push(clone(room));
  }

  async upsertLeaderboardEntries(entries) {
    for (const entry of entries) {
      const key = [entry.board || "time", entry.mapId, entry.mode, entry.period, entry.userId].join("|");
      const existing = this.leaderboards.get(key);
      if (existing) {
        existing.bestTime = Math.min(existing.bestTime, entry.bestTime);
        existing.name = entry.name;
        existing.xp = Math.max(existing.xp || 0, entry.xp || 0);
        existing.updatedAt = entry.updatedAt || new Date();
      } else {
        this.leaderboards.set(key, {
          board: entry.board || "time",
          mapId: entry.mapId,
          mode: entry.mode,
          period: entry.period,
          userId: entry.userId,
          name: entry.name,
          bestTime: entry.bestTime,
          xp: entry.xp || 0,
          updatedAt: entry.updatedAt || new Date(),
        });
      }
    }
  }

  async queryLeaderboard({ mapId, mode, period, userIds = null, limit = 50, board = "time" }) {
    const allowed = userIds ? new Set(userIds) : null;
    return [...this.leaderboards.values()]
      .filter((entry) => entry.board === board
        && entry.mapId === mapId
        && entry.mode === mode
        && entry.period === period
        && (!allowed || allowed.has(entry.userId)))
      .sort((a, b) => a.bestTime - b.bestTime || new Date(a.updatedAt) - new Date(b.updatedAt))
      .slice(0, limit)
      .map(clone);
  }

  async getRecentResults(userId, { mapId, mode = "all", limit = 8 } = {}) {
    return this.results
      .filter((result) => result.userId === userId
        && result.mapId === mapId
        && result.finishTime !== null
        && result.finishTime !== undefined
        && (mode === "all" || result.mode === mode))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit)
      .map(clone);
  }
}
