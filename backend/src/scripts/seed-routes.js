import mongoose from "mongoose";
import { ROUTE_CONFIG } from "@snow-me-masti/shared/constants";
import { connectDatabase } from "../config/database.js";
import { Route } from "../models/Route.js";

const point = (x, y, z) => ({ x, y, z });
const elevation = (distance, value) => ({ distance, elevation: value });
const checkpoint = (id, sequence, position, radius = 12) => ({
  checkpointId: id,
  sequence,
  position,
  radius,
});
const obstacle = (id, kind, position, radius) => ({ obstacleId: id, kind, position, radius });
const finishLine = (start, end, width) => ({ start, end, width });

const routeDetails = {
  "pine-forest-trail": {
    description: "A broad, beginner-friendly descent through snowy pine woods and gentle banked turns.",
    environment: "forest",
    terrain: {
      surface: "packed_snow",
      trackWidth: 20,
      averageSlopeDegrees: 12,
      elevationProfile: [elevation(0, 1200), elevation(350, 900), elevation(800, 520), elevation(1200, 300)],
    },
    checkpoints: [
      checkpoint("forest-gate", 0, point(0, 0, 0)),
      checkpoint("forest-clearing", 1, point(18, -90, -360)),
      checkpoint("forest-bridge", 2, point(-14, -175, -820)),
    ],
    obstacles: [
      obstacle("forest-pine-1", "tree", point(-7, -22, -120), 3),
      obstacle("forest-snowbank-1", "snowbank", point(8, -68, -285), 4),
    ],
    shortcuts: [{
      shortcutId: "forest-edge-cut",
      description: "A wide, low-risk cut along the open forest edge that rejoins before the bridge.",
      entryCheckpointId: "forest-gate",
      exitCheckpointId: "forest-clearing",
      risk: "low",
    }],
    finishLine: finishLine(point(-12, -210, -1190), point(12, -210, -1190), 24),
    availableWeather: ["sunny", "cloudy", "light_snow", "fog"],
  },
  "frozen-river": {
    description: "A wide frozen river route with gentle bends, cracked ice, and safe snow-covered banks.",
    environment: "river",
    terrain: {
      surface: "ice",
      trackWidth: 22,
      averageSlopeDegrees: 5,
      elevationProfile: [elevation(0, 340), elevation(400, 320), elevation(850, 290), elevation(1300, 260)],
    },
    checkpoints: [
      checkpoint("river-entry", 0, point(0, 0, 0)),
      checkpoint("river-bend", 1, point(28, -8, -420)),
      checkpoint("river-falls", 2, point(-22, -18, -900)),
    ],
    obstacles: [
      obstacle("river-crack-1", "ice_crack", point(6, -2, -230), 5),
      obstacle("river-mound-1", "snowbank", point(-7, 0, -650), 4),
    ],
    shortcuts: [{
      shortcutId: "river-bank-trail",
      description: "A slower, grippy bank-side path that bypasses the slickest part of the bend.",
      entryCheckpointId: "river-entry",
      exitCheckpointId: "river-bend",
      risk: "low",
    }],
    finishLine: finishLine(point(-13, -22, -1290), point(13, -22, -1290), 26),
    availableWeather: ["sunny", "cloudy", "light_snow", "sunset"],
  },
  "alpine-mountain": {
    description: "A steep alpine descent with switchbacks, exposed rock, and a precision inside-line shortcut.",
    environment: "alpine",
    terrain: {
      surface: "packed_snow",
      trackWidth: 14,
      averageSlopeDegrees: 34,
      elevationProfile: [elevation(0, 2800), elevation(320, 2250), elevation(760, 1650), elevation(1250, 1050)],
    },
    checkpoints: [
      checkpoint("alpine-ridge", 0, point(0, 0, 0), 10),
      checkpoint("alpine-switchback", 1, point(-32, -140, -420), 9),
      checkpoint("alpine-base", 2, point(30, -300, -960), 9),
    ],
    obstacles: [
      obstacle("alpine-rock-1", "rock", point(5, -52, -210), 4),
      obstacle("alpine-gate-1", "gate", point(-27, -220, -650), 3),
    ],
    shortcuts: [{
      shortcutId: "alpine-inside-line",
      description: "A narrow inside line through the switchback that requires accurate steering.",
      entryCheckpointId: "alpine-ridge",
      exitCheckpointId: "alpine-switchback",
      risk: "medium",
    }],
    finishLine: finishLine(point(15, -360, -1230), point(43, -360, -1230), 28),
    availableWeather: ["sunny", "cloudy", "light_snow", "heavy_snow"],
  },
  "snowfall-valley": {
    description: "A rolling valley course with deep powder pockets, sheltered turns, and changing visibility.",
    environment: "valley",
    terrain: {
      surface: "powder",
      trackWidth: 18,
      averageSlopeDegrees: 18,
      elevationProfile: [elevation(0, 1900), elevation(300, 1580), elevation(650, 1420), elevation(1150, 980)],
    },
    checkpoints: [
      checkpoint("valley-overlook", 0, point(0, 0, 0)),
      checkpoint("valley-drift", 1, point(24, -85, -390)),
      checkpoint("valley-lodge", 2, point(-20, -195, -870)),
    ],
    obstacles: [
      obstacle("valley-drift-1", "drift", point(-5, -48, -230), 6),
      obstacle("valley-tree-1", "tree", point(7, -142, -650), 3),
    ],
    shortcuts: [{
      shortcutId: "valley-sheltered-cut",
      description: "A longer sheltered trail through deep snow that rejoins near the lodge.",
      entryCheckpointId: "valley-overlook",
      exitCheckpointId: "valley-lodge",
      risk: "medium",
    }],
    finishLine: finishLine(point(-15, -240, -1120), point(15, -240, -1120), 30),
    availableWeather: ["cloudy", "light_snow", "heavy_snow", "fog"],
  },
  "frozen-canyon": {
    description: "A narrow canyon run with hard ice, tight gates, and a risky ledge cut that rejoins at a checkpoint.",
    environment: "canyon",
    terrain: {
      surface: "ice",
      trackWidth: 9,
      averageSlopeDegrees: 42,
      elevationProfile: [elevation(0, 2100), elevation(260, 1750), elevation(620, 1300), elevation(980, 800)],
    },
    checkpoints: [
      checkpoint("canyon-mouth", 0, point(0, 0, 0), 8),
      checkpoint("canyon-pillar", 1, point(-12, -110, -330), 7),
      checkpoint("canyon-exit", 2, point(14, -240, -750), 7),
    ],
    obstacles: [
      obstacle("canyon-pillar-1", "ice_pillar", point(3, -48, -170), 3),
      obstacle("canyon-gate-1", "gate", point(-10, -178, -520), 2),
    ],
    shortcuts: [{
      shortcutId: "canyon-ledge-cut",
      description: "A narrow ledge cut with a severe fall risk that rejoins at the exit checkpoint.",
      entryCheckpointId: "canyon-mouth",
      exitCheckpointId: "canyon-exit",
      risk: "high",
    }],
    finishLine: finishLine(point(8, -290, -955), point(26, -290, -955), 18),
    availableWeather: ["cloudy", "light_snow", "heavy_snow", "fog"],
  },
  "extreme-blizzard": {
    description: "An exposed high-speed route through wind walls and whiteout sections with strongly marked checkpoints.",
    environment: "blizzard",
    terrain: {
      surface: "mixed",
      trackWidth: 11,
      averageSlopeDegrees: 38,
      elevationProfile: [elevation(0, 2600), elevation(300, 2180), elevation(720, 1500), elevation(1100, 900)],
    },
    checkpoints: [
      checkpoint("blizzard-beacon", 0, point(0, 0, 0), 10),
      checkpoint("blizzard-shelter", 1, point(18, -125, -390), 9),
      checkpoint("blizzard-basin", 2, point(-18, -245, -820), 10),
    ],
    obstacles: [
      obstacle("blizzard-wall-1", "wind_wall", point(-6, -70, -230), 5),
      obstacle("blizzard-snowbank-1", "snowbank", point(7, -192, -610), 5),
    ],
    shortcuts: [{
      shortcutId: "blizzard-shelter-cut",
      description: "A sheltered route with reduced wind exposure that rejoins at the basin beacon.",
      entryCheckpointId: "blizzard-beacon",
      exitCheckpointId: "blizzard-basin",
      risk: "high",
    }],
    finishLine: finishLine(point(-14, -300, -1070), point(14, -300, -1070), 28),
    availableWeather: ["heavy_snow", "blizzard", "fog", "night"],
  },
};

async function seedRoutes() {
  await connectDatabase();
  await Route.createIndexes();
  let inserted = 0;

  for (const routeConfig of ROUTE_CONFIG) {
    const route = new Route({
      slug: routeConfig.id,
      version: 1,
      routeName: routeConfig.name,
      difficulty: routeConfig.difficulty,
      ...routeDetails[routeConfig.id],
      assetReferences: [],
      isActive: true,
    });
    await route.validate();
    const result = await Route.updateOne(
      { slug: route.slug, version: route.version },
      { $setOnInsert: route.toObject() },
      { upsert: true, runValidators: true },
    );
    inserted += result.upsertedCount;
  }

  console.info(`Route seed complete; inserted ${inserted} route document(s).`);
}

seedRoutes()
  .catch((error) => {
    console.error("Route seeding failed.", { name: error.name, code: error.code });
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
