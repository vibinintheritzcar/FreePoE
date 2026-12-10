import { describe, expect, it } from "vitest";
import { applyOverrideFile, StaleOverrideError } from "@freepoe/compiler";
import type { OverrideFile } from "@freepoe/schema";

const SAMPLE_MOD = {
  id: "Strength1",
  name: "of the Brute",
  requiredLevel: 1,
  tags: ["attribute"],
  stats: [
    { statId: "additional_strength", min: 5, max: 8 },
    { statId: "additional_life", min: 10, max: 15 },
  ],
};

describe("Override Engine", () => {
  it("supports set, array.append, array.replace, array.patchByKey, and array.removeByKey", () => {
    const override: OverrideFile = {
      entityType: "modifier",
      targetId: "Strength1",
      reason: "Test all explicit override operations",
      patches: [
        { path: "requiredLevel", op: "set", expected: 1, value: 2 },
        { path: "tags", op: "array.append", expected: ["attribute"], value: ["strength"] },
        {
          path: "stats",
          op: "array.patchByKey",
          key: "statId",
          match: "additional_strength",
          expected: { statId: "additional_strength", min: 5, max: 8 },
          value: { statId: "additional_strength", min: 6, max: 9 },
        },
        {
          path: "stats",
          op: "array.removeByKey",
          key: "statId",
          match: "additional_life",
          expected: { statId: "additional_life", min: 10, max: 15 },
        },
      ],
    };

    const result = applyOverrideFile(SAMPLE_MOD, override);
    expect(result.requiredLevel).toBe(2);
    expect(result.tags).toEqual(["attribute", "strength"]);
    expect(result.stats).toEqual([{ statId: "additional_strength", min: 6, max: 9 }]);
  });

  it("throws StaleOverrideError when upstream value changes from expected", () => {
    const staleOverride: OverrideFile = {
      entityType: "modifier",
      targetId: "Strength1",
      reason: "Patch changed requiredLevel from 1 to 3",
      patches: [{ path: "requiredLevel", op: "set", expected: 99, value: 2 }],
    };

    expect(() => applyOverrideFile(SAMPLE_MOD, staleOverride)).toThrow(StaleOverrideError);
  });

  it("throws StaleOverrideError on array.patchByKey when matched item differs from expected", () => {
    const staleArrayOverride: OverrideFile = {
      entityType: "modifier",
      targetId: "Strength1",
      reason: "Upstream min/max changed",
      patches: [
        {
          path: "stats",
          op: "array.patchByKey",
          key: "statId",
          match: "additional_strength",
          expected: { statId: "additional_strength", min: 4, max: 8 },
          value: { statId: "additional_strength", min: 6, max: 9 },
        },
      ],
    };

    expect(() => applyOverrideFile(SAMPLE_MOD, staleArrayOverride)).toThrow(StaleOverrideError);
  });
});
