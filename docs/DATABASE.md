# SNOW ME MASTI — Atlas database

## Configuration

The application uses MongoDB Atlas exclusively. `MONGODB_URI` must use an Atlas `mongodb+srv://` URI; local `mongodb://` URIs are rejected by environment validation. Mongoose selects the database name `snow_me_masti` through `MONGODB_DB_NAME`, defaulting to that value.

Create a least-privilege Atlas database user with read/write access only to `snow_me_masti`, and allow the application host in the Atlas IP access list. Store the URI in the ignored `backend/.env`; never log or commit it. The URI and JWT secret are independent credentials.

Useful commands from the repository root:

```powershell
npm run db:verify --workspace backend
npm run db:indexes --workspace backend
npm run db:seed:routes --workspace backend
npm run db:cleanup:rooms --workspace backend
```

`db:verify` performs an Atlas ping. `db:indexes` creates indexes declared by the models. `db:seed:routes` inserts missing route version 1 records and does not replace existing records. `db:cleanup:rooms` removes expired invitations and rooms. The latter three commands write to Atlas and should be run with the intended Atlas environment configured.

## Collections and relationships

Only the eight requested collections are used:

```mermaid
erDiagram
  USERS ||--o| PLAYER_CUSTOMIZATIONS : owns
  USERS ||--o{ ROOMS : hosts_or_joins
  ROUTES ||--o{ ROOMS : selected_by
  ROOMS ||--o{ RACES : starts
  ROUTES ||--o{ RACES : used_by
  RACES ||--o{ RACE_PARTICIPANTS : contains
  USERS ||--o{ RACE_PARTICIPANTS : joins
  RACES ||--o{ RACE_RESULTS : produces
  USERS ||--o{ RACE_RESULTS : earns
  USERS ||--o| LEADERBOARDS : ranks
```

| Collection | Model | Design |
|---|---|---|
| `users` | `User` | Authentication identity, profile, account status, and bounded statistics. `passwordHash` is selected out by default and removed by both JSON serializers. |
| `player_customizations` | `PlayerCustomization` | One loadout per user; cosmetics are stored together because they are read and updated together. |
| `rooms` | `Room` | Host, settings, bounded member IDs (maximum 10), and up to 10 hashed invite records. |
| `routes` | `Route` | Versioned, mostly immutable route manifest with bounded terrain profile, checkpoints, obstacles, shortcuts, finish line, weather options, and asset references. |
| `races` | `Race` | References room and route; embeds an immutable settings/version snapshot for historical interpretation. |
| `race_participants` | `RaceParticipant` | One document per player/race, including a copied race loadout, finish state, and checkpoint summary. |
| `race_results` | `RaceResult` | One finalized result per player/race; independent collection supports history and ranking queries. |
| `leaderboards` | `Leaderboard` | One materialized aggregate per user, updated transactionally when results are finalized. |

The room member list and invite array are bounded and embedded for fast room reads. Race participants/results are separate because they grow across races and are queried independently. Route geometry is static content, not player telemetry. **No live sled position, movement state, or per-tick coordinate is stored in MongoDB.**

## Example documents

The following are illustrative shapes, not records inserted into Atlas. ObjectIds, URLs, and the password hash are examples/placeholders.

```javascript
// users
{
  _id: ObjectId("..."),
  username: "snowracer",
  email: "racer@example.test",
  passwordHash: "<bcrypt hash; never plaintext>",
  avatar: null,
  accountStatus: "active",
  statistics: { totalRaces: 0, wins: 0, totalXP: 0, bestTime: null },
  createdAt: ISODate("..."),
  updatedAt: ISODate("...")
}

// player_customizations
{
  userId: ObjectId("..."),
  characterModel: "default",
  outfit: "default",
  helmet: "default",
  goggles: "default",
  gloves: "default",
  shoes: "default",
  accessories: [],
  sledModel: "default",
  sledColor: "#EAF7FF",
  sledPatterns: [],
  updatedAt: ISODate("...")
}

// rooms (member IDs and invite hashes are bounded)
{
  roomCode: "12 HEX CHARACTERS",
  roomName: "Snowy Sprint",
  hostId: ObjectId("..."),
  memberIds: [ObjectId("...")],
  privacy: "private",
  maxPlayers: 10,
  currentPlayers: 1,
  selectedRoute: ObjectId("..."),
  difficulty: "easy",
  weather: "light_snow",
  snowEnabled: true,
  surface: "packed_snow",
  collisionsEnabled: true,
  powerUpsEnabled: false,
  status: "waiting",
  invites: [{ tokenHash: "<sha256 hex>", createdBy: ObjectId("..."), expiresAt: ISODate("..."), usesRemaining: 10 }],
  expiresAt: ISODate("..."),
  createdAt: ISODate("..."),
  updatedAt: ISODate("...")
}

// routes (checkpoint/obstacle points describe fixed map geometry only)
{
  slug: "pine-forest-trail",
  version: 1,
  routeName: "Pine Forest Trail",
  difficulty: "easy",
  environment: "forest",
  terrain: { surface: "packed_snow", trackWidth: 20, averageSlopeDegrees: 12, elevationProfile: [] },
  checkpoints: [{ checkpointId: "forest-gate", sequence: 0, position: { x: 0, y: 0, z: 0 }, radius: 12 }],
  obstacles: [],
  shortcuts: [],
  finishLine: { start: { x: -12, y: -210, z: -1190 }, end: { x: 12, y: -210, z: -1190 }, width: 24 },
  availableWeather: ["sunny", "cloudy", "light_snow"],
  assetReferences: [],
  isActive: true
}

// races
{
  roomId: ObjectId("..."),
  routeId: ObjectId("..."),
  raceStatus: "racing",
  settingsSnapshot: {
    weather: "sunny", snowEnabled: true, surface: "packed_snow",
    collisionsEnabled: true, powerUpsEnabled: false, difficulty: "easy",
    routeVersion: 1, maxPlayers: 10
  },
  startTime: ISODate("..."),
  endTime: null
}

// race_participants (loadout fields are required and copied at race start)
{
  raceId: ObjectId("..."),
  userId: ObjectId("..."),
  character: {
    characterModel: "default", outfit: "default", helmet: "default",
    goggles: "default", gloves: "default", shoes: "default", accessories: []
  },
  sled: { sledModel: "default", sledColor: "#EAF7FF", sledPatterns: [] },
  finishTime: null,
  finalPosition: null,
  checkpointProgress: { completedCount: 0, checkpointIds: [] },
  status: "racing"
}

// race_results
{
  raceId: ObjectId("..."),
  playerId: ObjectId("..."),
  position: 1,
  finishTime: 35.4,
  rewards: { xp: 100, coins: 25, itemIds: [] }
}

// leaderboards
{
  userId: ObjectId("..."),
  totalRaces: 1,
  wins: 1,
  bestTime: 35.4,
  totalXP: 100,
  currentLevel: 1
}
```

## Validation and security

- Mongoose schemas use required fields, strict unknown-field rejection, bounded strings/arrays/numbers, ObjectId references, enumerations, and timestamps.
- Zod request schemas are strict allowlists. `userId`/`hostId` come from authenticated server context, not request bodies.
- `createUserAccount` hashes a validated password with bcrypt before constructing a user. The database model accepts a bcrypt hash format only; no password field exists on the user model.
- Customization updates require an active owner and do not accept `userId` in the update payload.
- Host room updates filter atomically by both `roomId` and authenticated `hostId`, and only while the room is waiting.
- Invite tokens are random and returned once. Only SHA-256 hashes are stored; private room joins require an unexpired token with remaining uses.
- ObjectId conversion is centralized and rejects malformed IDs.
- Atlas credentials should be restricted to the application database; application code does not require database-administrator privileges.

## Indexes

Indexes are declared in each model and created by `npm run db:indexes --workspace backend`. Development Mongoose auto-indexing is enabled; production disables it so index changes can be deployed deliberately.

| Collection | Index | Query/invariant |
|---|---|---|
| `users` | Unique `{ email: 1 }`, unique `{ username: 1 }` | Login and account-name uniqueness |
| `users` | `{ accountStatus: 1, createdAt: -1 }` | Moderation/account-status listing |
| `player_customizations` | Unique `{ userId: 1 }` | One loadout per player |
| `rooms` | Unique `{ roomCode: 1 }` | Invite by room code |
| `rooms` | `{ privacy: 1, status: 1, createdAt: -1 }` | Public lobby discovery |
| `rooms` | `{ hostId: 1, status: 1 }`; `{ memberIds: 1, status: 1 }` | Host room management and reconnect |
| `rooms` | `{ invites.tokenHash: 1, status: 1 }` | Hashed invite lookup |
| `rooms` | TTL `{ expiresAt: 1 }` | Expire abandoned/finished room documents |
| `routes` | Unique `{ slug: 1, version: 1 }`; partial unique active `{ slug: 1 }` | Route version identity and one active version |
| `routes` | `{ isActive: 1, difficulty: 1, routeName: 1 }` | Route catalog |
| `races` | `{ roomId: 1, createdAt: -1 }`; `{ raceStatus: 1, createdAt: -1 }`; `{ routeId: 1, createdAt: -1 }` | Room history, active races, route history |
| `race_participants` | Unique `{ raceId: 1, userId: 1 }` | Prevent duplicate participation |
| `race_participants` | `{ raceId: 1, status: 1, finishTime: 1 }`; `{ userId: 1, createdAt: -1 }` | Standings and player history |
| `race_results` | Unique `{ raceId: 1, playerId: 1 }`; unique `{ raceId: 1, position: 1 }` | Prevent duplicate results and positions |
| `race_results` | `{ playerId: 1, createdAt: -1 }` | Player result history |
| `leaderboards` | Unique `{ userId: 1 }`; `{ totalXP: -1, userId: 1 }`; `{ wins: -1, totalXP: -1, userId: 1 }`; partial `{ bestTime: 1, userId: 1 }` | Per-user aggregate and supported rankings |

Unique indexes should be deployed only after resolving any duplicate legacy data. Avoid adding indexes without a query or integrity requirement; review Atlas index statistics against real traffic.

## Atomicity, transactions, and capacity

`joinWaitingRoom` performs one conditional `findOneAndUpdate`. Its predicate verifies `status === "waiting"`, membership is new, `currentPlayers < maxPlayers`, the member array is still below the limit of 10, and—on private rooms—the invite hash is valid and has remaining uses. The same update adds the member, increments the count, and consumes one invite use. Concurrent requests cannot overbook the room.

`startRaceFromRoom` transactionally locks a waiting room, clears its TTL expiry, snapshots the active route/settings, creates the race, and creates one participant/loadout snapshot per room member. `markRaceAsRunning` changes race and room state together. `finalizeRaceResults` transactionally writes results, final participant states, leaderboard aggregates, race completion, and room expiry. Finalization is idempotent for an identical result set; a conflicting second result is rejected. Atlas replica-set transactions are required.

## Cleanup and retention

- Waiting rooms expire after six hours. Starting/racing rooms have `expiresAt` unset, so TTL cannot remove an active race. Finished rooms receive a 24-hour expiry; the race/result history is stored separately.
- MongoDB TTL removal is asynchronous. The cleanup command also pulls expired embedded invites; schedule it as a bounded recurring job if needed.
- Invite arrays retain at most the 10 newest entries. The raw invite token is never persisted.
- Routes used by historical races should be deactivated/versioned, not deleted. Race settings record route version.
- User deletion is soft (`accountStatus: "deleted"`) to preserve race history and references. A future privacy-erasure workflow should anonymize profile fields and delete customization records transactionally; no cascade deletion of races/results is performed.
- Race, participant, result, and leaderboard records have no automatic TTL. Set retention/archive policy explicitly before production rather than silently deleting competitive history.

## Pagination and query examples

`parsePagination` bounds page size to 100 and returns `skip`/`limit` for small administrative/history lists. Use keyset pagination for large leaderboards to avoid growing `skip` costs.

```javascript
// User lookup (email is normalized before querying)
const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");

// Public waiting rooms, newest first
const rooms = await Room.find({ privacy: "public", status: "waiting" })
  .select("roomCode roomName hostId currentPlayers maxPlayers selectedRoute difficulty weather createdAt")
  .sort({ createdAt: -1, _id: -1 })
  .skip(skip)
  .limit(limit)
  .lean();

// Versioned route manifest
const route = await Route.findOne({ slug: "pine-forest-trail", isActive: true }).lean();

// Race standings and a player's result history
const standings = await RaceResult.find({ raceId }).sort({ position: 1 }).lean();
const history = await RaceResult.find({ playerId }).sort({ createdAt: -1, _id: -1 }).limit(20).lean();

// Keyset leaderboard page after (lastXP, lastUserId)
const page = await Leaderboard.find({
  $or: [
    { totalXP: { $lt: lastXP } },
    { totalXP: lastXP, userId: { $gt: lastUserId } },
  ],
}).sort({ totalXP: -1, userId: 1 }).limit(20).lean();
```

## Seed data and tests

The idempotent seed script defines all six requested routes, including terrain/elevation, ordered checkpoints, obstacles, shortcut gates, finish lines, difficulty, weather, and empty asset-reference arrays until real assets are supplied.

```powershell
# Local schema and validation tests; no MongoDB writes
npm test

# Atlas ping only
npm run db:verify --workspace backend

# Atlas integration test (writes temporary, uniquely named fixtures,
# creates declared indexes, then deletes only fixture IDs)
$env:RUN_DB_INTEGRATION = '1'
npm run test:integration --workspace backend
Remove-Item Env:RUN_DB_INTEGRATION
```

The integration test uses Atlas transactions and checks atomic capacity, unique participation/results, finalization, and leaderboard updates. It is opt-in because it writes temporary documents to the configured Atlas database; review/approve that run before executing it.
