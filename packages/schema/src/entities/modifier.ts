import { z } from "zod";
import { PatchHistorySchema, StatRangeSchema } from "../common.js";

export const SpawnWeightSchema = z.object({
  tag: z.string().min(1),
  weight: z.number(),
});

export const ModifierSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  domain: z.string(),
  generationType: z.string(),
  type: z.string(),
  groups: z.array(z.string()),
  requiredLevel: z.number(),
  isEssenceOnly: z.boolean().default(false),
  addsTags: z.array(z.string()),
  implicitTags: z.array(z.string()),
  spawnWeights: z.array(SpawnWeightSchema),
  stats: z.array(StatRangeSchema),
  derivedText: z.array(z.string()).optional(),
  patchHistory: PatchHistorySchema.optional(),
});
export type Modifier = z.infer<typeof ModifierSchema>;
