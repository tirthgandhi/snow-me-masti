import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app.js";
import { AccountService, weekKey } from "../src/services/account-service.js";
import { RoomManager } from "../src/services/room-manager.js";
import { MemoryStore } from "../src/stores/memory-store.js";

async function startApi() {
  const manager = new RoomManager(null, { autoTick: false });
  const store = new MemoryStore();
  const accountService = new AccountService(store, { jwtSecret: "test-secret-that-is-long-enough" });
  const app = createApp(manager, { accountService });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = async () => {
    manager.dispose();
    await store.close();
    await new Promise((resolve) => server.close(resolve));
  };
  return { base, manager, store, accountService, close };
}

async function api(base, path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}

test("auth, profile, shop, friends and leaderboard REST flows persist with JWT protection", async () => {
  const ctx = await startApi();
  try {
    const short = await api(ctx.base, "/api/auth/register", {
      method: "POST",
      body: { email: "bad", username: "x", password: "123" },
    });
    assert.equal(short.status, 400);
    assert.equal(short.data.error.code, "VALIDATION_ERROR");

    const tirth = await api(ctx.base, "/api/auth/register", {
      method: "POST",
      body: { email: "Tirth@Example.com", username: "Tirth", password: "snowy-pass-1" },
    });
    assert.equal(tirth.status, 201);
    assert.ok(tirth.data.token);
    assert.equal(tirth.data.user.email, "tirth@example.com");
    assert.equal(tirth.data.profile.coins, 500);
    assert.equal(tirth.data.profile.level, 1);
    assert.equal(tirth.data.profile.progress.percent, 0);
    assert.equal(JSON.stringify(tirth.data).includes("passwordHash"), false, "never leak hashes");

    const duplicate = await api(ctx.base, "/api/auth/register", {
      method: "POST",
      body: { email: "tirth@example.com", username: "Other", password: "snowy-pass-1" },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.data.error.code, "EMAIL_TAKEN");

    const badLogin = await api(ctx.base, "/api/auth/login", {
      method: "POST",
      body: { identifier: "tirth", password: "wrong-password" },
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.data.error.code, "INVALID_CREDENTIALS");

    const login = await api(ctx.base, "/api/auth/login", {
      method: "POST",
      body: { identifier: "tirth", password: "snowy-pass-1" },
    });
    assert.equal(login.status, 200);
    const token = login.data.token;

    assert.equal((await api(ctx.base, "/api/auth/me")).status, 401);
    assert.equal((await api(ctx.base, "/api/auth/me", { token: "garbage" })).status, 401);
    const me = await api(ctx.base, "/api/auth/me", { token });
    assert.equal(me.status, 200);
    assert.equal(me.data.profile.displayName, "Tirth");

    const renamed = await api(ctx.base, "/api/profile", {
      method: "PATCH",
      token,
      body: { displayName: "Powder_Tirth" },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.profile.displayName, "Powder_Tirth");

    const guestShop = await api(ctx.base, "/api/shop");
    assert.equal(guestShop.data.signedIn, false);
    assert.ok(guestShop.data.items.length >= 20);

    // Starter coins are not enough for the 700-coin chrome skin.
    const tooPricey = await api(ctx.base, "/api/shop/buy", {
      method: "POST",
      token,
      body: { itemId: "aurora-chrome" },
    });
    assert.equal(tooPricey.status, 400);
    assert.equal(tooPricey.data.error.code, "INSUFFICIENT_COINS");

    const bought = await api(ctx.base, "/api/shop/buy", {
      method: "POST",
      token,
      body: { itemId: "candy-cane" },
    });
    assert.equal(bought.status, 200);
    assert.equal(bought.data.profile.coins, 150);
    assert.ok(bought.data.inventory.items.includes("candy-cane"));

    const doubleBuy = await api(ctx.base, "/api/shop/buy", {
      method: "POST",
      token,
      body: { itemId: "candy-cane" },
    });
    assert.equal(doubleBuy.status, 409);
    assert.equal(doubleBuy.data.error.code, "ALREADY_OWNED");

    const equipped = await api(ctx.base, "/api/shop/equip", {
      method: "POST",
      token,
      body: { itemId: "candy-cane" },
    });
    assert.equal(equipped.status, 200);
    assert.equal(equipped.data.loadout.sledSkin, "candy-cane");

    const notOwned = await api(ctx.base, "/api/shop/equip", {
      method: "POST",
      token,
      body: { itemId: "aurora-jacket" },
    });
    assert.equal(notOwned.status, 403);
    assert.equal(notOwned.data.error.code, "ITEM_NOT_OWNED");

    const invalidItem = await api(ctx.base, "/api/shop/buy", {
      method: "POST",
      token,
      body: { itemId: "totally-fake" },
    });
    assert.equal(invalidItem.status, 400);

    const maya = await api(ctx.base, "/api/auth/register", {
      method: "POST",
      body: { email: "maya@example.com", username: "Maya", password: "frosty-pass-2" },
    });
    const mayaToken = maya.data.token;

    assert.equal((await api(ctx.base, "/api/friends", { token })).data.friends.length, 0);
    const added = await api(ctx.base, "/api/friends", {
      method: "POST",
      token,
      body: { username: "maya" },
    });
    assert.equal(added.status, 201);
    assert.equal(added.data.friends.length, 1);
    assert.equal(added.data.friends[0].displayName, "Maya");
    const self = await api(ctx.base, "/api/friends", {
      method: "POST",
      token,
      body: { username: "tirth" },
    });
    assert.equal(self.status, 400);
    const unknown = await api(ctx.base, "/api/friends", {
      method: "POST",
      token,
      body: { username: "nobody_here" },
    });
    assert.equal(unknown.status, 404);

    // No races have been recorded yet, so the boards are empty rather than fake.
    const board = await api(ctx.base, "/api/leaderboards?mapId=alpine-mountain-rush");
    assert.equal(board.status, 200);
    assert.equal(board.data.entries.length, 0);
    assert.equal((await api(ctx.base, "/api/leaderboards?scope=friends")).status, 401);
    assert.equal((await api(ctx.base, "/api/leaderboards?scope=friends", { token: mayaToken })).data.entries.length, 0);

    // Persist a ranked race through the same hook the race server calls.
    const tirthId = login.data.user.id;
    const mayaId = maya.data.user.id;
    const result = await ctx.accountService.recordRace({
      code: "ABCDE",
      mode: "private",
      ranked: true,
      mapId: "alpine-mountain-rush",
      laps: 1,
      hostName: "Powder_Tirth",
      startedAt: Date.now() - 30_000,
      endedAt: Date.now(),
      durationMs: 30_000,
      results: [
        {
          playerId: "p-host",
          userId: tirthId,
          name: "Powder_Tirth",
          skaterId: "frosty-fox",
          sledId: "balanced-sled",
          place: 1,
          finishTime: 29.5,
          bestLap: 29.5,
          lapsCompleted: 1,
          dnf: false,
          stats: { topSpeed: 360, distance: 4000, driftMs: 21_000 },
          xp: 199,
          coins: 81,
        },
        {
          playerId: "p-guest",
          userId: mayaId,
          name: "Maya",
          skaterId: "polar-blaze",
          sledId: "balanced-sled",
          place: 2,
          finishTime: 31.2,
          bestLap: 31.2,
          lapsCompleted: 1,
          dnf: false,
          stats: { topSpeed: 370, distance: 4000, driftMs: 1500 },
          xp: 135,
          coins: 52,
        },
        {
          playerId: "p-anon",
          userId: null,
          name: "Guest",
          skaterId: "zip-zap",
          sledId: "balanced-sled",
          place: 3,
          finishTime: null,
          bestLap: null,
          lapsCompleted: 0,
          dnf: true,
          stats: {},
          xp: 25,
          coins: 8,
        },
      ],
    });
    assert.equal(result.persisted, true);

    const refreshed = await api(ctx.base, "/api/auth/me", { token });
    assert.equal(refreshed.data.profile.xp, 199);
    assert.equal(refreshed.data.profile.coins, 231);
    assert.equal(refreshed.data.profile.races, 1);
    assert.equal(refreshed.data.profile.wins, 1);
    assert.equal(refreshed.data.profile.bestTimes["alpine-mountain-rush"], 29.5);
    const unlockedIds = refreshed.data.achievements.map((entry) => entry.achievementId);
    assert.ok(unlockedIds.includes("first-race"));
    assert.ok(unlockedIds.includes("first-win"));
    assert.ok(unlockedIds.includes("podium-finish"));
    assert.ok(unlockedIds.includes("speed-demon"));
    assert.ok(unlockedIds.includes("drift-master"));
    assert.equal(unlockedIds.includes("globe-trotter"), false);
    assert.equal(unlockedIds.includes("collector"), false);

    const globalBoard = await api(ctx.base, "/api/leaderboards?mapId=alpine-mountain-rush&mode=all&scope=global");
    assert.deepEqual(globalBoard.data.entries.map((entry) => entry.name), ["Powder_Tirth", "Maya"]);
    assert.ok(globalBoard.data.entries.every((entry) => !("undefined" in entry) && entry.bestTime > 0));
    assert.equal(globalBoard.data.period, "all-time");
    assert.equal(globalBoard.data.weekKey, weekKey());

    const weekly = await api(ctx.base, "/api/leaderboards?mapId=alpine-mountain-rush&mode=private&scope=weekly");
    assert.equal(weekly.data.entries.length, 2);
    assert.equal(weekly.data.entries[0].bestTime, 29.5);

    const friendsForMaya = await api(ctx.base, "/api/leaderboards?mapId=alpine-mountain-rush&scope=friends", { token: mayaToken });
    assert.equal(friendsForMaya.data.entries.length, 2, "friends board includes self and friend");

    const personal = await api(ctx.base, "/api/leaderboards?mapId=alpine-mountain-rush&scope=personal", { token });
    assert.equal(personal.data.entries.length, 1);
    assert.equal(personal.data.personalBest.bestTime, 29.5);
    assert.equal(personal.data.recent.length, 1);

    // A slower later run improves nothing; a faster one updates personal best and leaderboard.
    await ctx.accountService.recordRace({
      code: "FGHIJ",
      mode: "private",
      ranked: true,
      mapId: "alpine-mountain-rush",
      laps: 1,
      results: [
        {
          playerId: "p-host",
          userId: tirthId,
          name: "Powder_Tirth",
          skaterId: "frosty-fox",
          place: 1,
          finishTime: 28.1,
          bestLap: 28.1,
          lapsCompleted: 1,
          dnf: false,
          stats: { topSpeed: 380, distance: 4000, driftMs: 0 },
          xp: 199,
          coins: 81,
        },
      ],
    });
    await ctx.accountService.recordRace({
      code: "KLMNO",
      mode: "private",
      ranked: true,
      mapId: "alpine-mountain-rush",
      laps: 1,
      results: [
        {
          playerId: "p-host",
          userId: tirthId,
          name: "Powder_Tirth",
          skaterId: "frosty-fox",
          place: 1,
          finishTime: 33.9,
          bestLap: 33.9,
          lapsCompleted: 1,
          dnf: false,
          stats: { topSpeed: 300, distance: 4000, driftMs: 0 },
          xp: 199,
          coins: 81,
        },
      ],
    });
    const bestAfter = await api(ctx.base, "/api/auth/me", { token });
    assert.equal(bestAfter.data.profile.bestTimes["alpine-mountain-rush"], 28.1);
    assert.equal(bestAfter.data.profile.bestSpeed, 380);
    const boardAfter = await api(ctx.base, "/api/leaderboards?mapId=alpine-mountain-rush");
    assert.equal(boardAfter.data.entries[0].bestTime, 28.1);
    assert.equal(boardAfter.data.entries.find((entry) => entry.name === "Powder_Tirth").rank, 1);
  } finally {
    await ctx.close();
  }
});

test("unranked practice races and admin/lifecycle edge cases do not touch profiles", async () => {
  const store = new MemoryStore();
  const service = new AccountService(store, { jwtSecret: "test-secret-that-is-long-enough" });
  const account = await service.register({ email: "p@example.com", username: "PracticePro", password: "practice-pass" });

  const practice = await service.recordRace({
    code: "ZZZZZ",
    mode: "practice",
    ranked: false,
    mapId: "alpine-mountain-rush",
    laps: 3,
    results: [{ userId: account.user.id, place: 1, finishTime: 12, dnf: false, stats: {}, xp: 15, coins: 5 }],
  });
  assert.deepEqual(practice, { persisted: false, reason: "unranked" });
  const after = await service.getAccountOrThrow(account.user.id);
  assert.equal(after.profile.races, 0);
  assert.equal(after.profile.coins, 500);

  // Unequipping to the free default accessory works after buying an accessory.
  await store.purchaseItem(account.user.id, "trail-scarf", 200);
  await service.equip(account.user.id, "trail-scarf");
  const back = await service.equip(account.user.id, "none");
  assert.equal(back.loadout.accessory, "none");

  // A deleted / unknown account returns a clean 404 rather than throwing a 500.
  await assert.rejects(() => service.getAccountOrThrow("missing-user"), (error) => error.code === "ACCOUNT_NOT_FOUND");
});
