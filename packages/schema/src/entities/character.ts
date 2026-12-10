import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const CharacterClassSchema = z.object({
  id: z.string().min(1),
  integerId: z.number().int(),
  slug: z.string().min(1),
  name: z.string(),
  description: z.string(),
  baseStats: z.object({
    strength: z.number(),
    dexterity: z.number(),
    intelligence: z.number(),
    life: z.number(),
    mana: z.number(),
    unarmed: z.object({
      attackTime: z.number(),
      minPhysicalDamage: z.number(),
      maxPhysicalDamage: z.number(),
      range: z.number(),
    }),
  }),
  patchHistory: PatchHistorySchema.optional(),
});
export type CharacterClass = z.infer<typeof CharacterClassSchema>;

export const AscendancySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  classNumber: z.number().int(),
  characterId: z.string().nullable().optional(),
  disabled: z.boolean().default(false),
  flavourText: z.string().default(""),
  treeRegionAngle: z.number().nullable().optional(),
  treeRegionVector: z.number().nullable().optional(),
  patchHistory: PatchHistorySchema.optional(),
});
export type Ascendancy = z.infer<typeof AscendancySchema>;
