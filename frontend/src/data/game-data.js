export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

export const demoPlayer = {
  username: "FrostRider",
  level: 18,
  xp: 7240,
  nextLevelXp: 8000,
  totalRaces: 42,
  wins: 16,
  bestTime: "02:41.38",
  avatar: "FR",
};

export const routes = [
  {
    id: "pine-forest-trail",
    name: "Pine Forest Trail",
    difficulty: "Easy",
    environment: "Forest",
    distance: "1.2 km",
    bestTime: "02:41",
    tone: "forest",
    description: "A bright, forgiving run through snowy evergreens and wide, flowing turns.",
    features: ["Wide turns", "Forest shortcuts", "Gentle slopes"],
  },
  {
    id: "frozen-river",
    name: "Frozen River",
    difficulty: "Easy",
    environment: "River",
    distance: "1.3 km",
    bestTime: "02:56",
    tone: "river",
    description: "Glide across a frozen waterway where the fast line is never the grippy one.",
    features: ["Low-friction ice", "River bends", "Bank-side trail"],
  },
  {
    id: "alpine-mountain",
    name: "Alpine Mountain",
    difficulty: "Medium",
    environment: "Alpine",
    distance: "1.25 km",
    bestTime: "02:18",
    tone: "alpine",
    description: "A steep, technical descent with exposed rock and a precision inside line.",
    features: ["Switchbacks", "Rock gates", "Steep descent"],
  },
  {
    id: "snowfall-valley",
    name: "Snowfall Valley",
    difficulty: "Medium",
    environment: "Valley",
    distance: "1.5 km",
    bestTime: "02:32",
    tone: "valley",
    description: "A long valley sprint with falling snow, rolling drifts, and split routes.",
    features: ["Heavy snowfall", "Split route", "Drift fields"],
  },
  {
    id: "frozen-canyon",
    name: "Frozen Canyon",
    difficulty: "Hard",
    environment: "Canyon",
    distance: "1.1 km",
    bestTime: "01:59",
    tone: "canyon",
    description: "Thread narrow ice walls and commit to a risky shortcut above the gorge.",
    features: ["Narrow lines", "Ice pillars", "High-risk shortcut"],
  },
  {
    id: "extreme-blizzard",
    name: "Extreme Blizzard",
    difficulty: "Hard",
    environment: "Blizzard",
    distance: "1.4 km",
    bestTime: "02:24",
    tone: "blizzard",
    description: "A whiteout challenge where sharp instincts beat a clear view of the trail.",
    features: ["Whiteout", "Wind walls", "Low visibility"],
  },
];

export const demoRooms = [
  { code: "FROST7", name: "Midnight Sliders", route: "Frozen River", players: 6, maxPlayers: 10, privacy: "Public", host: "icepilot" },
  { code: "SNOW22", name: "First Tracks", route: "Pine Forest Trail", players: 3, maxPlayers: 6, privacy: "Public", host: "powderhound" },
  { code: "BLIZZ8", name: "No Brakes Club", route: "Extreme Blizzard", players: 8, maxPlayers: 10, privacy: "Public", host: "yeti_irl" },
];

export const demoLeaderboard = [
  { rank: 1, name: "icepilot", level: 42, wins: 128, time: "01:48.20", initials: "IP" },
  { rank: 2, name: "powderhound", level: 36, wins: 104, time: "01:51.08", initials: "PH" },
  { rank: 3, name: "yeti_irl", level: 31, wins: 89, time: "01:52.74", initials: "YI" },
  { rank: 4, name: "FrostRider", level: 18, wins: 16, time: "01:57.12", initials: "FR" },
  { rank: 5, name: "snowday", level: 27, wins: 61, time: "01:58.40", initials: "SD" },
  { rank: 6, name: "sledzeppelin", level: 24, wins: 54, time: "02:00.11", initials: "SZ" },
  { rank: 7, name: "ice_cream", level: 21, wins: 42, time: "02:01.83", initials: "IC" },
  { rank: 8, name: "mountainmood", level: 19, wins: 37, time: "02:03.55", initials: "MM" },
];

export const demoWeeklyLeaderboard = [
  { rank: 1, name: "icepilot", level: 42, wins: 12, time: "01:48.20", initials: "IP" },
  { rank: 2, name: "powderhound", level: 36, wins: 10, time: "01:51.08", initials: "PH" },
  { rank: 3, name: "yeti_irl", level: 31, wins: 9, time: "01:52.74", initials: "YI" },
  { rank: 4, name: "FrostRider", level: 18, wins: 6, time: "01:57.12", initials: "FR" },
  { rank: 5, name: "snowday", level: 27, wins: 5, time: "01:58.40", initials: "SD" },
  { rank: 6, name: "sledzeppelin", level: 24, wins: 4, time: "02:00.11", initials: "SZ" },
  { rank: 7, name: "ice_cream", level: 21, wins: 3, time: "02:01.83", initials: "IC" },
  { rank: 8, name: "mountainmood", level: 19, wins: 2, time: "02:03.55", initials: "MM" },
];

export const demoHistory = [
  { id: "r-401", route: "Frozen Canyon", date: "Today, 4:18 PM", position: 1, time: "02:12.84", xp: 240, tone: "canyon" },
  { id: "r-400", route: "Pine Forest Trail", date: "Today, 3:52 PM", position: 2, time: "02:49.15", xp: 160, tone: "forest" },
  { id: "r-399", route: "Alpine Mountain", date: "Yesterday", position: 1, time: "02:21.06", xp: 240, tone: "alpine" },
  { id: "r-398", route: "Frozen River", date: "Yesterday", position: 4, time: "03:10.44", xp: 80, tone: "river" },
];

export const characters = [
  { id: "explorer", name: "Snow Explorer", detail: "Trail-tested & ready", color: "#6fc9fa" },
  { id: "athlete", name: "Winter Athlete", detail: "Built for the podium", color: "#e991ff" },
  { id: "penguin", name: "Penguin", detail: "Tiny wings, big speed", color: "#99e4da" },
  { id: "snowman", name: "Snowman", detail: "Chill under pressure", color: "#e7f3ff" },
  { id: "adventurer", name: "Mountain Adventurer", detail: "Knows every ridge", color: "#ffbd76" },
  { id: "robot", name: "Robot", detail: "Precision on ice", color: "#a9b7ff" },
];

export const sleds = [
  { id: "wooden", name: "Wooden Sled", detail: "Classic craftsmanship", color: "#c58c63" },
  { id: "racing", name: "Racing Sled", detail: "A sharper line, every time", color: "#ff716e" },
  { id: "tube", name: "Snow Tube", detail: "All bounce, all fun", color: "#b58cff" },
  { id: "sport", name: "Sport Sled", detail: "Lightweight and nimble", color: "#5bd9bd" },
  { id: "heavy", name: "Heavy Sled", detail: "Grip through the rough", color: "#f6b54c" },
  { id: "futuristic", name: "Futuristic Sled", detail: "Tomorrow's fastest line", color: "#55c7f7" },
  { id: "monster", name: "Monster Sled", detail: "Big energy, bigger turns", color: "#98cf62" },
  { id: "compact", name: "Compact Sled", detail: "Small frame, quick exit", color: "#ef8cb3" },
];

export const demoLobbyPlayers = [
  { name: "FrostRider", initials: "FR", ready: true, host: true, character: "Snow Explorer", sled: "Racing Sled" },
  { name: "icepilot", initials: "IP", ready: true, character: "Winter Athlete", sled: "Sport Sled" },
  { name: "powderhound", initials: "PH", ready: false, character: "Penguin", sled: "Wooden Sled" },
  { name: "snowday", initials: "SD", ready: true, character: "Mountain Adventurer", sled: "Futuristic Sled" },
];
