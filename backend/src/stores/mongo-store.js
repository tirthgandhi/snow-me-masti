import mongoose from "mongoose";
import { levelFromXp } from "@snow-me-masti/shared";
import { buildModels } from "../db/models.js";
import { AppError } from "../utils/app-error.js";

function clean(doc) {
  if (!doc) return doc;
  const { _id, __v, ...rest } = doc;
  return rest;
}

/**
 * MongoDB Atlas implementation of the account/race store.
 */
export class MongoStore {
  constructor(uri, options = {}) {
    this.mode = "mongo";
    this.uri = uri;
    this.dbName = options.dbName || null;
    this.serverSelectionTimeoutMS = options.serverSelectionTimeoutMS ?? 8_000;
    this.connection = null;
    this.models = null;
  }

  async init() {
    const options = { serverSelectionTimeoutMS: this.serverSelectionTimeoutMS };
    if (this.dbName) options.dbName = this.dbName;
    this.connection = mongoose.createConnection(this.uri, options);
    await this.connection.asPromise();
    this.models = buildModels(this.connection);
    await Promise.all(Object.values(this.models).map((model) => model.init()));
  }

  async close() {
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
      this.models = null;
    }
  }

  async findUserByEmail(email) {
    const user = await this.models.User.findOne({ email: String(email || "").toLowerCase() }).lean();
    return clean(user);
  }

  async findUserByUsername(usernameLower) {
    const user = await this.models.User.findOne({ usernameLower: String(usernameLower || "").toLowerCase() }).lean();
    return clean(user);
  }

  async findUserById(userId) {
    const user = await this.models.User.findOne({ userId }).lean();
    return clean(user);
  }

  async createAccount({ user, profile, inventory }) {
    try {
      await this.models.User.create(user);
      await this.models.Profile.create({
        userId: user.userId,
        displayName: profile.displayName,
        coins: profile.coins ?? 150,
        loadout: profile.loadout,
      });
      await this.models.Inventory.create({ userId: user.userId, items: inventory.items });
    } catch (error) {
      await Promise.allSettled([
        this.models.User.deleteOne({ userId: user.userId }),
        this.models.Profile.deleteOne({ userId: user.userId }),
        this.models.Inventory.deleteOne({ userId: user.userId }),
      ]);
      if (error?.code === 11000) {
        const detail = String(error.message || "");
        if (detail.includes("email")) throw new AppError("An account with that email already exists.", 409, "EMAIL_TAKEN");
        if (detail.includes("username")) throw new AppError("That username is already taken.", 409, "USERNAME_TAKEN");
        throw new AppError("That account already exists.", 409, "ACCOUNT_EXISTS");
      }
      throw error;
    }
  }

  async getAccount(userId) {
    const [user, profile, inventory] = await Promise.all([
      this.models.User.findOne({ userId }).lean(),
      this.models.Profile.findOne({ userId }).lean(),
      this.models.Inventory.findOne({ userId }).lean(),
    ]);
    if (!user || !profile || !inventory) return null;
    return { user: clean(user), profile: clean(profile), inventory: clean(inventory) };
  }

  async updateProfileDisplayName(userId, displayName) {
    const profile = await this.models.Profile.findOneAndUpdate(
      { userId },
      { $set: { displayName } },
      { returnDocument: "after" },
    ).lean();
    if (!profile) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    return clean(profile);
  }

  async updateProfileLoadout(userId, loadout) {
    const profile = await this.models.Profile.findOneAndUpdate(
      { userId },
      { $set: { loadout } },
      { returnDocument: "after" },
    ).lean();
    if (!profile) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    return clean(profile);
  }

  async purchaseItem(userId, itemId, price) {
    const inventory = await this.models.Inventory.findOne({ userId }).lean();
    if (!inventory) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");
    if (inventory.items.includes(itemId)) {
      throw new AppError("You already own that item.", 409, "ALREADY_OWNED");
    }
    const profile = await this.models.Profile.findOneAndUpdate(
      { userId, coins: { $gte: price } },
      { $inc: { coins: -price } },
      { returnDocument: "after" },
    ).lean();
    if (!profile) {
      throw new AppError("Not enough coins for that item yet. Win races to earn more.", 400, "INSUFFICIENT_COINS");
    }
    await this.models.Inventory.updateOne({ userId }, { $addToSet: { items: itemId } });
    const updatedInventory = await this.models.Inventory.findOne({ userId }).lean();
    return { profile: clean(profile), inventory: clean(updatedInventory) };
  }

  async addFriend(userId, friendId) {
    await Promise.all([
      this.models.Profile.updateOne({ userId }, { $addToSet: { friends: friendId } }),
      this.models.Profile.updateOne({ userId: friendId }, { $addToSet: { friends: userId } }),
    ]);
  }

  async removeFriend(userId, friendId) {
    await Promise.all([
      this.models.Profile.updateOne({ userId }, { $pull: { friends: friendId } }),
      this.models.Profile.updateOne({ userId: friendId }, { $pull: { friends: userId } }),
    ]);
  }

  async getFriends(userId) {
    const mine = await this.models.Profile.findOne({ userId }).lean();
    if (!mine || !mine.friends?.length) return [];
    const friends = await this.models.Profile.find({ userId: { $in: mine.friends } }).lean();
    return friends.map((profile) => ({
      userId: profile.userId,
      displayName: profile.displayName,
      xp: profile.xp,
      level: profile.level,
    }));
  }

  async unlockAchievement(userId, achievementId, unlockedAt = new Date()) {
    const result = await this.models.Achievement.updateOne(
      { userId, achievementId },
      { $setOnInsert: { userId, achievementId, unlockedAt } },
      { upsert: true },
    );
    await this.models.Profile.updateOne({ userId }, { $addToSet: { achievements: achievementId } });
    return (result.upsertedCount ?? 0) > 0;
  }

  async getAchievements(userId) {
    const docs = await this.models.Achievement.find({ userId }).sort({ unlockedAt: -1 }).lean();
    return docs.map((doc) => ({
      userId: doc.userId,
      achievementId: doc.achievementId,
      unlockedAt: doc.unlockedAt,
    }));
  }

  async applyRaceStats(userId, update) {
    const stats = update.stats || {};
    const inc = {
      xp: Number(update.xp) || 0,
      coins: Number(update.coins) || 0,
      races: 1,
      podiums: update.place <= 3 ? 1 : 0,
      wins: update.place === 1 ? 1 : 0,
      losses: update.place === 1 ? 0 : 1,
      dnf: update.dnf ? 1 : 0,
      totalDistance: Number(stats.distance) || 0,
      totalDriftMs: Number(stats.driftMs) || 0,
    };
    const updateDoc = {
      $inc: inc,
      $max: { bestSpeed: Number(stats.topSpeed) || 0 },
      $addToSet: { mapsPlayed: update.mapId },
    };
    if (Number.isFinite(update.finishTime) && update.finishTime !== null) {
      updateDoc.$min = { [`bestTimes.${update.mapId}`]: update.finishTime };
    }
    let profile = await this.models.Profile.findOneAndUpdate(
      { userId },
      updateDoc,
      { returnDocument: "after" },
    ).lean();
    if (!profile) throw new AppError("Profile not found.", 404, "ACCOUNT_NOT_FOUND");

    const level = levelFromXp(profile.xp || 0);
    if (profile.level !== level) {
      await this.models.Profile.updateOne({ userId }, { $set: { level } });
      profile = { ...profile, level };
    }
    return clean(profile);
  }

  async saveRace(race) {
    await this.models.Race.create(race);
  }

  async saveRaceResults(results) {
    if (!results.length) return;
    await this.models.RaceResult.insertMany(results, { ordered: false });
  }

  async archiveRoom(room) {
    await this.models.Room.create(room);
  }

  async upsertLeaderboardEntries(entries) {
    if (!entries.length) return;
    const operations = entries.map((entry) => ({
      updateOne: {
        filter: {
          board: entry.board || "time",
          mapId: entry.mapId,
          mode: entry.mode,
          period: entry.period,
          userId: entry.userId,
        },
        update: {
          $min: { bestTime: entry.bestTime },
          $max: { xp: entry.xp || 0 },
          $set: { name: entry.name, updatedAt: entry.updatedAt || new Date() },
        },
        upsert: true,
      },
    }));
    await this.models.LeaderboardEntry.bulkWrite(operations, { ordered: false });
  }

  async queryLeaderboard({ mapId, mode, period, userIds = null, limit = 50, board = "time" }) {
    const filter = { board, mapId, mode, period };
    if (userIds) filter.userId = { $in: userIds };
    const entries = await this.models.LeaderboardEntry.find(filter)
      .sort({ bestTime: 1, updatedAt: 1 })
      .limit(limit)
      .lean();
    return entries.map(clean);
  }

  async getRecentResults(userId, { mapId, mode = "all", limit = 8 } = {}) {
    const filter = { userId, mapId, finishTime: { $ne: null } };
    if (mode !== "all") filter.mode = mode;
    const docs = await this.models.RaceResult.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return docs.map(clean);
  }
}
