import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const StatSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  files: z.array(z.string()),
  patchHistory: PatchHistorySchema.optional(),
});
export type Stat = z.infer<typeof StatSchema>;

export const StatDescriptionConditionSchema = z.object({
  min: z.number().nullable().optional(),
  max: z.number().nullable().optional(),
  negated: z.boolean().nullable().optional(),
});
export type StatDescriptionCondition = z.infer<typeof StatDescriptionConditionSchema>;

export const StatDescriptionVariantSchema = z.object({
  condition: z.array(StatDescriptionConditionSchema),
  format: z.array(z.string()),
  indexHandlers: z.array(z.array(z.string())),
  string: z.string(),
  reminderText: z.string().nullable().optional(),
  isMarkup: z.boolean().nullable().optional(),
});
export type StatDescriptionVariant = z.infer<typeof StatDescriptionVariantSchema>;

export const StatDescriptionSchema = z.object({
  id: z.string().min(1),
  statIds: z.array(z.string().min(1)).min(1),
  hidden: z.boolean().default(false),
  english: z.array(StatDescriptionVariantSchema),
  sourceFile: z.string().min(1),
});
export type StatDescription = z.infer<typeof StatDescriptionSchema>;
