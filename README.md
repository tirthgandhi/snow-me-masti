# SCATTER MASTI — Classic Categories Word Party

A clean, real-time multiplayer party game inspired by the original **Scattergories** board game.

## What you get

- **Single landing page (`/`)** with only two actions: **Create a Room** and **Join a Room** (plus your player name). No login, no dashboards, no routes or game modes.
- **5-character room codes** mixing uppercase letters and digits (for example `A7K2P`, without confusing characters like `O`/`0` or `I`/`1`), with **Copy code** and **Copy invite link** buttons. Invite links pre-fill the code on the landing page (`/?code=A7K2P`).
- **Room lobby** showing:
  - Players in join order (queue `#1`, `#2`, …), each with a colorful avatar icon, host crown, and ready status (up to 12 players).
  - Host settings for **Rounds** (1–5) and **Timer per round** (1 min to 3 min).
  - The original **20-letter die** preview and the **12-category pack** preview.
- **Scattergories game loop** with classic styling (cream category cards, tilted colored letter tiles, 20-sided letter die):
  1. **Roll the letter** — animated die lands on a letter from the original 20-letter die (`A–W`, no `Q, U, V, X, Y, Z`), without repeating letters within a game.
  2. **Answer 12 categories** — live countdown timer with optional beeps, auto-saving answers, letter hints, Enter to jump to the next row, and live player progress (`X/12` / `Done ✓`). When everyone marks Done, scoring starts early.
  3. **Original scoring** — answers must start with the rolled letter. Unique valid answers score **1 point**; duplicates score **0**. Host can accept/reject disputed answers with live score recalculation.
  4. **Final podium & scorecard** — round-by-round breakdown and **Back to Lobby & Play Again**.
- **Resilient sessions** — refreshing a browser tab rejoins your seat automatically; host leaving transfers host to the next player. Rooms run in memory on the server, so **MongoDB is not required** to play.

## Tech stack

- **Frontend:** React 19, Vite, React Router, Socket.IO Client, Framer Motion, Lucide icons
- **Backend:** Node.js, Express, Socket.IO, Zod (in-memory room manager)
- **Shared:** Shared room/game constants, events, and Zod validators (`shared/`)

## Running locally

Requires Node.js 22.12+ / 24+ and npm.

```bash
npm install
npm run dev
```

- `npm run dev` starts both the backend and the Vite frontend, automatically picking a free backend port (default `5000`, falls back if busy) and wiring the frontend socket directly to it.
- Pass `-- --port 7100` (or `--port=7100`) to choose the frontend port, and `-- --host 0.0.0.0` to set the host.
- Open two browser windows/tabs to test host and guest play side by side (player sessions are stored per-tab).

## Checks

```bash
npm run lint
npm test
npm run build
```

## Project layout

```text
scripts/dev.mjs                     Dev launcher (backend + frontend with port forwarding)
shared/src/                         Constants (categories, die, colors), events, validators
backend/src/
  game/scatter-game.js              Code generator, letter matching, review scoring
  services/room-manager.js          In-memory rooms, timers, host migration, serialization
  sockets/index.js                  Socket.IO create/join/rejoin/game handlers
  server.js                         HTTP + Socket.IO entry point
frontend/src/
  pages/LandingPage.jsx             Single landing page (Create / Join room)
  pages/RoomPage.jsx                Room shell routing lobby / roll / play / review / results
  components/scatter/               Lobby, die roll, answer sheet, review, podium views
  context/RoomProvider.jsx          Socket session & room state provider
```
