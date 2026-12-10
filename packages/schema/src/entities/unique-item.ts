import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const UniqueItemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  itemClass: z.string(),
  inventoryWidth: z.number().int(),
  inventoryHeight: z.number().int(),
  isAlternateArt: z.boolean().default(false),
  baseVersion: z.string().nullable().optional(),
  renamedVersion: z.string().nullable().optional(),
  baseItemName: z.string().nullable().optional(),
  baseItemId: z.string().nullable().optional(),
  league: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  variants: z.array(z.string()).default([]),
  implicits: z.array(z.string()).default([]),
  explicits: z.array(z.string()).default([]),
  patchHistory: PatchHistorySchema.optional(),
});
export type UniqueItem = z.infer<typeof UniqueItemSchema>;
