import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const WorldAreaSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  act: z.number().int(),
  areaLevel: z.number().int(),
  isTown: z.boolean().default(false),
  hasWaypoint: z.boolean().default(false),
  parentTown: z.string().nullable().optional(),
  connections: z.array(z.string()).default([]),
  bosses: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  areaTypeTags: z.array(z.string()).default([]),
  patchHistory: PatchHistorySchema.optional(),
});
export type WorldArea = z.infer<typeof WorldAreaSchema>;

export const BuffSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  category: z.string().nullable().optional(),
  description: z.string().default(""),
  invisible: z.boolean().default(false),
  removable: z.boolean().default(false),
  stackLimit: z.number().int().nullable().optional(),
  stats: z.array(z.string()).default([]),
  patchHistory: PatchHistorySchema.optional(),
});
export type Buff = z.infer<typeof BuffSchema>;

export const KeywordSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  term: z.string(),
  definition: z.string(),
  patchHistory: PatchHistorySchema.optional(),
});
export type Keyword = z.infer<typeof KeywordSchema>;

export const FlavourTextSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  text: z.string(),
});
export type FlavourText = z.infer<typeof FlavourTextSchema>;

export const CostTypeSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  formatText: z.string(),
  statId: z.string().nullable().optional(),
});
export type CostType = z.infer<typeof CostTypeSchema>;

export const MonsterLevelStatSchema = z.object({
  level: z.number().int(),
  life: z.number(),
  allyLife: z.number(),
  armour: z.number(),
  evasion: z.number(),
  accuracy: z.number(),
  experience: z.number(),
  physicalDamage: z.number(),
});
export type MonsterLevelStat = z.infer<typeof MonsterLevelStatSchema>;
