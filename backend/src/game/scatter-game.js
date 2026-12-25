import crypto from "node:crypto";
import {
  CATEGORY_LISTS,
  CODE_DIGITS,
  CODE_LETTERS,
  SCATTER_CONFIG,
} from "@snow-me-masti/shared";

export function randomInt(max) {
  return crypto.randomInt(max);
}

export function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateRoomCode(existingCodes) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    // Mix letters and digits: randomly 3 letters + 2 digits, or 2 letters + 3 digits.
    const letterCount = randomInt(2) === 0 ? 3 : 2;
    const chars = [];
    for (let i = 0; i < letterCount; i += 1) {
      chars.push(CODE_LETTERS[randomInt(CODE_LETTERS.length)]);
    }
    while (chars.length < 5) {
      chars.push(CODE_DIGITS[randomInt(CODE_DIGITS.length)]);
    }
    const code = shuffle(chars).join("");
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  throw new Error("Unable to allocate a unique room code.");
}

export function sanitizeAnswer(value) {
  return String(value ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .slice(0, SCATTER_CONFIG.MAX_ANSWER_LENGTH)
    .trim();
}

export function stripArticle(text) {
  const stripped = text.replace(/^(?:the|a|an)\s+/i, "").trim();
  return stripped.length > 0 ? stripped : text;
}

export function normalizeAnswer(value) {
  const base = stripArticle(sanitizeAnswer(value).toLowerCase());
  return base.replace(/^[\s"'()[\]]+|[\s"'()[\].!?,]+$/g, "").replace(/\s+/g, " ");
}

export function matchesLetter(value, letter) {
  const cleaned = sanitizeAnswer(value).replace(/^["'([{\s]+/, "");
  if (!cleaned || !letter) {
    return false;
  }
  const target = letter.toLowerCase();
  if (cleaned.toLowerCase().startsWith(target)) {
    return true;
  }
  return stripArticle(cleaned).toLowerCase().startsWith(target);
}

export function rollLetter(history) {
  const pool = [...SCATTER_CONFIG.DIE_LETTERS].filter((letter) => !history.includes(letter));
  const source = pool.length > 0 ? pool : [...SCATTER_CONFIG.DIE_LETTERS];
  return source[randomInt(source.length)];
}

export function pickCategoryList(room) {
  if (room.listCursor >= room.listDeck.length) {
    room.listDeck = shuffle(CATEGORY_LISTS.map((_, index) => index));
    room.listCursor = 0;
  }
  const index = room.listDeck[room.listCursor];
  room.listCursor += 1;
  room.categoryListIndex = index;
  room.categories = [...CATEGORY_LISTS[index]];
  return index;
}

export function computeReview(room) {
  const totals = {};
  for (const player of room.players.values()) {
    totals[player.id] = 0;
  }

  const categories = room.categories.map((title, categoryIndex) => {
    const ordered = [...room.players.values()].sort((a, b) => a.seatNumber - b.seatNumber);
    const draft = ordered.map((player) => {
      const text = sanitizeAnswer(player.answers[categoryIndex]);
      const validLetter = matchesLetter(text, room.letter);
      return {
        playerId: player.id,
        playerName: player.name,
        text,
        normalized: text ? normalizeAnswer(text) : "",
        letterMatch: validLetter,
      };
    });

    const counts = new Map();
    for (const entry of draft) {
      if (entry.letterMatch && entry.normalized) {
        counts.set(entry.normalized, (counts.get(entry.normalized) || 0) + 1);
      }
    }

    const entries = draft.map((entry) => {
      const duplicate = entry.letterMatch && (counts.get(entry.normalized) || 0) > 1;
      const key = `${entry.playerId}:${categoryIndex}`;
      const hasOverride = Object.prototype.hasOwnProperty.call(room.reviewOverrides, key);
      const accepted = hasOverride
        ? room.reviewOverrides[key]
        : entry.letterMatch && !duplicate;

      let reason = "ok";
      if (!entry.text) reason = "blank";
      else if (!entry.letterMatch) reason = "wrong-letter";
      else if (duplicate) reason = "duplicate";
      if (hasOverride && accepted) reason = "host-accepted";
      if (hasOverride && !accepted) reason = "host-rejected";

      const points = accepted ? 1 : 0;
      totals[entry.playerId] = (totals[entry.playerId] || 0) + points;

      return {
        ...entry,
        duplicate,
        accepted,
        overridden: hasOverride,
        points,
        reason,
      };
    });

    return { index: categoryIndex, title, entries };
  });

  return { categories, totals };
}
