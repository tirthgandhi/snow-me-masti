import {
  RACE_CONFIG,
  SKATERS,
  SKATER_BY_ID,
  SLEDS,
  SLED_BY_ID,
  applySlipstream,
  buildStartingGrid,
  computeRaceRewards,
  createRacerPhysicsState,
  getTrackGeometry,
  nearestTrackSample,
  resolveEquipment,
  resolveRacerCollisions,
  stepRacer,
  wrap01,
  wrapAngle,
} from "@snow-me-masti/shared";
import { auditRacerPhysics, createAntiCheatState } from "./anti-cheat.js";

export const CHECKPOINT_FRACTIONS = Object.freeze([0.25, 0.5, 0.75]);
const FINISH_WRAP_START = 0.8;
const FINISH_WRAP_END = 0.2;
const CHECKPOINT_MAX_S = 0.9;
const TRACK_CORRIDOR_MARGIN = 28;
const MAX_PENDING_EVENTS = 24;
const EVENT_TTL_MS = 450;
const ZERO_INPUT = Object.freeze({ seq: 0, throttle: 0, steer: 0, drift: false, jump: false });

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function emptyInput(seq = 0) {
  return { ...ZERO_INPUT, seq };
}

function pushPhysicsEvents(room, rawEvents, now) {
  if (!room || !Array.isArray(rawEvents) || rawEvents.length === 0) return;
  if (!Array.isArray(room.physicsEvents)) room.physicsEvents = [];
  if (!Number.isFinite(room.nextEventId)) room.nextEventId = 1;
  for (const event of rawEvents) {
    room.physicsEvents.push({
      id: room.nextEventId,
      at: now,
      type: event.type,
      playerId: event.playerId || null,
      aId: event.aId || null,
      bId: event.bId || null,
      kind: event.kind || event.reason || event.quality || null,
      x: Number.isFinite(event.x) ? round(event.x, 1) : 0,
      y: Number.isFinite(event.y) ? round(event.y, 1) : 0,
      z: Number.isFinite(event.z) ? round(event.z, 1) : 0,
      impactSpeed: Number.isFinite(event.impactSpeed) ? round(event.impactSpeed, 1) : 0,
      crashed: Boolean(event.crashed),
    });
    room.nextEventId += 1;
  }
  if (room.physicsEvents.length > MAX_PENDING_EVENTS) {
    room.physicsEvents.splice(0, room.physicsEvents.length - MAX_PENDING_EVENTS);
  }
}

export function prunePhysicsEvents(room, now) {
  if (!room || !Array.isArray(room.physicsEvents) || room.physicsEvents.length === 0) return [];
  room.physicsEvents = room.physicsEvents.filter((event) => now - event.at <= EVENT_TTL_MS);
  return room.physicsEvents;
}

export function preparePlayerForRace(player, spawn, now) {
  Object.assign(player, createRacerPhysicsState(spawn), {
    trackS: spawn.s,
    input: emptyInput(),
    lapsCompleted: 0,
    armed: false,
    nextCheckpoint: 0,
    lapTimes: [],
    lapStartMs: now,
    finished: false,
    finishTime: null,
    finishOrder: null,
    dnf: false,
    topSpeed: 0,
    distance: 0,
    driftMs: 0,
    driftTotalMs: 0,
    draftMs: 0,
    boostCount: 0,
    jumpCount: 0,
    landingCount: 0,
    crashCount: 0,
    collisions: 0,
    drafting: false,
    drifting: false,
    antiCheat: createAntiCheatState(),
    botLineOffset: Number.isFinite(player.botLineOffset) ? player.botLineOffset : 0,
  });
}

export function setupRaceGrid(room, now) {
  const geometry = getTrackGeometry(room.settings.mapId);
  const ordered = [...room.players.values()].sort((a, b) => a.seatNumber - b.seatNumber);
  const grid = buildStartingGrid(geometry, RACE_CONFIG.MAX_PLAYERS);
  room.finishCounter = 0;
  room.simTime = 0;
  room.raceTick = 0;
  room.physicsEvents = [];
  room.nextEventId = 1;
  ordered.forEach((player, index) => {
    if (!SLED_BY_ID[player.sledId]) player.sledId = SLEDS[3].id;
    preparePlayerForRace(player, grid[Math.min(index, grid.length - 1)], now);
    player.downhillRoute = Boolean(geometry.downhill);
  });
  return geometry;
}

/**
 * Advances one racer and applies ordered checkpoints plus anti-cut lap validation.
 * Returns true on the tick the racer completes the final lap.
 */
export function advancePlayer(room, player, geometry, dt, now) {
  if (player.finished) return false;

  const skater = SKATER_BY_ID[player.skaterId] || SKATERS[0];
  const sled = SLED_BY_ID[player.sledId] || SLEDS[3];
  const previousBoostMs = player.boostMs || 0;
  const previousAirborne = Boolean(player.airborne);
  const previousState = {
    x: player.x,
    z: player.z,
    y: player.y || 0,
    vx: player.vx || 0,
    vz: player.vz || 0,
    vy: player.vy || 0,
    heading: player.heading || 0,
    speed: player.speed || 0,
  };
  const wasDrifting = Boolean(player.input?.drift);
  const events = [];

  const physics = stepRacer(player, player.input, { skater, sled }, geometry, dt, { events });
  Object.assign(player, physics);
  const routeRecovered = Boolean(physics.routeRecovered);
  auditRacerPhysics(player, previousState, dt, now, undefined, {
    skipDisplacementCheck: routeRecovered,
  });

  if (events.length > 0) {
    for (const event of events) {
      event.playerId = player.id;
      if (event.type === "landing") player.landingCount = (player.landingCount || 0) + 1;
    }
    pushPhysicsEvents(room, events, now);
  }

  player.topSpeed = Math.max(player.topSpeed || 0, player.speed);
  if (!routeRecovered) {
    player.distance = (player.distance || 0) + Math.hypot(player.x - previousState.x, player.z - previousState.z);
  }
  const driftingNow = wasDrifting && !player.airborne && !player.crashed && player.speed > 100;
  player.drifting = driftingNow;
  if (driftingNow) player.driftTotalMs = (player.driftTotalMs || 0) + dt * 1000;
  if (player.drafting && player.speed > 140) player.draftMs = (player.draftMs || 0) + dt * 1000;
  if (player.boostMs > previousBoostMs + 200) {
    player.boostCount = (player.boostCount || 0) + 1;
  }
  if (!previousAirborne && player.airborne) {
    player.jumpCount = (player.jumpCount || 0) + 1;
  }

  const nearest = nearestTrackSample(geometry, player.x, player.z);
  const s = nearest.s;
  const previousS = player.trackS;
  const nearTrack = nearest.distance <= geometry.halfWidth + TRACK_CORRIDOR_MARGIN;
  player.trackS = s;

  let justFinished = false;

  if (nearTrack && geometry.downhill) {
    // Point-to-point downhill: ordered section checkpoints then the valley finish.
    const checkpoints = geometry.checkpoints || [0.24, 0.44, 0.64, 0.86];
    const finishLine = geometry.finishLineS ?? 0.975;
    player.armed = true;
    while (
      player.nextCheckpoint < checkpoints.length
      && s >= checkpoints[player.nextCheckpoint]
    ) {
      player.nextCheckpoint += 1;
    }
    if (
      previousS < finishLine
      && s >= finishLine
      && player.nextCheckpoint >= checkpoints.length
    ) {
      if (player.lapTimes.length === 0) {
        player.lapsCompleted += 1;
        const runTime = Math.max(0, now - player.lapStartMs) / 1000;
        player.lapTimes.push(round(runTime, 3));
        player.lapStartMs = now;
      }
      if (room.mode !== "practice" && !player.finished) {
        player.finished = true;
        player.finishOrder = room.finishCounter + 1;
        room.finishCounter += 1;
        player.finishTime = round(Math.max(0, now - room.raceStartedAt) / 1000, 3);
        justFinished = true;
      }
    }
  } else if (nearTrack) {
    while (
      player.nextCheckpoint < CHECKPOINT_FRACTIONS.length
      && s >= CHECKPOINT_FRACTIONS[player.nextCheckpoint]
      && s < CHECKPOINT_MAX_S
    ) {
      player.nextCheckpoint += 1;
    }

    const forwardWrap = previousS > FINISH_WRAP_START && s < FINISH_WRAP_END;
    const backwardWrap = previousS < FINISH_WRAP_END && s > FINISH_WRAP_START;

    if (forwardWrap) {
      if (!player.armed) {
        // First crossing from the starting grid opens the lap timer.
        player.armed = true;
        player.nextCheckpoint = 0;
      } else if (player.nextCheckpoint >= CHECKPOINT_FRACTIONS.length) {
        player.lapsCompleted += 1;
        const lapTime = Math.max(0, now - player.lapStartMs) / 1000;
        player.lapTimes.push(round(lapTime, 3));
        player.lapStartMs = now;
        player.nextCheckpoint = 0;

        if (room.mode !== "practice" && player.lapsCompleted >= room.settings.laps) {
          player.finished = true;
          player.finishOrder = room.finishCounter + 1;
          room.finishCounter += 1;
          player.finishTime = round(Math.max(0, now - room.raceStartedAt) / 1000, 3);
          justFinished = true;
        }
      } else {
        // Reached the line without clearing all checkpoints, so no lap is awarded.
        player.nextCheckpoint = 0;
      }
    } else if (backwardWrap) {
      player.nextCheckpoint = 0;
    }
  }

  return justFinished;
}

// ---------- Server-side bot autopilot (Quick Race) ----------

function upcomingObstacleOffset(bot, geometry, nearestS) {
  const lookahead = (150 + Math.abs(bot.speed) * 0.5) / geometry.length;
  for (const obstacle of geometry.obstacles) {
    const delta = geometry.downhill ? obstacle.s - nearestS : wrap01(obstacle.s - nearestS);
    if (delta > 0 && delta < lookahead) {
      return obstacle.offset;
    }
  }
  return null;
}

/**
 * Deterministic steering controller for Quick Race rivals. They use the same
 * pure physics as humans: steer for a moving look-ahead point, drift into
 * corners, ease off when the nose is far off line and swing around obstacles.
 */
export function computeBotInput(bot, geometry) {
  const nearest = nearestTrackSample(geometry, bot.x, bot.z);
  const speed = Math.abs(bot.speed || 0);
  const halfWidth = geometry.halfWidth || 80;
  let lane = bot.botLineOffset || 0;

  const obstacleOffset = upcomingObstacleOffset(bot, geometry, nearest.s);
  if (obstacleOffset !== null) {
    // Obstacles sit on one side; pick the widest safe lane on the other side.
    const side = obstacleOffset >= 0 ? -1 : 1;
    lane = side * Math.max(0, halfWidth - 34);
  }

  const lookAhead = (95 + speed * 0.34) / geometry.length;
  const targetS = geometry.downhill
    ? Math.min(0.995, nearest.s + lookAhead)
    : nearest.s + lookAhead;
  const target = geometry.pointAt(targetS, lane);
  const desired = Math.atan2(target.z - bot.z, target.x - bot.x);
  const error = wrapAngle(desired - bot.heading);
  const steer = clamp(error * 2.15, -1, 1);

  const skill = Number.isFinite(bot.botSkill) ? bot.botSkill : 0.94;
  let throttle = skill;
  if (Math.abs(error) > 0.95 && speed > 230) throttle = -0.45;
  else if (Math.abs(error) > 0.55 && speed > 300) throttle = 0.2 * skill;
  const drift = Math.abs(error) > 0.26 && speed > 175;

  return {
    seq: 0,
    throttle: clamp(throttle, -1, 1),
    steer,
    drift,
    jump: false,
  };
}

/** Pairwise racer collisions (mass-weighted impulse exchange) and slipstream detection. */
export function applyRacerInteractions(room, geometry, now = Date.now()) {
  const racers = [...room.players.values()]
    .filter((player) => Number.isFinite(player.x) && Number.isFinite(player.z))
    .sort((a, b) => a.seatNumber - b.seatNumber);

  const collisionEvents = resolveRacerCollisions(racers, {
    getEquipment: (player) => resolveEquipment({
      skater: SKATER_BY_ID[player.skaterId] || SKATERS[0],
      sled: SLED_BY_ID[player.sledId] || SLEDS[3],
    }),
  });
  if (collisionEvents.length > 0) {
    pushPhysicsEvents(room, collisionEvents, now);
  }

  applySlipstream(racers);
  void geometry;
  return collisionEvents;
}

export function racerProgress(player) {
  const s = Number.isFinite(player.trackS) ? player.trackS : 0;
  if (player.downhillRoute) return player.finished ? 2 : s;
  if (player.finished) return player.lapsCompleted + 1;
  if (!player.armed) return player.lapsCompleted + s - 1;
  return player.lapsCompleted + s;
}

export function rankRacePlayers(room) {
  const players = [...room.players.values()];
  players.sort((a, b) => {
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const difference = racerProgress(b) - racerProgress(a);
    if (Math.abs(difference) > 1e-9) return difference;
    return a.seatNumber - b.seatNumber;
  });
  return players.map((player, index) => ({
    player,
    position: index + 1,
    progress: racerProgress(player),
  }));
}

export function advanceRaceStep(room, geometry, dt, now) {
  if (room.status !== "racing") return [];
  room.simTime = (room.simTime || 0) + dt;
  room.raceTick = (room.raceTick || 0) + 1;
  const newlyFinished = [];
  for (const player of room.players.values()) {
    if (player.finished) continue;
    if (!player.connected) continue;
    if (player.isBot) {
      player.input = computeBotInput(player, geometry);
    }
    if (advancePlayer(room, player, geometry, dt, now)) {
      newlyFinished.push(player.id);
    }
  }
  applyRacerInteractions(room, geometry, now);
  return newlyFinished;
}

export function allConnectedRacersFinished(room) {
  const connected = [...room.players.values()].filter((player) => player.connected);
  return connected.length > 0 && connected.every((player) => player.finished);
}

export function buildRaceResults(room) {
  const ranked = rankRacePlayers(room);
  const mode = room.mode || "private";
  const geometry = getTrackGeometry(room.settings.mapId);
  const checkpointTarget = geometry.checkpoints?.length || CHECKPOINT_FRACTIONS.length;
  return ranked.map(({ player }, index) => {
    const bestLap = player.lapTimes.length > 0 ? Math.min(...player.lapTimes) : null;
    const place = index + 1;
    const dnf = mode === "practice" ? false : !player.finished;
    const rewards = computeRaceRewards({ place, dnf, mode });
    return {
      playerId: player.id,
      name: player.name,
      skaterId: player.skaterId,
      sledId: player.sledId || SLEDS[3].id,
      seatNumber: player.seatNumber,
      isBot: Boolean(player.isBot),
      place,
      finishTime: player.finished ? round(player.finishTime, 3) : null,
      bestLap: bestLap === null ? null : round(bestLap, 3),
      lapsCompleted: player.lapsCompleted,
      dnf,
      isHost: player.id === room.hostId,
      stats: {
        topSpeed: round(player.topSpeed || 0, 2),
        distance: round(player.distance || 0, 1),
        driftMs: Math.round(player.driftTotalMs || 0),
        draftMs: Math.round(player.draftMs || 0),
        boostCount: player.boostCount || 0,
        jumpCount: player.jumpCount || 0,
        landingCount: player.landingCount || 0,
        crashCount: player.crashCount || 0,
        collisions: player.collisions || 0,
        antiCheatViolations: player.antiCheat?.violations || 0,
        checkpointsCompleted:
          (player.lapsCompleted || 0) * checkpointTarget
          + (player.finished ? 0 : (player.nextCheckpoint || 0)),
      },
      xp: rewards.xp,
      coins: rewards.coins,
    };
  });
}

export { round, clamp };
