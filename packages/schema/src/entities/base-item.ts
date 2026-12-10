import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const BaseItemRequirementsSchema = z.object({
  level: z.number().optional(),
  strength: z.number().optional(),
  dexterity: z.number().optional(),
  intelligence: z.number().optional(),
});

export const BaseItemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  itemClass: z.string().min(1),
  domain: z.string(),
  dropLevel: z.number(),
  inventoryWidth: z.number().int(),
  inventoryHeight: z.number().int(),
  inheritsFrom: z.string().nullable().optional(),
  implicits: z.array(z.string()),
  tags: z.array(z.string()),
  releaseState: z.string().optional(),
  requirements: BaseItemRequirementsSchema.nullable().optional(),
  properties: z.record(z.string(), z.unknown()),
  patchHistory: PatchHistorySchema.optional(),
});
export type BaseItem = z.infer<typeof BaseItemSchema>;
