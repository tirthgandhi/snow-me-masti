export const ROOM_CODE_PREFIX = "SNOW";
export const ROOM_CODE_DIGITS = 4;
export const ROOM_CODE_LENGTH = ROOM_CODE_PREFIX.length + 1 + ROOM_CODE_DIGITS; // SNOW-4821
export const ROOM_CODE_REGEX = /^SNOW-\d{4}$/;
export const PLAYER_NAME_REGEX = /^[A-Za-z0-9_]+$/;

export const RACE_CONFIG = Object.freeze({
  MAX_PLAYERS: 10,
  MIN_PLAYERS: 1,
  MIN_NAME_LENGTH: 3,
  MAX_NAME_LENGTH: 16,
  TICK_RATE: 30,
  TICK_MS: 1000 / 30,
  TICK_DT: 1 / 30,
  SNAPSHOT_INTERVAL_MS: 50,
  COUNTDOWN_MS: 3200,
  RACE_TIME_LIMIT_MS: 180_000,
  FINISHED_ROOM_TTL_MS: 30_000,
  DISCONNECT_GRACE_MS: 45_000,
  EMPTY_ROOM_TTL_MS: 60_000,
  ROOM_IDLE_TTL_MS: 30 * 60_000,
  LAPS_OPTIONS: Object.freeze([1, 2, 3, 4, 5]),
  MIN_LAPS: 1,
  MAX_LAPS: 5,
  DEFAULT_LAPS: 3,
  INPUT_RATE_LIMIT: 90,
  PLAYER_RADIUS: 17,
  CHECKPOINT_FRACTIONS: Object.freeze([0.25, 0.5, 0.75]),
});

export const GAME_MODES = Object.freeze({
  quick: Object.freeze({
    id: "quick",
    label: "Quick Race",
    short: "Quick",
    blurb: "Jump straight onto the snow against five server-simulated rivals. Earn XP and coins.",
    icon: "zap",
    solo: true,
    ranked: true,
    bots: 5,
    defaultLaps: 2,
  }),
  private: Object.freeze({
    id: "private",
    label: "Room Race",
    short: "Room",
    blurb: "Invite friends with a unique SNOW-XXXX code. Up to 10 racers.",
    icon: "lock",
    solo: false,
    ranked: true,
  }),
  trial: Object.freeze({
    id: "trial",
    label: "Time Trial",
    short: "Time Trial",
    blurb: "Solo against the clock. Chase your personal best on one trail.",
    icon: "timer",
    solo: true,
    ranked: true,
    defaultLaps: 1,
  }),
  practice: Object.freeze({
    id: "practice",
    label: "Practice Mode",
    short: "Practice",
    blurb: "Free ride with no timer. Learn jumps, drifts, ice, slopes and ramps.",
    icon: "compass",
    solo: true,
    ranked: false,
  }),
});

export const MODE_OPTIONS = Object.freeze(Object.values(GAME_MODES));

export const SURFACES = Object.freeze({
  packed: Object.freeze({
    id: "packed",
    label: "Packed snow",
    hint: "Balanced grip and glide",
    color: "#f3fbff",
    edge: "#d8edfa",
    grip: 1,
    drag: 1,
    accel: 1,
    maxSpeed: 1,
    brake: 1,
    spray: 0.55,
    // Physical friction & impact coefficients
    muStatic: 0.34,
    muKinetic: 0.24,
    muRolling: 0.045,
    lateralGrip: 0.96,
    brakeGrip: 0.92,
    landingAbsorption: 0.5,
    roughness: 0.12,
  }),
  fresh: Object.freeze({
    id: "fresh",
    label: "Fresh powder",
    hint: "Deep snow scrubs speed",
    color: "#ffffff",
    edge: "#eaf4ff",
    grip: 0.9,
    drag: 1.38,
    accel: 0.82,
    maxSpeed: 0.93,
    brake: 0.95,
    spray: 1,
    muStatic: 0.44,
    muKinetic: 0.34,
    muRolling: 0.088,
    lateralGrip: 0.82,
    brakeGrip: 0.96,
    landingAbsorption: 0.82,
    roughness: 0.22,
  }),
  ice: Object.freeze({
    id: "ice",
    label: "Glassy ice",
    hint: "Fast but very slippery",
    color: "#9fe6ff",
    edge: "#78d4ff",
    grip: 0.68,
    drag: 0.55,
    accel: 0.76,
    maxSpeed: 1.08,
    brake: 0.55,
    spray: 0.22,
    muStatic: 0.12,
    muKinetic: 0.075,
    muRolling: 0.014,
    lateralGrip: 0.34,
    brakeGrip: 0.42,
    landingAbsorption: 0.18,
    roughness: 0.04,
  }),
  rough: Object.freeze({
    id: "rough",
    label: "Rough snow",
    hint: "Churned up snow, heavy drag",
    color: "#d7e2f2",
    edge: "#c2d2e8",
    grip: 1.06,
    drag: 1.75,
    accel: 0.86,
    maxSpeed: 0.88,
    brake: 1.1,
    spray: 0.8,
    muStatic: 0.52,
    muKinetic: 0.41,
    muRolling: 0.105,
    lateralGrip: 1.08,
    brakeGrip: 1.08,
    landingAbsorption: 0.45,
    roughness: 0.58,
  }),
  off: Object.freeze({
    id: "off",
    label: "Off trail",
    hint: "Deep drift snow slows you down",
    color: "#dce9f6",
    edge: "#c6d9ea",
    grip: 0.8,
    drag: 2.4,
    accel: 0.5,
    maxSpeed: 0.52,
    brake: 0.8,
    spray: 1,
    muStatic: 0.62,
    muKinetic: 0.54,
    muRolling: 0.18,
    lateralGrip: 0.7,
    brakeGrip: 0.84,
    landingAbsorption: 0.78,
    roughness: 0.65,
  }),
});

// Every skater is purely cosmetic: stats are identical for all characters and
// resolveEquipment() additionally locks handling to the shared baseline.
const COSMETIC_STATS = Object.freeze({ speed: 1, accel: 1, grip: 1 });

export const SKATERS = Object.freeze([
  Object.freeze({
    id: "frosty-fox",
    name: "Frosty Fox",
    title: "Trail Classic",
    kind: "fox",
    color: "#38bdf8",
    accent: "#e0f2fe",
    stats: COSMETIC_STATS,
    blurb: "A clean ice-blue fox look with a timeless carved deck.",
  }),
  Object.freeze({
    id: "blizzard-bunny",
    name: "Blizzard Bunny",
    title: "Powder Pink",
    kind: "bunny",
    color: "#f472b6",
    accent: "#fce7f3",
    stats: COSMETIC_STATS,
    blurb: "Rose-colored goggles and a fluffy windproof hood.",
  }),
  Object.freeze({
    id: "polar-blaze",
    name: "Polar Blaze",
    title: "Ember Streak",
    kind: "blaze",
    color: "#fb923c",
    accent: "#ffedd5",
    stats: COSMETIC_STATS,
    blurb: "Warm sunset-orange gear that glows against fresh snow.",
  }),
  Object.freeze({
    id: "glacier-ghost",
    name: "Glacier Ghost",
    title: "Lavender Haze",
    kind: "ghost",
    color: "#a78bfa",
    accent: "#ede9fe",
    stats: COSMETIC_STATS,
    blurb: "A pale violet wraith-like silhouette with drifting mist.",
  }),
  Object.freeze({
    id: "penguin-pete",
    name: "Penguin Pete",
    title: "Tuxedo Trail",
    kind: "penguin",
    color: "#34d399",
    accent: "#d1fae5",
    stats: COSMETIC_STATS,
    blurb: "A cheerful penguin with a frosty green scarf.",
  }),
  Object.freeze({
    id: "aurora-owl",
    name: "Aurora Owl",
    title: "Northern Lights",
    kind: "owl",
    color: "#facc15",
    accent: "#fef9c3",
    stats: COSMETIC_STATS,
    blurb: "Golden feathers inspired by a glowing polar sky.",
  }),
  Object.freeze({
    id: "snowball-bear",
    name: "Snowball Bear",
    title: "Crimson Flannel",
    kind: "bear",
    color: "#f87171",
    accent: "#fee2e2",
    stats: COSMETIC_STATS,
    blurb: "A cozy red flannel bear ready for the lodge fire.",
  }),
  Object.freeze({
    id: "zip-zap",
    name: "Zip Zap",
    title: "Chrome Circuit",
    kind: "robot",
    color: "#22d3ee",
    accent: "#cffafe",
    stats: COSMETIC_STATS,
    blurb: "A polished cyan robot with luminous antenna accents.",
  }),
  Object.freeze({
    id: "luna-lynx",
    name: "Luna Lynx",
    title: "Twilight Prowler",
    kind: "lynx",
    color: "#c084fc",
    accent: "#f3e8ff",
    stats: COSMETIC_STATS,
    blurb: "Soft lilac fur and tufted ears built for moonlit runs.",
  }),
  Object.freeze({
    id: "comet-kid",
    name: "Comet Kid",
    title: "Starlight Streak",
    kind: "comet",
    color: "#60a5fa",
    accent: "#dbeafe",
    stats: COSMETIC_STATS,
    blurb: "A bright blue star-chaser with a trailing comet tail.",
  }),
]);

export const SKATER_BY_ID = Object.freeze(
  Object.fromEntries(SKATERS.map((skater) => [skater.id, skater])),
);

// Six headline skaters for the cinematic 3D carousel on the landing flow.
// Every skater in the full roster stays selectable in the lobby.
export const FEATURED_SKATER_IDS = Object.freeze([
  "frosty-fox",
  "blizzard-bunny",
  "polar-blaze",
  "glacier-ghost",
  "aurora-owl",
  "comet-kid",
]);
export const FEATURED_SKATERS = Object.freeze(
  FEATURED_SKATER_IDS.map((id) => SKATER_BY_ID[id]).filter(Boolean),
);

// Sleds are cosmetic deck shapes only. All handling multipliers are locked to
// the shared baseline in resolveEquipment() so every skater/sled is equal.
const COSMETIC_SLED_STATS = Object.freeze({
  speed: 1,
  accel: 1,
  grip: 1,
  stability: 1,
  mass: 1,
  aero: 1,
  turnResponse: 1,
  driftFactor: 1,
  jumpPower: 1,
  brakePower: 1,
  airControl: 1,
  crashResistance: 1,
});

export const SLEDS = Object.freeze([
  Object.freeze({
    id: "beginner-sled",
    name: "Pine Cruiser",
    title: "Wide Cruiser",
    blurb: "Wide, friendly deck shape in warm pine amber.",
    color: "#f59e0b",
    shape: "wide",
    runnerOffset: 7.4,
    stats: COSMETIC_SLED_STATS,
  }),
  Object.freeze({
    id: "speed-sled",
    name: "Rocket Runner",
    title: "Long Runner",
    blurb: "A long, sleek red deck built for dramatic silhouettes.",
    color: "#ef4444",
    shape: "long",
    runnerOffset: 5.0,
    stats: COSMETIC_SLED_STATS,
  }),
  Object.freeze({
    id: "drift-sled",
    name: "Carving Comet",
    title: "Twin Tip",
    blurb: "Twin-tip violet deck with raised rails and a playful profile.",
    color: "#a855f7",
    shape: "twin",
    runnerOffset: 6.1,
    stats: COSMETIC_SLED_STATS,
  }),
  Object.freeze({
    id: "balanced-sled",
    name: "Glacier All-Star",
    title: "Standard Deck",
    blurb: "The signature icy-blue all-mountain deck.",
    color: "#38bdf8",
    shape: "standard",
    runnerOffset: 5.6,
    stats: COSMETIC_SLED_STATS,
  }),
  Object.freeze({
    id: "pro-sled",
    name: "Aurora Pro",
    title: "Carbon Deck",
    blurb: "A refined cyan carbon-look deck with clean lines.",
    color: "#22d3ee",
    shape: "pro",
    runnerOffset: 5.4,
    stats: COSMETIC_SLED_STATS,
  }),
]);

export const SLED_BY_ID = Object.freeze(
  Object.fromEntries(SLEDS.map((sled) => [sled.id, sled])),
);

export const DIFFICULTY_LABELS = Object.freeze({
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
  expert: "Expert",
});

export const DEFAULT_SKATER_ID = SKATERS[0].id;
export const DEFAULT_SLED_ID = "balanced-sled";

// ---------- Progression, shop & achievements ----------

export const XP_PER_LEVEL = 500;
export const STARTER_COINS = 500;

export function levelFromXp(totalXp) {
  return Math.floor(Math.max(0, Number(totalXp) || 0) / XP_PER_LEVEL) + 1;
}

export function xpProgress(totalXp) {
  const xp = Math.max(0, Number(totalXp) || 0);
  const level = levelFromXp(xp);
  const floorXp = (level - 1) * XP_PER_LEVEL;
  const into = xp - floorXp;
  return { level, into, need: XP_PER_LEVEL, percent: Math.round((into / XP_PER_LEVEL) * 100) };
}

export const SKATER_KINDS = Object.freeze([
  ...new Set(SKATERS.map((skater) => skater.kind)),
]);

/** Raw speed units are converted to km/h for the HUD with this factor. */
export const SPEED_TO_KMH = 0.36;

export function formatSpeedKmh(rawSpeed) {
  return Math.max(0, Math.round((Number(rawSpeed) || 0) * SPEED_TO_KMH));
}

export function computeRaceRewards({ place, dnf, mode = "private" } = {}) {
  if (mode === "practice") return { xp: 15, coins: 5 };
  if (dnf) return { xp: 25, coins: 8 };
  const placeXp = { 1: 160, 2: 120, 3: 95 }[place] ?? 60;
  const placeCoins = { 1: 70, 2: 45, 3: 30 }[place] ?? 15;
  return {
    xp: placeXp + 15,
    coins: placeCoins,
  };
}

export const SHOP_SLOTS = Object.freeze(["outfit", "sledSkin", "helmet", "accessory", "trail", "victory"]);

export const SHOP_SLOT_LABELS = Object.freeze({
  outfit: "Outfits",
  sledSkin: "Sled skins",
  helmet: "Helmets",
  accessory: "Accessories",
  trail: "Trail effects",
  victory: "Victory moves",
});

export const DEFAULT_LOADOUT = Object.freeze({
  outfit: "default-outfit",
  sledSkin: "default-skin",
  helmet: "default-helmet",
  accessory: "none",
  trail: "default-trail",
  victory: "default-victory",
});

export const SHOP_ITEMS = Object.freeze([
  Object.freeze({ id: "default-outfit", name: "Circuit Blue", slot: "outfit", price: 0, default: true, blurb: "Issued team jacket and bib.", colors: { primary: "#1d4ed8", secondary: "#55d6ff", glow: "#55d6ff" } }),
  Object.freeze({ id: "aurora-jacket", name: "Aurora Jacket", slot: "outfit", price: 400, blurb: "Iridescent northern-lights shell.", colors: { primary: "#0f766e", secondary: "#5eead4", glow: "#67e8f9" } }),
  Object.freeze({ id: "glacier-armor", name: "Glacier Armor", slot: "outfit", price: 650, blurb: "Segmented frost plates with cyan trim.", colors: { primary: "#1e3a8a", secondary: "#bfdbfe", glow: "#93c5fd" } }),
  Object.freeze({ id: "ember-parka", name: "Ember Parka", slot: "outfit", price: 500, blurb: "Warm coral parka that stands out in snow.", colors: { primary: "#b91c1c", secondary: "#fdba74", glow: "#fb923c" } }),

  Object.freeze({ id: "default-skin", name: "Factory Snow", slot: "sledSkin", price: 0, default: true, blurb: "Classic white deck with team stripe.", colors: { primary: "#f8fafc", secondary: "#55d6ff", glow: "#38bdf8" } }),
  Object.freeze({ id: "midnight-carbon", name: "Midnight Carbon", slot: "sledSkin", price: 450, blurb: "Matte black carbon weave with blue pinstripe.", colors: { primary: "#0f172a", secondary: "#38bdf8", glow: "#0ea5e9" } }),
  Object.freeze({ id: "aurora-chrome", name: "Aurora Chrome", slot: "sledSkin", price: 700, blurb: "Mirror chrome deck that shifts colour as you carve.", colors: { primary: "#c7d2fe", secondary: "#a5f3fc", glow: "#818cf8" } }),
  Object.freeze({ id: "candy-cane", name: "Candy Cane", slot: "sledSkin", price: 350, blurb: "Festive red and white racing stripes.", colors: { primary: "#dc2626", secondary: "#ffffff", glow: "#fca5a5" } }),

  Object.freeze({ id: "default-helmet", name: "Team Helmet", slot: "helmet", price: 0, default: true, blurb: "Aerodynamic snow helmet with visor.", colors: { primary: "#e2e8f0", secondary: "#0ea5e9", glow: "#7dd3fc" } }),
  Object.freeze({ id: "neon-visor", name: "Neon Visor", slot: "helmet", price: 300, blurb: "Glowing HUD visor wrapped around a matte shell.", colors: { primary: "#111827", secondary: "#22d3ee", glow: "#22d3ee" } }),
  Object.freeze({ id: "frost-crown", name: "Frost Crown", slot: "helmet", price: 500, blurb: "Crystal crest that catches every light.", colors: { primary: "#e0f2fe", secondary: "#a78bfa", glow: "#c4b5fd" } }),
  Object.freeze({ id: "aviator-goggles", name: "Aviator Goggles", slot: "helmet", price: 250, blurb: "Leather cap and amber glacier goggles.", colors: { primary: "#78350f", secondary: "#fbbf24", glow: "#fcd34d" } }),

  Object.freeze({ id: "none", name: "No Accessory", slot: "accessory", price: 0, default: true, blurb: "Keep it clean.", kind: "none" }),
  Object.freeze({ id: "trail-scarf", name: "Long Scarf", slot: "accessory", price: 200, blurb: "A long streaming scarf that whips in the wind.", kind: "scarf", colors: { primary: "#f43f5e", secondary: "#fde68a" } }),
  Object.freeze({ id: "pixel-pack", name: "Glow Pack", slot: "accessory", price: 400, blurb: "A tiny jet pack with twin cyan thrusters.", kind: "pack", colors: { primary: "#0f172a", secondary: "#55d6ff" } }),
  Object.freeze({ id: "lantern", name: "Ice Lantern", slot: "accessory", price: 300, blurb: "A floating crystal lantern that lights the trail.", kind: "lantern", colors: { primary: "#fef3c7", secondary: "#fbbf24" } }),

  Object.freeze({ id: "default-trail", name: "Snow Mist", slot: "trail", price: 0, default: true, blurb: "Soft powder kicked up by your sled.", effect: "mist" }),
  Object.freeze({ id: "aurora-ribbon", name: "Aurora Ribbon", slot: "trail", price: 550, blurb: "A glowing green-violet ribbon follows your carves.", effect: "aurora" }),
  Object.freeze({ id: "golden-spark", name: "Golden Sparks", slot: "trail", price: 500, blurb: "Molten gold embers spray from the runners.", effect: "gold" }),
  Object.freeze({ id: "frost-mist", name: "Diamond Dust", slot: "trail", price: 300, blurb: "Shimmering ice crystals hang in your wake.", effect: "diamond" }),

  Object.freeze({ id: "default-victory", name: "Podium Salute", slot: "victory", price: 0, default: true, blurb: "A classic arms-up finish pose.", kind: "salute" }),
  Object.freeze({ id: "podium-spin", name: "720 Spin", slot: "victory", price: 600, blurb: "A full aerial spin across the finish line.", kind: "spin" }),
  Object.freeze({ id: "snow-burst", name: "Snow Burst", slot: "victory", price: 450, blurb: "Explode a ring of powder on victory.", kind: "burst" }),
  Object.freeze({ id: "crowd-wave", name: "Crowd Wave", slot: "victory", price: 350, blurb: "Ride the finish line with a dramatic fist pump.", kind: "wave" }),
]);

export const SHOP_ITEM_BY_ID = Object.freeze(
  Object.fromEntries(SHOP_ITEMS.map((item) => [item.id, item])),
);

export const DEFAULT_OWNED_ITEMS = Object.freeze(
  SHOP_ITEMS.filter((item) => item.default || item.id === "none").map((item) => item.id),
);

export const ACHIEVEMENTS = Object.freeze([
  Object.freeze({ id: "first-race", name: "First Tracks", description: "Complete your first race.", icon: "flag" }),
  Object.freeze({ id: "first-win", name: "King of the Hill", description: "Win a multiplayer race.", icon: "trophy" }),
  Object.freeze({ id: "podium-finish", name: "On the Box", description: "Finish on the podium.", icon: "medal" }),
  Object.freeze({ id: "speed-demon", name: "Speed Demon", description: "Reach 120 km/h on the snow.", icon: "gauge" }),
  Object.freeze({ id: "globe-trotter", name: "Globe Trotter", description: "Race on all five winter environments.", icon: "map" }),
  Object.freeze({ id: "drift-master", name: "Drift Master", description: "Accumulate 20 seconds of drifting.", icon: "wind" }),
  Object.freeze({ id: "collector", name: "Style Icon", description: "Own five shop items.", icon: "shopping-bag" }),
  Object.freeze({ id: "level-5", name: "Seasoned Racer", description: "Reach level 5.", icon: "star" }),
]);

export const ACHIEVEMENT_BY_ID = Object.freeze(
  Object.fromEntries(ACHIEVEMENTS.map((achievement) => [achievement.id, achievement])),
);
