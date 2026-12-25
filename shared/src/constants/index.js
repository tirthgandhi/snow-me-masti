export const ROOM_CODE_LENGTH = 5;
export const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 24 clear letters (no I, O)
export const CODE_DIGITS = "23456789"; // 8 clear digits (no 0, 1)
export const CODE_ALPHABET = `${CODE_LETTERS}${CODE_DIGITS}`;

export const SCATTER_CONFIG = Object.freeze({
  MAX_PLAYERS: 12,
  MIN_PLAYERS: 1,
  CATEGORIES_PER_ROUND: 12,
  MAX_ANSWER_LENGTH: 80,
  MAX_NAME_LENGTH: 20,
  // Original 20-sided Scattergories die letters (no Q, U, V, X, Y, Z)
  DIE_LETTERS: "ABCDEFGHIJKLMNOPRSTW",
  DURATION_OPTIONS_SEC: Object.freeze([60, 90, 120, 150, 180]),
  DEFAULT_DURATION_SEC: 120,
  ROUNDS_OPTIONS: Object.freeze([1, 2, 3, 4, 5]),
  DEFAULT_ROUNDS: 3,
  ROLLING_DURATION_MS: 4000,
  DISCONNECT_GRACE_MS: 45_000,
  ROOM_IDLE_TTL_MS: 30 * 60 * 1000,
  STATUSES: Object.freeze(["lobby", "rolling", "playing", "review", "finished"]),
});

export const PLAYER_COLORS = Object.freeze([
  { bg: "#e63946", soft: "#ffe3e6", name: "Red" },
  { bg: "#2563eb", soft: "#dbeafe", name: "Blue" },
  { bg: "#f59e0b", soft: "#fef3c7", name: "Yellow" },
  { bg: "#16a34a", soft: "#dcfce7", name: "Green" },
  { bg: "#9333ea", soft: "#f3e8ff", name: "Purple" },
  { bg: "#ec4899", soft: "#fce7f3", name: "Pink" },
  { bg: "#0891b2", soft: "#cffafe", name: "Teal" },
  { bg: "#ea580c", soft: "#ffedd5", name: "Orange" },
  { bg: "#4f46e5", soft: "#e0e7ff", name: "Indigo" },
  { bg: "#65a30d", soft: "#ecfccb", name: "Lime" },
  { bg: "#be123c", soft: "#ffe4e6", name: "Rose" },
  { bg: "#0f766e", soft: "#ccfbf1", name: "Emerald" },
]);

export const AVATAR_ICONS = Object.freeze([
  "rocket", "star", "flame", "bolt", "ghost", "cat",
  "dog", "bot", "music", "pizza", "gamepad", "flower",
]);

// 12 classic Scattergories-style category lists (12 categories each, no repeats across lists).
export const CATEGORY_LISTS = Object.freeze([
  Object.freeze([
    "A boy's name", "A girl's name", "A food", "Cities",
    "Things in a refrigerator", "Famous characters", "Things that are blue", "Items in a suitcase",
    "Things that fly", "Occupations", "Countries", "Body parts",
  ]),
  Object.freeze([
    "Cartoon characters", "Things that are red", "Things you do every morning", "Sports",
    "Animals", "Things in a kitchen", "Types of music", "Movies",
    "Fruits", "School subjects", "Things with wheels", "Clothing items",
  ]),
  Object.freeze([
    "Superheroes or villains", "Things that are cold", "Vegetables", "Holidays",
    "Games", "Things in the ocean", "Musical instruments", "Famous landmarks",
    "Things that make noise", "Hobbies", "Flowers or trees", "Things you wear",
  ]),
  Object.freeze([
    "Disney characters", "Things at a birthday party", "Snacks", "Things in an office",
    "Vehicles", "Birds", "Things made of glass", "Things found in water",
    "Famous singers or bands", "Spices or condiments", "Things in a bathroom", "Toys",
  ]),
  Object.freeze([
    "A nickname", "Something round", "Things at a beach", "Desserts",
    "Farm animals", "Things that are green", "Electronic devices", "Places to visit",
    "Accessories", "Weather events", "Things in a backpack", "Things with buttons",
  ]),
  Object.freeze([
    "Video game characters", "Things that are yellow", "Breakfast foods", "Insects or bugs",
    "Things at a wedding", "Space things", "Household chores", "Things at a park",
    "Tools", "Things made of metal", "Types of shops", "Languages",
  ]),
  Object.freeze([
    "Book or movie titles", "Things that are black", "Drinks", "Things in a classroom",
    "Sea creatures", "Musicians or bands", "Things you plug in", "Trees or plants",
    "Sports equipment", "Things with keys", "Emotions", "Things in a wallet",
  ]),
  Object.freeze([
    "Fairy tale characters", "Things that are white", "Sweets", "Indian cities",
    "Things in a garden", "Jobs people do at night", "Board games", "Things made of paper",
    "Things that roll", "Shoes", "Things at a restaurant", "Famous buildings",
  ]),
  Object.freeze([
    "A last name", "Things that are hot", "Fast foods", "Countries in Asia",
    "Things in a car", "Cartoon animals", "Things in a hospital", "Ball games",
    "Things that shine", "Hats or caps", "Things on a desk", "Festival foods",
  ]),
  Object.freeze([
    "Heroes from stories", "Things that are soft", "Soups or curries", "Rivers or lakes",
    "Things at a circus", "Inventions", "Things in a drawer", "Dance styles",
    "Things with stripes", "Jewelry", "Things at a market", "Bridges or towers",
  ]),
  Object.freeze([
    "A nickname for a friend", "Things that are brown", "Sandwiches or wraps", "Island countries",
    "Things in a zoo", "Famous scientists or inventors", "Things that spin", "Camping gear",
    "Musical terms or songs", "Things in a craft box", "Things with screens", "World records",
  ]),
  Object.freeze([
    "A baby name", "Things that are purple", "Chocolates or candies", "Famous landmarks at night",
    "Things in a gym", "Mythical creatures", "Things made of wood", "Winter things",
    "Things at a picnic", "Uniforms", "Things in a treasure chest", "Things that glow",
  ]),
]);
