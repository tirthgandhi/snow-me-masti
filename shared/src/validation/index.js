import { z } from "zod";
import {
  GAME_MODES,
  PLAYER_NAME_REGEX,
  RACE_CONFIG,
  ROOM_CODE_PREFIX,
  ROOM_CODE_REGEX,
  SHOP_ITEM_BY_ID,
  SKATERS,
  SLEDS,
} from "../constants/index.js";
import { MAP_BY_ID } from "../maps/index.js";

const hasControlCharacters = (value) =>
  [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });

const mapIdSchema = z.string().refine((value) => Boolean(MAP_BY_ID[value]), "Choose a valid trail.");
const lapsSchema = z
  .number()
  .int("Laps must be a whole number.")
  .min(RACE_CONFIG.MIN_LAPS, `At least ${RACE_CONFIG.MIN_LAPS} lap is required.`)
  .max(RACE_CONFIG.MAX_LAPS, `At most ${RACE_CONFIG.MAX_LAPS} laps are allowed.`);
const skaterIdSchema = z.string().refine((value) => SKATERS.some((skater) => skater.id === value), "Choose a valid skater.");
const sledIdSchema = z.string().refine((value) => SLEDS.some((sled) => sled.id === value), "Choose a valid sled.");
const itemIdSchema = z.string().refine((value) => Boolean(SHOP_ITEM_BY_ID[value]), "Choose a valid shop item.");
const modeSchema = z.enum(Object.keys(GAME_MODES));

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    ROOM_CODE_REGEX,
    `Room ID must look like ${ROOM_CODE_PREFIX}-4821 (4 digits).`,
  );

export const playerNameSchema = z
  .string()
  .trim()
  .min(RACE_CONFIG.MIN_NAME_LENGTH, `Player name must be at least ${RACE_CONFIG.MIN_NAME_LENGTH} characters.`)
  .max(RACE_CONFIG.MAX_NAME_LENGTH, `Player name must be ${RACE_CONFIG.MAX_NAME_LENGTH} characters or fewer.`)
  .regex(PLAYER_NAME_REGEX, "Player name can only use letters, numbers and underscores.")
  .refine((value) => !hasControlCharacters(value), "Name contains unsupported characters.");

// ---------- Room & race sockets ----------

export const createRoomSchema = z.object({
  name: playerNameSchema,
  mode: modeSchema.optional().default("private"),
  mapId: mapIdSchema.optional(),
  laps: lapsSchema.optional(),
  skaterId: skaterIdSchema.optional(),
  sledId: sledIdSchema.optional(),
}).strict();

export const joinRoomSchema = z.object({
  code: roomCodeSchema,
  name: playerNameSchema,
}).strict();

export const rejoinRoomSchema = z.object({
  sessionToken: z.string().min(8).max(100),
  code: roomCodeSchema.optional(),
}).strict();

export const roomSettingsSchema = z.object({
  mapId: mapIdSchema,
  laps: lapsSchema,
}).strict();

export const readyPayloadSchema = z.object({
  ready: z.boolean(),
}).strict();

export const skaterPayloadSchema = z.object({
  skaterId: skaterIdSchema,
}).strict();

export const sledPayloadSchema = z.object({
  sledId: sledIdSchema,
}).strict();

export const kickPlayerSchema = z.object({
  playerId: z.string().trim().min(1, "Choose a player to remove.").max(80),
}).strict();

export const raceInputSchema = z.object({
  seq: z.number().int().nonnegative().max(2_147_483_647),
  throttle: z.number().min(-1).max(1),
  steer: z.number().min(-1).max(1),
  drift: z.boolean().optional().default(false),
  jump: z.boolean().optional().default(false),
}).strict();

// ---------- Accounts, profiles & REST ----------

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address.")),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(20, "Username must be 20 characters or fewer.")
    .regex(/^[A-Za-z0-9_]+$/, "Username can only use letters, numbers and underscores."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer."),
}).strict();

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or username.").max(254),
  password: z.string().min(1, "Enter your password.").max(72),
}).strict();

export const profileUpdateSchema = z.object({
  displayName: playerNameSchema,
}).strict();

export const shopPurchaseSchema = z.object({
  itemId: itemIdSchema,
}).strict();

export const shopEquipSchema = z.object({
  itemId: itemIdSchema,
}).strict();

export const friendRequestSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Enter a username.")
    .max(20, "Username is too long."),
}).strict();

export const leaderboardQuerySchema = z.object({
  mapId: mapIdSchema.optional(),
  scope: z.enum(["global", "weekly", "friends", "personal"]).optional().default("global"),
  mode: z.enum(["all", "quick", "private", "trial"]).optional().default("all"),
}).strict();
