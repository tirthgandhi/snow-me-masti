import { z } from "zod";
import { ROOM_CODE_LENGTH, SCATTER_CONFIG } from "../constants/index.js";

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH, "Room code must be 5 characters.")
  .regex(/^[A-Z2-9]{5}$/, "Room code must use 5 letters and numbers.");

export const playerNameSchema = z
  .string()
  .trim()
  .min(1, "Please enter your name.")
  .max(SCATTER_CONFIG.MAX_NAME_LENGTH, `Name must be ${SCATTER_CONFIG.MAX_NAME_LENGTH} characters or fewer.`);

export const createRoomSchema = z.object({
  name: playerNameSchema,
}).strict();

export const joinRoomSchema = z.object({
  code: roomCodeSchema,
  name: playerNameSchema,
}).strict();

export const roomSettingsSchema = z.object({
  rounds: z.number().int().refine((value) => SCATTER_CONFIG.ROUNDS_OPTIONS.includes(value), "Invalid number of rounds."),
  durationSec: z.number().int().refine((value) => SCATTER_CONFIG.DURATION_OPTIONS_SEC.includes(value), "Invalid round timer."),
}).strict();

export const answersPayloadSchema = z.object({
  answers: z.array(z.string().max(200)).length(SCATTER_CONFIG.CATEGORIES_PER_ROUND),
}).strict();

export const reviewOverrideSchema = z.object({
  playerId: z.string().min(1).max(64),
  categoryIndex: z.number().int().min(0).max(SCATTER_CONFIG.CATEGORIES_PER_ROUND - 1),
  accepted: z.boolean().nullable(),
}).strict();
