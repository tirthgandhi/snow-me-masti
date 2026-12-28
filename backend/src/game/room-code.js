import crypto from "node:crypto";
import { ROOM_CODE_DIGITS, ROOM_CODE_PREFIX } from "@snow-me-masti/shared";

/**
 * Generates a collision-free room code in the SNOW-XXXX format.
 * The caller supplies every currently active code so uniqueness is guaranteed in memory.
 */
export function generateRoomCode(existingCodes = new Set()) {
  const taken = existingCodes instanceof Set ? existingCodes : new Set(existingCodes || []);
  const max = 10 ** ROOM_CODE_DIGITS;
  for (let attempt = 0; attempt < 2000; attempt += 1) {
    const digits = String(crypto.randomInt(max)).padStart(ROOM_CODE_DIGITS, "0");
    const code = `${ROOM_CODE_PREFIX}-${digits}`;
    if (!taken.has(code)) return code;
  }
  throw new Error("Unable to allocate a unique room code right now. Please try again.");
}
