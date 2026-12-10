import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const ItemClassSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  categoryId: z.string().nullable().optional(),
  patchHistory: PatchHistorySchema.optional(),
});
export type ItemClass = z.infer<typeof ItemClassSchema>;

export const TagSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  usedInCrafting: z.boolean().default(false),
  patchHistory: PatchHistorySchema.optional(),
});
export type Tag = z.infer<typeof TagSchema>;
