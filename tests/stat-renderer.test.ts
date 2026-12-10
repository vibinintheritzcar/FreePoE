import { describe, expect, it } from "vitest";
import { StatTextRenderer } from "@freepoe/compiler";
import type { StatDescription } from "@freepoe/schema";

const FIXTURE_DESCRIPTIONS: StatDescription[] = [
  {
    id: "stat_descriptions.json#0:additional_strength",
    statIds: ["additional_strength"],
    hidden: false,
    sourceFile: "stat_descriptions.json",
    english: [
      {
        condition: [{ min: 1, max: null, negated: null }],
        format: ["+#"],
        indexHandlers: [[]],
        string: "{0} to [Strength|Strength]",
      },
    ],
  },
  {
    id: "stat_descriptions.json#1:base_life_regeneration_rate_per_minute",
    statIds: ["base_life_regeneration_rate_per_minute"],
    hidden: false,
    sourceFile: "stat_descriptions.json",
    english: [
      {
        condition: [{ min: 1, max: null, negated: null }],
        format: ["#"],
        indexHandlers: [["per_minute_to_per_second"]],
        string: "Regenerate {0} [Life] per second",
      },
    ],
  },
];

describe("StatTextRenderer", () => {
  it("renders ranges, applies index handlers, and strips PoE markup", () => {
    const renderer = new StatTextRenderer(FIXTURE_DESCRIPTIONS);
    const lines = renderer.renderStats([
      { statId: "additional_strength", min: 5, max: 8 },
      { statId: "base_life_regeneration_rate_per_minute", min: 120, max: 120 },
    ]);

    expect(lines).toEqual(["+(5-8) to Strength", "Regenerate 2 Life per second"]);
  });

  it("combines paired multi-stat descriptions (e.g. Adds X to Y Lightning Damage)", () => {
    const multiDesc: StatDescription = {
      id: "stat_descriptions.json#2:min+max",
      statIds: ["local_minimum_added_lightning_damage", "local_maximum_added_lightning_damage"],
      hidden: false,
      sourceFile: "stat_descriptions.json",
      english: [
        {
          condition: [
            { min: 1, max: null, negated: null },
            { min: 1, max: null, negated: null },
          ],
          format: ["#", "#"],
          indexHandlers: [[], []],
          string: "Adds {0} to {1} [Lightning] Damage",
        },
      ],
    };

    const renderer = new StatTextRenderer([...FIXTURE_DESCRIPTIONS, multiDesc]);
    const lines = renderer.renderStats([
      { statId: "local_minimum_added_lightning_damage", min: 1, max: 3 },
      { statId: "local_maximum_added_lightning_damage", min: 15, max: 24 },
      { statId: "additional_strength", min: 5, max: 8 },
    ]);

    expect(lines).toEqual(["Adds (1-3) to (15-24) Lightning Damage", "+(5-8) to Strength"]);
  });
});
