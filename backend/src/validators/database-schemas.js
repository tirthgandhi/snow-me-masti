import { z } from "zod";
import { GAME_CONSTANTS, SURFACE_CONFIG, WEATHER_CONFIG } from "@snow-me-masti/shared/constants";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Must be a valid ObjectId.");

const usernameSchema = z.string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[a-zA-Z0-9_]+$/)
  .transform((value) => value.toLowerCase());

const emailSchema = z.email().trim().max(254).transform((value) => value.toLowerCase());
const uniqueStringList = (maxItems) => z.array(z.string().trim().min(1).max(64))
  .max(maxItems)
  .refine((values) => new Set(values).size === values.length, "Values must be unique.");

export const createUserSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: z.string().min(12).max(128),
  avatar: z.url({ protocol: /^https$/ }).max(2048).nullable().optional(),
}).strict();

export const customizationUpdateSchema = z.object({
  characterModel: z.string().trim().min(1).max(96).optional(),
  outfit: z.string().trim().min(1).max(96).optional(),
  helmet: z.string().trim().min(1).max(96).optional(),
  goggles: z.string().trim().min(1).max(96).optional(),
  gloves: z.string().trim().min(1).max(96).optional(),
  shoes: z.string().trim().min(1).max(96).optional(),
  accessories: uniqueStringList(20).optional(),
  sledModel: z.string().trim().min(1).max(96).optional(),
  sledColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  sledPatterns: uniqueStringList(10).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "At least one field is required.");

export const createRoomSchema = z.object({
  roomName: z.string().trim().min(1).max(48),
  privacy: z.enum(["public", "private"]),
  maxPlayers: z.number().int().min(2).max(GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM),
  selectedRoute: objectIdSchema,
  weather: z.enum(WEATHER_CONFIG.TYPES),
  snowEnabled: z.boolean(),
  surface: z.enum(SURFACE_CONFIG.TYPES),
  collisionsEnabled: z.boolean(),
  powerUpsEnabled: z.boolean(),
}).strict();

export const updateRoomSettingsSchema = createRoomSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, "At least one setting is required.");

export const racePlacementSchema = z.object({
  playerId: objectIdSchema,
  position: z.number().int().min(1).max(GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM),
  finishTime: z.number().finite().min(0).nullable(),
  rewards: z.object({
    xp: z.number().int().min(0).max(1_000_000).default(0),
    coins: z.number().int().min(0).max(1_000_000).default(0),
    itemIds: z.array(z.string().trim().min(1).max(96)).max(50).default([]),
  }).strict().default({}),
}).strict();

export const finalizeRaceSchema = z.array(racePlacementSchema)
  .min(1)
  .max(GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM)
  .refine((placements) => {
    const playerIds = placements.map(({ playerId }) => playerId.toLowerCase());
    const positions = placements.map(({ position }) => position);
    return new Set(playerIds).size === playerIds.length
      && new Set(positions).size === positions.length;
  }, "Race placements must have unique players and positions.")
  .refine((placements) => {
    const positions = placements.map(({ position }) => position).sort((left, right) => left - right);
    return positions.every((position, index) => position === index + 1);
  }, "Race positions must be contiguous, starting at one.")
  .refine((placements) => {
    const winner = placements.find(({ position }) => position === 1);
    return Boolean(winner && winner.finishTime !== null);
  }, "The winning position must be a finisher.");
