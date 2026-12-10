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
  patchHistory: PatchHistorySchema.optional(),
});
export type UniqueItem = z.infer<typeof UniqueItemSchema>;
