import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const AugmentStatRefSchema = z.object({
  statId: z.string().min(1),
  local: z.boolean().default(false),
});

export const AugmentCategoryEffectSchema = z.object({
  slot: z.string().min(1),
  targets: z.array(z.string()),
  stats: z.array(AugmentStatRefSchema),
  derivedText: z.array(z.string()),
});

export const AugmentSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  baseItemId: z.string().min(1),
  effects: z.array(AugmentCategoryEffectSchema),
  patchHistory: PatchHistorySchema.optional(),
});
export type Augment = z.infer<typeof AugmentSchema>;
