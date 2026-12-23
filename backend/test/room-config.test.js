import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { roomSettingsSchema } from "@snow-me-masti/shared";

describe("roomSettingsSchema", () => {
  it("accepts valid room settings within the supported capacity", () => {
    const result = roomSettingsSchema.safeParse({
      name: "Snowy Sprint",
      visibility: "private",
      maxPlayers: 10,
      routeId: "pine-forest-trail",
    });

    assert.equal(result.success, true);
  });

  it("rejects capacities above ten players", () => {
    const result = roomSettingsSchema.safeParse({
      name: "Over-capacity",
      visibility: "public",
      maxPlayers: 11,
      routeId: "pine-forest-trail",
    });

    assert.equal(result.success, false);
  });
});
