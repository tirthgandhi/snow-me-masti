
# ❄️ SNOW ME MASTI 🛷
### Ride the Snow. Rule the Race.

<p align="center">
  <b>Experience the ultimate multiplayer snow sled racing adventure!</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-In%20Development-orange?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Game-3D%20Multiplayer-blue?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Players-Up%20to%2010-00BFFF?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Database-MongoDB%20Atlas-green?style=for-the-badge" />
</p>

---

## 🌨️ About The Project

**SNOW ME MASTI** is an exciting 3D multiplayer browser-based sled racing game where players can experience thrilling races across beautiful snowy mountains, frozen rivers, icy tracks, and challenging winter environments.

Create your own racing room, invite your friends, customize your character and sled, choose your favorite racing route, and compete to become the ultimate snow racing champion!

The game supports up to **10 players in a single room**, providing a fun and competitive multiplayer experience.

> **Development status:** The repository includes the architecture, project foundation, Atlas database models/services, and a responsive UI preview for the player experience. Account, room, lobby, leaderboard, and race API endpoints and the authoritative multiplayer game loop are not connected yet. Sample player/room/race data is isolated in the frontend demo data module and is never presented as live data unless preview mode is explicitly enabled. See [ARCHITECTURE.md](./ARCHITECTURE.md) and [database documentation](./docs/DATABASE.md).

## 🎮 Key Features

- 👥 **Multiplayer Racing:** Play with up to 10 players in a room.
- 🏠 **Room Creation:** Create public or private racing rooms.
- 🔗 **Invite Friends:** Share room codes and invitation links.
- 🧑 **Character Customization:** Choose different characters, outfits, helmets, and accessories.
- 🛷 **Sled Customization:** Select different sleds, colors, and designs.
- 🏔️ **Multiple Racing Routes:** Explore unique snowy environments.
- 🌦️ **Dynamic Weather:** Experience snowfall, fog, sunshine, and blizzards.
- ❄️ **Snow Effects:** Enjoy realistic snow particles and snow trails.
- 🏁 **Live Racing:** Compete with real-time player synchronization.
- 🏆 **Leaderboards:** Track race rankings, wins, and player performance.
- ⚙️ **Room Host Controls:** Configure racing settings before starting.
- 📊 **Player Statistics:** Track racing history and achievements.

## 🏔️ Racing Routes

| Route | Difficulty | Environment |
|---|---|---|
| 🌲 Pine Forest Trail | Easy | Snowy pine forest |
| 🧊 Frozen River | Easy | Slippery frozen river |
| ⛰️ Alpine Mountain | Medium | Steep mountain slopes |
| ❄️ Snowfall Valley | Medium | Deep snowy valley |
| 🏔️ Frozen Canyon | Hard | Narrow icy tracks |
| 🌨️ Extreme Blizzard | Hard | Heavy snow and low visibility |

## 🌦️ Weather System

Experience different weather conditions:

- ☀️ Sunny
- ☁️ Cloudy
- ❄️ Light Snowfall
- 🌨️ Heavy Snowfall
- 🌪️ Blizzard
- 🌫️ Fog
- 🌅 Sunset
- 🌙 Night

## 🕹️ UI Preview Controls

With `VITE_DEMO_MODE=true`, the gameplay screen provides a local visual preview: `A`/`D` or arrow keys steer, and `W` tucks. These controls do not run the production physics or multiplayer simulation.

## 🛠️ Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- Tailwind CSS
- React Router
- Axios
- Framer Motion
- Zustand
- Lucide React
- Socket.IO Client

### 3D Game Development
- Three.js
- React Three Fiber
- React Three Drei
- Rapier Physics
- GLTF / GLB Models

### Backend
- Node.js
- Express.js
- REST APIs
- Socket.IO
- Mongoose
- Zod
- Helmet, CORS, Express Rate Limit

### Database
- MongoDB Atlas
- Mongoose

### Authentication
- JWT
- bcrypt

### Tools
- Git
- GitHub
- VS Code

## 🏗️ Project Architecture

```text
snow-me-masti/
├── frontend/
│   └── src/
│       ├── app/ pages/ routes/ layouts/
│       ├── components/ assets/ constants/
│       ├── services/ socket/ stores/ hooks/
│       └── game/
│           ├── scenes/ characters/ sleds/ physics/
│           ├── routes/ weather/ camera/ animations/
│           └── effects/ HUD/ audio/
├── backend/
│   └── src/
│       ├── config/ models/ controllers/ routes/
│       ├── middleware/ services/ sockets/ validators/
│       └── utils/ constants/ game/
├── shared/
│   └── src/
│       └── constants/ events/ game-config/ validation/
├── docs/
├── ARCHITECTURE.md
├── package.json
├── package-lock.json
├── .gitignore
└── README.md
```

## 🚀 Getting Started

### Prerequisites

- Node.js 22.12+, 24.x, or 26+ and npm.
- A MongoDB Atlas URI for database-backed readiness and future persistence.

### 1. Install workspace dependencies

Run from the repository root:

```powershell
npm install
```

### 2. Configure local environment

Copy the examples to local environment files (PowerShell):

```powershell
Copy-Item frontend\.env.example frontend\.env
Copy-Item backend\.env.example backend\.env
```

To preview the UI flows with clearly labelled sample data, set `VITE_DEMO_MODE=true` in `frontend\.env`. Keep it `false` to use the API integration states; currently only the health endpoint is implemented for the application API.

Set `JWT_SECRET` in `backend\.env` to a randomly generated secret of at least 32 characters. For example:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set `MONGODB_URI` to your MongoDB Atlas connection URI. Leaving it blank allows the API process to start, but `/api/health` will report `503` and a degraded database status. Do not commit `.env` files or credentials.

### 3. Start frontend and backend

From the repository root:

```powershell
npm run dev
```

The frontend is served at `http://localhost:5173`; the API listens on `http://localhost:5000`. To start one service, use `npm run dev:frontend` or `npm run dev:backend`.

### 4. Verify

```powershell
npm run lint
npm test
npm run build
```

Visit `http://localhost:5000/api/health`. It returns `200` only when MongoDB is connected; when MongoDB is unconfigured or disconnected, it returns `503` with the actual database status.

## 🗺️ Development Roadmap

- [x] Project structure and initial configuration scaffolding
- [x] MongoDB Atlas connection, models, indexes, and database services
- [x] Responsive UI page layouts and reusable components
- [ ] Connect frontend screens to feature APIs
- [ ] User registration and login
- [ ] Player dashboard
- [ ] Create and join racing rooms
- [ ] Multiplayer lobby
- [ ] Character customization
- [ ] Sled customization
- [ ] First playable 3D racing track
- [ ] Sled physics and movement
- [ ] Socket.IO multiplayer synchronization
- [ ] Live racing and countdown
- [ ] Multiple racing routes
- [ ] Dynamic weather and snow effects
- [ ] Race results and leaderboard
- [ ] Performance optimization
- [ ] Testing with 8–10 players
- [ ] Deployment

## 🔒 Security

- Secure password hashing with bcrypt.
- JWT-based authentication.
- Protected APIs and routes.
- Server-side room permissions.
- Room capacity validation.
- Secure environment variables.
- Server-side race result validation.

## 🎯 Project Vision

Our goal is to create a fun, immersive, and competitive multiplayer snow racing experience directly in the browser.

Whether racing through frozen rivers, sliding down snowy mountains, or challenging friends during a blizzard, **SNOW ME MASTI** brings winter racing excitement to everyone!

---

<p align="center">
  ❄️ <b>SNOW ME MASTI</b> 🛷
  <br/>
  <i>Ride Fast. Slide Hard. Have Masti!</i>
  <br/><br/>
  Made with ❤️ and ❄️
</p>
