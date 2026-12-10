import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { importFromDatTables, writeDatTablesDataset } from "@freepoe/importers";

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

describe("Direct pathofexile-dat Table Importer", () => {
  it("normalizes decoded MonsterVarieties, Quests, NPCs, Recipes, Shrines, and Strongboxes", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "freepoe-dat-tables-"));
    try {
      const inputDir = path.join(tmp, "tables");
      const outDir = path.join(tmp, "out");

      writeJson(path.join(inputDir, "MonsterVarieties.json"), [
        {
          Id: "Metadata/Monsters/Bosses/CountGeonor",
          Name: "Count Geonor",
          MonsterTypesKey: "BossWolf",
          LifeMultiplier: 450,
          DamageMultiplier: 180,
          TagsKeys: ["unique_boss", "beast"],
          ModsKeys: ["MonsterBossResistance"],
          GrantedEffectsKeys: ["GeonorFrostSlam"],
        },
      ]);
      writeJson(path.join(inputDir, "Quests.json"), [
        { Id: "a1q1", Name: "Reaching Clearfell", Act: 1, IsRepeatable: false },
      ]);
      writeJson(path.join(inputDir, "NPCs.json"), [
        { Id: "Renly", Name: "Renly", ShortName: "Renly", Metadata: "Metadata/NPC/Act1/Renly" },
      ]);
      writeJson(path.join(inputDir, "DeliriumInstillingRecipes.json"), [
        {
          Id: "instill_1",
          ResultName: "Stormcharged",
          Ingredients: ["Distilled Ire", "Distilled Guilt", "Distilled Envy"],
          ResultId: "notable_stormcharged",
        },
      ]);
      writeJson(path.join(inputDir, "Shrines.json"), [
        { Id: "AccelerationShrine", Name: "Acceleration Shrine", Description: "Increased Action Speed", IsLesser: false },
      ]);
      writeJson(path.join(inputDir, "Chests.json"), [
        { Id: "Metadata/Chests/StrongBoxes/Arcanist", Name: "Arcanist's Strongbox", TagsKeys: ["strongbox"] },
        { Id: "Metadata/Chests/NormalChest", Name: "Chest" },
      ]);

      const dataset = importFromDatTables(inputDir);
      expect(dataset.monsters).toHaveLength(1);
      expect(dataset.monsters[0]?.isBoss).toBe(true);
      expect(dataset.quests[0]?.act).toBe(1);
      expect(dataset.npcs[0]?.name).toBe("Renly");
      expect(dataset.craftingRecipes[0]?.recipeType).toBe("instilling");
      expect(dataset.shrines[0]?.name).toBe("Acceleration Shrine");
      expect(dataset.strongboxes).toHaveLength(1);

      writeDatTablesDataset(dataset, outDir);
      expect(fs.existsSync(path.join(outDir, "monsters.json"))).toBe(true);
      expect(fs.existsSync(path.join(outDir, "quests.json"))).toBe(true);
      expect(fs.existsSync(path.join(outDir, "crafting_recipes.json"))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
