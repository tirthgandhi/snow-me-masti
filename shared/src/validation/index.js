import { z } from "zod";
import { GAME_CONSTANTS, ROOM_CONFIG } from "../constants/index.js";

export const roomSettingsSchema = z.object({
  name: z.string().trim().min(1).max(48),
  visibility: z.enum(ROOM_CONFIG.VISIBILITIES),
  maxPlayers: z
    .number()
    .int()
    .min(ROOM_CONFIG.MIN_MAX_PLAYERS)
    .max(GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM),
  routeId: z.string().trim().min(1).max(64),
}).strict();

export const joinRoomSchema = z.object({
  roomId: z.string().trim().min(1).max(128),
  inviteCode: z.string().trim().min(1).max(128).optional(),
}).strict();
