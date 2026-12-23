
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

## 🕹️ Game Controls

| Key | Action |
|---|---|
| W | Accelerate |
| S | Brake |
| A | Turn Left |
| D | Turn Right |
| SPACE | Jump |
| SHIFT | Drift / Boost |
| C | Change Camera |
| R | Reset Position |
| E | Emote |
| ESC | Pause |

## 🛠️ Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- Tailwind CSS
- Framer Motion
- Zustand
- Lucide React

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
│
├── frontend/
│   ├── public/
│   │   ├── models/
│   │   ├── textures/
│   │   ├── sounds/
│   │   └── icons/
│   │
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── game/
│       ├── socket/
│       ├── store/
│       ├── hooks/
│       └── services/
│
├── backend/
│   └── src/
│       ├── config/
│       ├── models/
│       ├── controllers/
│       ├── routes/
│       ├── middleware/
│       ├── services/
│       └── sockets/
│
├── shared/
│   ├── constants/
│   ├── events/
│   └── gameConfig/
│
├── .env.example
├── .gitignore
└── README.md
```

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git
- MongoDB Atlas account

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/snow-me-masti.git
```

### 2. Navigate to Project

```bash
cd snow-me-masti
```

### 3. Install Frontend Dependencies

```bash
cd frontend
npm install
```

### 4. Install Backend Dependencies

Open another terminal:

```bash
cd backend
npm install
```

### 5. Configure Environment Variables

Create a `.env` file inside the backend folder.

```env
PORT=5000
MONGODB_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_secret_key
CLIENT_URL=http://localhost:5173
```

**Important:** Never upload your actual `.env` file or database credentials to GitHub.

### 6. Start the Backend

```bash
npm run dev
```

### 7. Start the Frontend

```bash
npm run dev
```

Open the local frontend URL displayed in your terminal.

## 🗺️ Development Roadmap

- [ ] Project setup and configuration
- [ ] MongoDB Atlas integration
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
