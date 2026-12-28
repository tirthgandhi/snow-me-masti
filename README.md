<div align="center">

# ❄️ SNOW ME MASTI

### Carve the summit. Own the valley.

A cinematic 3D multiplayer snow-skating racer that runs entirely in the browser — invite-only rooms, a five-section downhill mountain, cosmetic customization, and equal physics for every racer on the snow.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=three.js&logoColor=white)](https://threejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-realtime-010101?logo=socket.io&logoColor=white)](https://socket.io/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)

**Play instantly as a guest · No downloads · Up to 10 racers per room**

</div>

---

## 🏔️ What is Snow Me Masti?

**Snow Me Masti** is a browser-based 3D multiplayer snow-skating racing game. Drop into a cinematic alpine world, create a private room in seconds, and share a unique **`SNOW-####`** code with friends. Race down a scenic summit-to-valley mountain in real time, drift through powder and ice, hit boost pads and ramps, then climb the podium for XP, coins and cosmetics.

Built on a deterministic shared physics core, the game runs an authoritative 30 Hz simulation on the server while the browser predicts your own skater locally and smoothly interpolates everyone else.

---

## ✨ Highlights

- 🎬 **Cinematic 3D intro & living menu** — an animated skater carves a snow-covered mountain behind a glassmorphic landing experience with a 3D world preview.
- 🏂 **True 3D downhill riding** — React Three Fiber + `@react-three/rapier` render snowy peaks, pine forests, frozen lakes, icy paths, cliffs, wooden bridges, cabins, lamps, gates and drifting snowfall.
- 🏁 **Five-section descent** — one continuous point-to-point race from **Mountain Summit → Forest Descent → Steep Mountain Pass → Frozen Valley → Mountain Finish**.
- 🔐 **Invite-only rooms** — every room gets a unique `SNOW-####` code. There is no public lobby list or room browser; share your code or invite link with friends.
- 🤝 **Up to 10 racers** — host picks the trail and run settings, racers ready up, host starts the race; late joiners get clear invalid, full, started or expired room messages.
- 🎨 **Cosmetic-only customization** — pick from 10 skaters, 5 sleds, outfits, helmets, accessories, board skins, trail effects and victory celebrations. **Every skater and sled handles identically** — pure skill, equal physics.
- 🧠 **Advanced shared physics** — slope gravity, five snow/ice surface types, drift and lateral slide, jumps and air control, landings, balance and crash recovery, obstacle collisions, racer-to-racer knockback, boost pads and slipstream.
- 🤖 **Single-player modes** — **Quick Race** against five autopilot bots, **Time Trial**, and **Practice**.
- 👤 **Optional accounts** — sign in to save XP, coins, purchases, friends and leaderboard times via **MongoDB Atlas + JWT**. Guests can still race; progress is simply not saved.
- 🛠️ **Deep settings** — graphics quality presets, resolution scale, fullscreen, audio volumes, rebindable keys, UI scale, reduced motion and accessibility options.
- 🔌 **Resilient multiplayer** — automatic return to the nearest point on the trail if a racer leaves the route, reconnect within the grace period to reclaim your seat, host migration if the host leaves, host kick, automatic room cleanup and synchronized results.

---

## 🗺️ Trails

### Featured descent

| Trail | Difficulty | Format | Character |
|---|---|---|---|
| **Summit to Valley Descent** | Expert | Single downhill run · 5 sections | One epic point-to-point run through the mountain summit, pine forests, steep pass, frozen valley and the valley finish stadium |

### Bonus circuits

| Trail | Difficulty | Character |
|---|---|---|
| **Alpine Mountain Rush** | Easy | Broad glacier slopes beneath towering peaks |
| **Frozen Lake Challenge** | Medium | Flat-out slides across a mirror of black ice ringed by snowy shores |
| **Snow Forest Adventure** | Hard | Sweeping powder runs through glowing pines and hidden village lights |
| **Ice Cave Extreme** | Hard | Narrow crystal caverns with blue ice, glowing arches and blind bends |
| **Arctic Blizzard Extreme** | Hard | A long, howling storm circuit for fearless skaters chasing the aurora |

---

## 🎮 Game Modes

| Mode | Players | What to expect |
|---|---|---|
| **Quick Race** | You + 5 bots | Jump straight into the downhill against autopilot rivals |
| **Create Room** | Up to 10 friends | Host configures the room, shares the `SNOW-####` code, everyone readies up and races |
| **Join Room** | Up to 10 friends | Enter a name and room code (or open an invite link) to drop into the lobby |
| **Time Trial** | Solo | Chase your fastest run and climb the leaderboard if signed in |
| **Practice** | Solo | Free-ride the mountain with no timer pressure |

---

## 🕹️ Controls

| Action | Keyboard | Touch |
|---|---|---|
| Accelerate | `W` / `↑` | **GAS** |
| Brake / reverse | `S` / `↓` | **BRAKE** |
| Steer | `A` / `D` or `←` / `→` | **◀** / **▶** |
| Drift / powerslide | `Shift` | **DRIFT** |
| Jump | `Space` | **JUMP** |
| Toggle physics debug overlay | `F3` (in race) | — |

All keys can be rebound in **Settings → Controls**. Touch controls appear automatically on small or touch devices. Ride over glowing pads for a temporary boost and launch off ramps to catch air.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 6, React Router 7, Three.js, React Three Fiber, Drei, Rapier, Framer Motion, Zustand, Lucide, plain CSS modules/features |
| **Shared** | `@snow-me-masti/shared` — deterministic physics engine, map splines, constants, Socket.IO event names, Zod validation schemas |
| **Backend** | Node.js, Express 4, Socket.IO 4, Zod, JWT, bcryptjs, helmet, CORS, rate limiting |
| **Database** | MongoDB Atlas via Mongoose 9 (accounts, progression, shop, friends, leaderboards) with an automatic in-memory fallback for local development |
| **Testing** | Vitest + React Testing Library utilities (frontend), Node.js test runner + Socket.IO integration flows (backend) |
| **Audio** | Live Web Audio API synthesis — no sound files to download |

---

## 🚀 Getting Started

### Requirements

- **Node.js** `22.12+`, `24+`, or `26+`
- **npm**
- Optional: MongoDB Atlas connection string for persistent accounts and leaderboards

### Run locally

```bash
# 1. Install all workspace dependencies
npm install

# 2. Start the frontend and backend together
npm run dev
```

Open **http://localhost:5173/** 🌐

The backend starts on **http://127.0.0.1:5000/** by default. `scripts/dev.mjs` picks a free port automatically if 5000 is busy.

### Configure accounts (optional in development)

Copy `backend/.env.example` to `backend/.env` and fill in only what you need:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
NODE_ENV=development

# Optional in development; required in production
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority
MONGODB_DB=snow_me_masti
JWT_SECRET=replace-with-a-long-random-secret
```

Without `MONGODB_URI`, the server uses an in-memory account store in non-production so you can still test sign-up, shop and progression locally. **Production requires both `MONGODB_URI` and `JWT_SECRET`.**

> **Never commit real credentials.** `backend/.env` is git-ignored.

### Useful commands

| Command | Description |
|---|---|
| `npm run dev` | Launch frontend + backend dev servers |
| `npm run dev -- --port 7100` | Use a custom frontend port |
| `npm run dev -- --host 0.0.0.0` | Expose the dev server on your local network |
| `npm run build` | Production Vite build + backend syntax check |
| `npm run lint` | ESLint across frontend, backend and shared workspaces |
| `npm test` | Run frontend and backend test suites |
| `npm run maps:verify` | Validate all six trail geometries |

---

## 🧪 Quality Checks

```bash
npm run lint        # ESLint (frontend + backend + shared)
npm test            # 53 tests: physics, maps, rooms, sockets, accounts, UI routing
npm run build       # Vite production bundle + backend syntax check
npm run maps:verify # Trail geometry sanity checks
```

The test suite covers shared physics, map geometry, anti-cheat, room lifecycle, Socket.IO multiplayer flows, account/shop/social persistence, and frontend routing/rendering.

---

## 🧭 Project Layout

```text
snow-me-masti/
├─ shared/
│  └─ src/
│     ├─ physics/        Deterministic snow-skating physics engine (slope, drift, jump, balance, collisions, wind)
│     ├─ maps/           Six trail definitions, spline sampling, starting grids, checkpoints
│     ├─ constants/      Race config, skaters, sleds, cosmetics, modes, achievements
│     ├─ validation/     Zod schemas for REST + Socket.IO payloads
│     └─ events/         Socket event names
├─ backend/
│  ├─ src/
│  │  ├─ game/           Authoritative race loop, bots, checkpoints, anti-cheat, room codes
│  │  ├─ services/       RoomManager, AccountService
│  │  ├─ stores/         MemoryStore + MongoStore
│  │  ├─ routes/         Auth, shop, friends, leaderboards
│  │  ├─ sockets/        Ack-based Socket.IO gateway and origin policy
│  │  ├─ db/             Mongoose models
│  │  ├─ middleware/     Auth, error handling
│  │  └─ controllers/    Health endpoint
│  └─ test/              Unit + integration + Socket.IO flow tests
├─ frontend/
│  ├─ public/
│  │  ├─ maps/           Licensed trail card photos + credits
│  │  └─ models/         Animated skater model for the cinematic intro
│  └─ src/
│     ├─ pages/          LandingPage, RoomPage
│     ├─ components/     Intro, landing setup, menu panels, room HUD/lobby/results, UI
│     ├─ game3d/         R3F scene, procedural track builders, racers, FX, sky/weather, Rapier physics
│     ├─ context/        RoomProvider (Socket.IO session, reconnect, clock sync)
│     ├─ store/          Zustand game/account/settings store
│     ├─ styles/         Glassmorphic dark-navy/icy-blue UI stylesheets
│     └─ audio/          Web Audio engine
├─ docs/                 Architecture, physics, room lifecycle, credits
└─ scripts/              Dev launcher + trail verification
```

---

## 🔌 Realtime & API Surface

### Core HTTP endpoints

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/health` | Server status, online racer/room counts |
| `GET` | `/api/maps` | Public trail catalogue |
| `GET` | `/api/rooms/:code` | Validate an invite code before joining |
| `POST` | `/api/auth/register` · `/api/auth/login` | Create account / sign in with JWT |
| `GET` | `/api/auth/me` · `PATCH /api/profile` | Profile + progression |
| `GET/POST` | `/api/shop` · `/api/shop/buy` · `/api/shop/equip` | Cosmetics shop and equipment |
| `GET/POST/DELETE` | `/api/friends` | Friends list |
| `GET` | `/api/leaderboards` | Leaderboard times |

Room browsing (`GET /api/rooms`) is intentionally disabled (`404 ROOM_DISCOVERY_DISABLED`) — rooms are invite-only.

### Key Socket.IO events

- **Client → server:** `room:create`, `room:join`, `room:rejoin`, `room:leave`, `room:settings`, `player:ready`, `player:skater`, `player:sled`, `player:kick`, `race:start`, `race:input`, `practice:end`
- **Server → client:** `room:state`, `room:closed`, `player:kicked`, `error`

The server owns all simulation, checkpoints, placement, timers and results. Clients only send validated inputs, rate-limited per socket.

---

## 📚 Documentation

- [Architecture & realtime protocol](ARCHITECTURE.md)
- [Advanced physics system](docs/PHYSICS.md)
- [Room lifecycle & cleanup rules](docs/ROOM-LIFECYCLE.md)
- [Image & model credits](frontend/public/maps/CREDITS.md)

---

## 🧊 Credits

- Trail card photographs are freely licensed Wikimedia Commons images (see [`frontend/public/maps/CREDITS.md`](frontend/public/maps/CREDITS.md)).
- Intro skater model is the animated Mixamo **Xbot** character from the three.js examples.
- Built with React, Three.js, React Three Fiber, Rapier, Socket.IO and MongoDB.

<div align="center">

**Ready to carve?** ❄️ [Start the dev server](#-getting-started) and share your first `SNOW-####` room code.

</div>
