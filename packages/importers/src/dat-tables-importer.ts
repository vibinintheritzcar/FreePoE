import fs from "node:fs";
import path from "node:path";
import type {
  CraftingRecipe,
  MonsterVariety,
  Npc,
  Quest,
  Shrine,
  Strongbox,
} from "@freepoe/schema";
import { SlugAllocator, stableJsonStringify } from "./utils.js";

export interface DatTablesDataset {
  monsters: MonsterVariety[];
  quests: Quest[];
  npcs: Npc[];
  craftingRecipes: CraftingRecipe[];
  shrines: Shrine[];
  strongboxes: Strongbox[];
}

type RawRow = Record<string, unknown>;

function readTable(dir: string, filename: string): RawRow[] {
  const full = path.join(dir, filename);
  if (!fs.existsSync(full)) return [];
  const parsed = JSON.parse(fs.readFileSync(full, "utf8")) as unknown;
  return Array.isArray(parsed) ? (parsed as RawRow[]) : [];
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asNumber(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && typeof (item as RawRow)["Id"] === "string") {
        return (item as RawRow)["Id"] as string;
      }
      return "";
    })
    .filter((s) => s.length > 0);
}

/**
 * Imports decoded `pathofexile-dat` JSON tables (produced via `poe-tool-dev/dat-schema`)
 * for entities not exported by `repoe-fork/poe2`:
 * - MonsterVarieties.json
 * - Quests.json
 * - NPCs.json
 * - BlightCraftingRecipes.json / DeliriumInstillingRecipes.json / Essences.json
 * - Shrines.json
 * - Chests.json (Strongboxes)
 */
export function importFromDatTables(datTablesDir: string): DatTablesDataset {
  // 1. Monsters (MonsterVarieties.json)
  const rawMonsters = readTable(datTablesDir, "MonsterVarieties.json");
  const monsterSlugs = new SlugAllocator();
  const monsterMap = new Map<string, MonsterVariety>();
  for (const r of rawMonsters) {
    const id = asString(r["Id"] ?? r["id"]);
    if (!id) continue;
    const name = asString(r["Name"] ?? r["name"]) || id.split("/").pop() || id;
    const tags = asStringArray(r["TagsKeys"] ?? r["Tags"] ?? r["tags"]).sort();
    const mods = asStringArray(r["ModsKeys"] ?? r["Mods"] ?? r["mods"]).sort();
    const grantedEffects = asStringArray(r["GrantedEffectsKeys"] ?? r["GrantedEffects"] ?? r["grantedEffects"]).sort();
    const isBoss =
      Boolean(r["IsBoss"] ?? r["isBoss"]) ||
      tags.some((t) => t.toLowerCase().includes("boss")) ||
      id.toLowerCase().includes("boss");

    monsterMap.set(id, {
      id,
      slug: monsterSlugs.allocate(name, id),
      name,
      monsterTypeId: asString(r["MonsterTypesKey"] ?? r["MonsterType"] ?? r["monsterTypeId"]) || null,
      lifeMultiplier: asNumber(r["LifeMultiplier"] ?? r["lifeMultiplier"], 100),
      damageMultiplier: asNumber(r["DamageMultiplier"] ?? r["damageMultiplier"], 100),
      attackSpeed: typeof (r["AttackSpeed"] ?? r["attackSpeed"]) === "number" ? Number(r["AttackSpeed"] ?? r["attackSpeed"]) : null,
      experienceMultiplier: asNumber(r["ExperienceMultiplier"] ?? r["experienceMultiplier"], 100),
      critChance: typeof (r["CriticalStrikeChance"] ?? r["critChance"]) === "number" ? Number(r["CriticalStrikeChance"] ?? r["critChance"]) : null,
      grantedEffects,
      mods,
      tags,
      isBoss,
    });
  }
  const monsters = Array.from(monsterMap.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

  // 2. Quests (Quests.json)
  const rawQuests = readTable(datTablesDir, "Quests.json");
  const questSlugs = new SlugAllocator();
  const questMap = new Map<string, Quest>();
  for (const r of rawQuests) {
    const id = asString(r["Id"] ?? r["id"]);
    if (!id) continue;
    const name = asString(r["Name"] ?? r["name"]) || id;
    questMap.set(id, {
      id,
      slug: questSlugs.allocate(name, id),
      name,
      act: Math.trunc(asNumber(r["Act"] ?? r["act"], 0)),
      typeName: asString(r["Type"] ?? r["typeName"]) || null,
      isRepeatable: Boolean(r["IsRepeatable"] ?? r["isRepeatable"]),
    });
  }
  const quests = Array.from(questMap.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

  // 3. NPCs (NPCs.json)
  const rawNpcs = readTable(datTablesDir, "NPCs.json");
  const npcSlugs = new SlugAllocator();
  const npcMap = new Map<string, Npc>();
  for (const r of rawNpcs) {
    const id = asString(r["Id"] ?? r["id"]);
    if (!id) continue;
    const name = asString(r["Name"] ?? r["name"]) || id;
    npcMap.set(id, {
      id,
      slug: npcSlugs.allocate(name, id),
      name,
      shortName: asString(r["ShortName"] ?? r["shortName"]) || null,
      metadataPath: asString(r["Metadata"] ?? r["metadataPath"]) || null,
    });
  }
  const npcs = Array.from(npcMap.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

  // 4. Crafting & Instilling Recipes
  const recipeSlugs = new SlugAllocator();
  const recipeMap = new Map<string, CraftingRecipe>();
  const instillingRows = [
    ...readTable(datTablesDir, "DeliriumInstillingRecipes.json"),
    ...readTable(datTablesDir, "BlightCraftingRecipes.json"),
  ];
  for (let i = 0; i < instillingRows.length; i++) {
    const r = instillingRows[i]!;
    const id = asString(r["Id"] ?? r["id"]) || `instilling_${i}`;
    const resultName = asString(r["ResultName"] ?? r["PassiveSkillName"] ?? r["Name"]) || id;
    const ingredients = asStringArray(r["Ingredients"] ?? r["BlightCraftingItemsKeys"] ?? r["Oils"]);
    recipeMap.set(id, {
      id,
      slug: recipeSlugs.allocate(resultName, id),
      recipeType: "instilling",
      name: resultName,
      ingredients,
      resultId: asString(r["ResultId"] ?? r["BlightCraftingResultsKey"]) || null,
      resultName,
      description: asString(r["Description"] ?? r["description"]),
    });
  }
  const essenceRows = readTable(datTablesDir, "Essences.json");
  for (let i = 0; i < essenceRows.length; i++) {
    const r = essenceRows[i]!;
    const id = asString(r["Id"] ?? r["BaseItemTypesKey"] ?? r["id"]) || `essence_${i}`;
    const name = asString(r["Name"] ?? r["name"]) || id.split("/").pop() || id;
    recipeMap.set(id, {
      id,
      slug: recipeSlugs.allocate(name, id),
      recipeType: "essence",
      name,
      ingredients: [id],
      resultId: asString(r["ResultMod"] ?? r["ModsKey"]) || null,
      resultName: name,
      description: asString(r["Description"] ?? r["description"]),
    });
  }
  const craftingRecipes = Array.from(recipeMap.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

  // 5. Shrines (Shrines.json)
  const rawShrines = readTable(datTablesDir, "Shrines.json");
  const shrineSlugs = new SlugAllocator();
  const shrineMap = new Map<string, Shrine>();
  for (const r of rawShrines) {
    const id = asString(r["Id"] ?? r["id"]);
    if (!id) continue;
    const name = asString(r["Name"] ?? r["name"]) || id;
    shrineMap.set(id, {
      id,
      slug: shrineSlugs.allocate(name, id),
      name,
      description: asString(r["Description"] ?? r["description"]),
      buffId: asString(r["PlayerShrineBuffsKey"] ?? r["BuffId"] ?? r["buffId"]) || null,
      isLesser: Boolean(r["IsLesser"] ?? r["isLesser"]),
    });
  }
  const shrines = Array.from(shrineMap.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

  // 6. Strongboxes (Chests.json filtered to strongboxes or Strongboxes.json)
  const rawBoxes = [
    ...readTable(datTablesDir, "Strongboxes.json"),
    ...readTable(datTablesDir, "Chests.json").filter((r) => {
      const id = asString(r["Id"] ?? r["id"]).toLowerCase();
      return id.includes("strongbox");
    }),
  ];
  const boxSlugs = new SlugAllocator();
  const boxMap = new Map<string, Strongbox>();
  for (const r of rawBoxes) {
    const id = asString(r["Id"] ?? r["id"]);
    if (!id) continue;
    const name = asString(r["Name"] ?? r["name"]) || id.split("/").pop() || id;
    boxMap.set(id, {
      id,
      slug: boxSlugs.allocate(name, id),
      name,
      baseItemId: asString(r["BaseItemTypesKey"] ?? r["baseItemId"]) || null,
      mods: asStringArray(r["ModsKeys"] ?? r["mods"]).sort(),
      tags: asStringArray(r["TagsKeys"] ?? r["tags"]).sort(),
    });
  }
  const strongboxes = Array.from(boxMap.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

  return { monsters, quests, npcs, craftingRecipes, shrines, strongboxes };
}

export function writeDatTablesDataset(dataset: DatTablesDataset, outDir: string): void {
  fs.mkdirSync(outDir, { recursive: true });
  const files: Array<[keyof DatTablesDataset, string]> = [
    ["monsters", "monsters.json"],
    ["quests", "quests.json"],
    ["npcs", "npcs.json"],
    ["craftingRecipes", "crafting_recipes.json"],
    ["shrines", "shrines.json"],
    ["strongboxes", "strongboxes.json"],
  ];
  for (const [key, filename] of files) {
    fs.writeFileSync(path.join(outDir, filename), stableJsonStringify(dataset[key], false), "utf8");
  }
}
