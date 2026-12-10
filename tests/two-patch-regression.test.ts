import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { diffDatasets, importFromRePoE2, renderChangelogMarkdown } from "@freepoe/importers";

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function createMinimalRePoE2Dir(dir: string, variant: "v1" | "v2"): void {
  writeJson(path.join(dir, "item_classes.json"), {
    Bow: { name: "Bows", category_id: "Weapon" },
  });
  writeJson(path.join(dir, "tags.json"), ["bow", "two_hand_weapon"]);
  writeJson(path.join(dir, "tag_details.json"), {
    bow: { name: "Bow", used_in_crafting: true },
  });
  writeJson(path.join(dir, "base_items.json"), {
    "Metadata/Items/Weapons/TwoHandWeapons/Bows/BowTwoHand1": {
      name: "Crude Bow",
      item_class: "Bow",
      domain: "item",
      drop_level: 1,
      inventory_width: 2,
      inventory_height: 4,
      implicits: [],
      tags: ["bow", "two_hand_weapon"],
      properties: {},
    },
  });
  writeJson(path.join(dir, "mods.json"), {
    Strength1: {
      name: "of the Brute",
      domain: "item",
      generation_type: "suffix",
      type: "Strength",
      groups: ["Strength"],
      required_level: 1,
      spawn_weights: [{ tag: "bow", weight: 1 }],
      stats: [{ id: "additional_strength", min: variant === "v1" ? 5 : 6, max: 8 }],
    },
  });
  writeJson(
    path.join(dir, "skills.json"),
    variant === "v1"
      ? {
          DTTSabreSpiderLeap: {
            is_support: false,
            cast_time: 1000,
            active_skill: { id: "leap", display_name: "", description: "", types: ["Attack"], weapon_restrictions: [] },
            per_level: { "1": {} },
            stat_sets: [],
          },
        }
      : {
          DTTSabreSpiderLeap: {
            is_support: false,
            cast_time: 1000,
            active_skill: {
              id: "leap",
              display_name: "Dash",
              description: "",
              types: ["Attack"],
              weapon_restrictions: [],
            },
            per_level: { "1": {} },
            stat_sets: [],
          },
          GASabreSpiderLeap: {
            is_support: false,
            cast_time: 800,
            active_skill: {
              id: "leap_2",
              display_name: "Sabre Leap",
              description: "",
              types: ["Attack"],
              weapon_restrictions: [],
            },
            per_level: { "1": {} },
            stat_sets: [],
          },
        }
  );
  writeJson(path.join(dir, "passive_skill_trees", "Default.json"), {
    title: "Passive Skill Tree",
    roots: [1],
    orbit_radii: [0],
    skills_per_orbit: [1],
    groups: { "0": { flag: 0, x: 0, y: 0, passives: [{ hash: 1, connections: [], radius: 0, position_clockwise: 0 }] } },
    passives: { "1": { id: "root", hash: 1, name: "Start", stats: {} } },
  });
}

describe("Two-Patch Importer & Diff Regression", () => {
  it("accurately detects added, modified, and removed entities and renders changelog Markdown", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "freepoe-patch-diff-"));
    try {
      const dir1 = path.join(tmp, "v1");
      const dir2 = path.join(tmp, "v2");
      createMinimalRePoE2Dir(dir1, "v1");
      createMinimalRePoE2Dir(dir2, "v2");

      const d1 = importFromRePoE2(dir1, "0.5.5.9");
      const d2 = importFromRePoE2(dir2, "0.5.5.10");
      const report = diffDatasets(d1, d2);

      expect(report.totals.added).toBe(1);
      expect(report.totals.modified).toBe(2); // Strength1 mod + DTTSabreSpiderLeap granted_effect
      expect(report.totals.removed).toBe(0);

      const md = renderChangelogMarkdown(report);
      expect(md).toContain("# Patch Changelog: 0.5.5.9 -> 0.5.5.10");
      expect(md).toContain("`GASabreSpiderLeap`");
      expect(md).toContain("`Strength1`");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  const realPrevDir = "/home/antigravity/.cache/freepoe-upstream/repoe2-0.5.5.9/data";
  const realNextDir = "/home/antigravity/.cache/freepoe-upstream/repoe2/data";
  const hasRealSnapshots = fs.existsSync(realPrevDir) && fs.existsSync(realNextDir);

  it.skipIf(!hasRealSnapshots)("imports and diffs real PoE 2 patches 0.5.5.9 -> 0.5.5.10", () => {
    const prev = importFromRePoE2(realPrevDir, "0.5.5.9");
    const next = importFromRePoE2(realNextDir, "0.5.5.10");
    const report = diffDatasets(prev, next);

    const grantedDiff = report.categories.find((c) => c.category === "granted_effects");
    expect(grantedDiff?.added.some((e) => e.id === "GASabreSpiderLeap")).toBe(true);
    expect(grantedDiff?.modified.some((e) => e.id === "DTTSabreSpiderLeap")).toBe(true);
  });
});
