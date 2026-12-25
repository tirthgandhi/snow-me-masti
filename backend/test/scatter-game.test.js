import test from "node:test";
import assert from "node:assert/strict";
import {
  computeReview,
  generateRoomCode,
  matchesLetter,
  normalizeAnswer,
} from "../src/game/scatter-game.js";

test("room codes are 5 characters combining letters and digits without ambiguous characters", () => {
  const existing = new Set();
  for (let i = 0; i < 150; i += 1) {
    const code = generateRoomCode(existing);
    existing.add(code);
    assert.equal(code.length, 5);
    assert.match(code, /^[A-Z2-9]{5}$/);
    assert.match(code, /[A-Z]/, "must contain at least one letter");
    assert.match(code, /[2-9]/, "must contain at least one digit");
    assert.doesNotMatch(code, /[IO01]/);
  }
});

test("letter matching ignores case and leading articles", () => {
  assert.equal(matchesLetter("apple", "A"), true);
  assert.equal(matchesLetter("The Matrix", "T"), true);
  assert.equal(matchesLetter("The Matrix", "M"), true);
  assert.equal(matchesLetter("banana", "A"), false);
  assert.equal(matchesLetter("", "A"), false);
  assert.equal(matchesLetter("   ", "A"), false);
});

test("normalizeAnswer treats articles and case as the same answer for duplicates", () => {
  assert.equal(normalizeAnswer("The Apple"), normalizeAnswer("apple"));
  assert.equal(normalizeAnswer("  red  car "), normalizeAnswer("Red Car"));
});

test("review awards 1 point for unique valid answers and 0 for duplicates or wrong letters", () => {
  const players = new Map([
    ["p1", { id: "p1", name: "Asha", seatNumber: 1, answers: ["Apple", "BMW"], score: 0 }],
    ["p2", { id: "p2", name: "Riya", seatNumber: 2, answers: ["apple", "Audi"], score: 0 }],
    ["p3", { id: "p3", name: "Dev", seatNumber: 3, answers: ["Apricot", "Banana"], score: 0 }],
  ]);
  const room = {
    letter: "A",
    categories: ["Fruit", "Car brand"],
    players,
    reviewOverrides: {},
  };

  const review = computeReview(room);
  assert.equal(review.totals.p1, 0, "Apple duplicated by p2");
  assert.equal(review.totals.p2, 1, "Audi is unique for A");
  assert.equal(review.totals.p3, 1, "Apricot is unique for A; Banana is a different category");
});
