import { z } from "zod";
import { OverrideFileSchema, SourcesLockSchema } from "./common.js";
import { AugmentSchema } from "./entities/augment.js";
import { BaseItemSchema } from "./entities/base-item.js";
import { AscendancySchema, CharacterClassSchema } from "./entities/character.js";
import {
  CraftingRecipeSchema,
  MonsterVarietySchema,
  NpcSchema,
  QuestSchema,
  ShrineSchema,
  StrongboxSchema,
} from "./entities/dat-tables.js";
import { ModifierSchema } from "./entities/modifier.js";
import { PassiveNodeSchema, PassiveTreeSchema } from "./entities/passive-tree.js";
import { GrantedEffectSchema, SkillGemSchema } from "./entities/skill.js";
import { StatDescriptionSchema, StatSchema } from "./entities/stat.js";
import { ItemClassSchema, TagSchema } from "./entities/taxonomy.js";
import { UniqueItemSchema } from "./entities/unique-item.js";
import { EntityNoteSchema, WikiArticleSchema } from "./entities/wiki.js";
import {
  BuffSchema,
  CostTypeSchema,
  FlavourTextSchema,
  KeywordSchema,
  MonsterLevelStatSchema,
  WorldAreaSchema,
} from "./entities/world.js";
import { ReleaseManifestSchema } from "./manifest.js";

export const SCHEMA_REGISTRY = {
  "item-class": ItemClassSchema,
  tag: TagSchema,
  stat: StatSchema,
  "stat-description": StatDescriptionSchema,
  "base-item": BaseItemSchema,
  augment: AugmentSchema,
  modifier: ModifierSchema,
  "skill-gem": SkillGemSchema,
  "granted-effect": GrantedEffectSchema,
  "unique-item": UniqueItemSchema,
  "character-class": CharacterClassSchema,
  ascendancy: AscendancySchema,
  "passive-node": PassiveNodeSchema,
  "passive-tree": PassiveTreeSchema,
  "world-area": WorldAreaSchema,
  buff: BuffSchema,
  keyword: KeywordSchema,
  "flavour-text": FlavourTextSchema,
  "cost-type": CostTypeSchema,
  "monster-level-stat": MonsterLevelStatSchema,
  monster: MonsterVarietySchema,
  quest: QuestSchema,
  npc: NpcSchema,
  "crafting-recipe": CraftingRecipeSchema,
  shrine: ShrineSchema,
  strongbox: StrongboxSchema,
  "wiki-article": WikiArticleSchema,
  "entity-note": EntityNoteSchema,
  "override-file": OverrideFileSchema,
  "sources-lock": SourcesLockSchema,
  "release-manifest": ReleaseManifestSchema,
} as const;

export type SchemaName = keyof typeof SCHEMA_REGISTRY;

export function exportAllJsonSchemas(): Record<SchemaName, Record<string, unknown>> {
  const result = {} as Record<SchemaName, Record<string, unknown>>;
  for (const name of Object.keys(SCHEMA_REGISTRY).sort() as SchemaName[]) {
    const schema = SCHEMA_REGISTRY[name];
    result[name] = z.toJSONSchema(schema, {
      target: "draft-2020-12",
      unrepresentable: "any",
    }) as Record<string, unknown>;
  }
  return result;
}
