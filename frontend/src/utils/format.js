import {
  PLAYER_NAME_REGEX,
  RACE_CONFIG,
  ROOM_CODE_DIGITS,
  ROOM_CODE_PREFIX,
  ROOM_CODE_REGEX,
} from "@snow-me-masti/shared";

/**
 * Normalises anything a player types or pastes into the SNOW-4821 room ID
 * format. Only the four digits are kept and the prefix is added automatically.
 */
export function normalizeCodeInput(value) {
  const raw = String(value || "").toUpperCase();
  const digits = raw
    .replace(/^.*?SNOW-?/, "")
    .replace(/[^0-9]/g, "")
    .slice(0, ROOM_CODE_DIGITS);
  return digits ? `${ROOM_CODE_PREFIX}-${digits}` : "";
}

export function isCompleteRoomCode(value) {
  return ROOM_CODE_REGEX.test(String(value || "").trim().toUpperCase());
}

/** Shared player-name rule: 3–16 letters, numbers or underscores. */
export function validatePlayerName(value) {
  const name = String(value ?? "").trim();
  if (!name) return "Enter your player name to continue.";
  if (name.length < RACE_CONFIG.MIN_NAME_LENGTH) {
    return `Player name must be at least ${RACE_CONFIG.MIN_NAME_LENGTH} characters.`;
  }
  if (name.length > RACE_CONFIG.MAX_NAME_LENGTH) {
    return `Player name must be ${RACE_CONFIG.MAX_NAME_LENGTH} characters or fewer.`;
  }
  if (!PLAYER_NAME_REGEX.test(name)) {
    return "Use only letters, numbers and underscores (no spaces or symbols).";
  }
  return "";
}

export function formatCountdownClock(msLeft) {
  const totalSeconds = Math.max(0, Math.ceil(msLeft / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatRaceTime(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return "DNF";
  const value = Math.max(0, Number(seconds));
  if (value >= 60) {
    const minutes = Math.floor(value / 60);
    const rest = value - minutes * 60;
    return `${minutes}:${rest.toFixed(2).padStart(5, "0")}`;
  }
  return `${value.toFixed(2)}s`;
}

export function formatSpeed(speed) {
  return Math.max(0, Math.round((Number(speed) || 0) * 0.36));
}

export function ordinal(place) {
  const value = Number(place) || 1;
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

export function statBarPercent(value) {
  return Math.max(18, Math.min(100, Math.round((Number(value) / 1.2) * 100)));
}

export function countdownLabel(msLeft) {
  if (msLeft <= 0) return "GO!";
  if (msLeft <= 900) return "1";
  if (msLeft <= 2000) return "2";
  return "3";
}

export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy copy path (for insecure origins or denied permission).
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
