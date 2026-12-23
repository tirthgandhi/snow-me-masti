export const GAME_CONSTANTS = Object.freeze({
  MIN_PLAYERS_TO_START: 2,
  MAX_PLAYERS_PER_ROOM: 10,
  SERVER_TICK_RATE_HZ: 30,
  SNAPSHOT_RATE_HZ: 15,
});

export const ROOM_CONFIG = Object.freeze({
  DEFAULT_MAX_PLAYERS: 10,
  MIN_MAX_PLAYERS: 2,
  MAX_MAX_PLAYERS: GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM,
  VISIBILITIES: Object.freeze(["public", "private"]),
  STATUSES: Object.freeze([
    "waiting",
    "countdown",
    "racing",
    "finished",
    "closed",
    "cancelled",
  ]),
});

export const PLAYER_CONFIG = Object.freeze({
  READY_STATES: Object.freeze(["ready", "not-ready"]),
});

export const WEATHER_CONFIG = Object.freeze({
  TYPES: Object.freeze([
    "sunny",
    "cloudy",
    "light_snow",
    "heavy_snow",
    "blizzard",
    "fog",
    "sunset",
    "night",
  ]),
});

export const SURFACE_CONFIG = Object.freeze({
  TYPES: Object.freeze(["powder", "packed_snow", "ice", "mixed"]),
});

export const ROUTE_CONFIG = Object.freeze([
  Object.freeze({ id: "pine-forest-trail", name: "Pine Forest Trail", difficulty: "easy" }),
  Object.freeze({ id: "frozen-river", name: "Frozen River", difficulty: "easy" }),
  Object.freeze({ id: "alpine-mountain", name: "Alpine Mountain", difficulty: "medium" }),
  Object.freeze({ id: "snowfall-valley", name: "Snowfall Valley", difficulty: "medium" }),
  Object.freeze({ id: "frozen-canyon", name: "Frozen Canyon", difficulty: "hard" }),
  Object.freeze({ id: "extreme-blizzard", name: "Extreme Blizzard", difficulty: "hard" }),
]);
