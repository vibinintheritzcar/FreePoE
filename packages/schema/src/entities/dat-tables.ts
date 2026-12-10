import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const MonsterVarietySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  monsterTypeId: z.string().nullable().optional(),
  lifeMultiplier: z.number().default(100),
  damageMultiplier: z.number().default(100),
  attackSpeed: z.number().nullable().optional(),
  experienceMultiplier: z.number().default(100),
  critChance: z.number().nullable().optional(),
  grantedEffects: z.array(z.string()).default([]),
  mods: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  isBoss: z.boolean().default(false),
  patchHistory: PatchHistorySchema.optional(),
});
export type MonsterVariety = z.infer<typeof MonsterVarietySchema>;

export const QuestSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  act: z.number().int().default(0),
  typeName: z.string().nullable().optional(),
  isRepeatable: z.boolean().default(false),
  patchHistory: PatchHistorySchema.optional(),
});
export type Quest = z.infer<typeof QuestSchema>;

export const NpcSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  shortName: z.string().nullable().optional(),
  metadataPath: z.string().nullable().optional(),
  patchHistory: PatchHistorySchema.optional(),
});
export type Npc = z.infer<typeof NpcSchema>;

export const CraftingRecipeSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  recipeType: z.enum(["instilling", "essence", "reforging", "other"]),
  name: z.string(),
  ingredients: z.array(z.string()).default([]),
  resultId: z.string().nullable().optional(),
  resultName: z.string().nullable().optional(),
  description: z.string().default(""),
  patchHistory: PatchHistorySchema.optional(),
});
export type CraftingRecipe = z.infer<typeof CraftingRecipeSchema>;

export const ShrineSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  description: z.string().default(""),
  buffId: z.string().nullable().optional(),
  isLesser: z.boolean().default(false),
  patchHistory: PatchHistorySchema.optional(),
});
export type Shrine = z.infer<typeof ShrineSchema>;

export const StrongboxSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  baseItemId: z.string().nullable().optional(),
  mods: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  patchHistory: PatchHistorySchema.optional(),
});
export type Strongbox = z.infer<typeof StrongboxSchema>;
