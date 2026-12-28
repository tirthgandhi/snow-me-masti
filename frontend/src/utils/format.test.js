import { describe, expect, it } from "vitest";
import {
  countdownLabel,
  formatCountdownClock,
  formatRaceTime,
  formatSpeed,
  isCompleteRoomCode,
  normalizeCodeInput,
  ordinal,
  statBarPercent,
  validatePlayerName,
} from "./format.js";

describe("format helpers", () => {
  it("normalizes room code input to SNOW-4821 room IDs", () => {
    expect(normalizeCodeInput("4821")).toBe("SNOW-4821");
    expect(normalizeCodeInput("snow-48")).toBe("SNOW-48");
    expect(normalizeCodeInput(" SNOW 4821 ")).toBe("SNOW-4821");
    expect(normalizeCodeInput("sn4o8w2x1")).toBe("SNOW-4821");
    expect(normalizeCodeInput("abc")).toBe("");
    expect(isCompleteRoomCode("SNOW-4821")).toBe(true);
    expect(isCompleteRoomCode("SNOW-482")).toBe(false);
  });

  it("validates player names with the shared 3–16 rule", () => {
    expect(validatePlayerName("Tirth")).toBe("");
    expect(validatePlayerName("Snow_Rider_99")).toBe("");
    expect(validatePlayerName("ab")).toMatch(/at least 3/);
    expect(validatePlayerName("")).toMatch(/Enter your player name/);
    expect(validatePlayerName("seventeen_char_x")).toBe("");
    expect(validatePlayerName("seventeen_chars_x")).toMatch(/16 characters or fewer/);
    expect(validatePlayerName("Bad Name")).toMatch(/letters, numbers and underscores/);
    expect(validatePlayerName("Bad-Name")).toMatch(/letters, numbers and underscores/);
  });

  it("formats race times and countdown clocks", () => {
    expect(formatRaceTime(35.43)).toBe("35.43s");
    expect(formatRaceTime(83.5)).toBe("1:23.50");
    expect(formatRaceTime(null)).toBe("DNF");
    expect(formatCountdownClock(65_000)).toBe("1:05");
    expect(formatCountdownClock(-500)).toBe("0:00");
    expect(countdownLabel(2600)).toBe("3");
    expect(countdownLabel(1500)).toBe("2");
    expect(countdownLabel(400)).toBe("1");
    expect(countdownLabel(0)).toBe("GO!");
  });

  it("formats ordinals, speeds and stat bars", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st",
    ]);
    expect(formatSpeed(100)).toBe(36);
    expect(formatSpeed(-4)).toBe(0);
    expect(statBarPercent(1)).toBe(83);
    expect(statBarPercent(0)).toBe(18);
    expect(statBarPercent(9)).toBe(100);
  });
});
