import { z } from "zod";
import { PatchHistorySchema } from "../common.js";

export const SkillGemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  baseItemId: z.string().min(1),
  releaseState: z.string().optional(),
  color: z.string(),
  gemType: z.string(),
  craftingLevel: z.number(),
  craftingTypes: z.array(z.string()).nullable().optional(),
  grantsSkills: z.array(z.string()),
  recommendedSupports: z.array(z.string()),
  tags: z.array(z.string()),
  patchHistory: PatchHistorySchema.optional(),
});
export type SkillGem = z.infer<typeof SkillGemSchema>;

export const GrantedEffectLevelSchema = z.object({
  level: z.number().int(),
  requiredLevel: z.number().optional(),
  costs: z.record(z.string(), z.number()).optional(),
  spiritReservationFlat: z.number().optional(),
  costMultiplier: z.number().optional(),
  cooldown: z.number().optional(),
  critChance: z.number().optional(),
  damageEffectiveness: z.number().optional(),
  stats: z.record(z.string(), z.number()).optional(),
  raw: z.record(z.string(), z.unknown()).optional(),
});
export type GrantedEffectLevel = z.infer<typeof GrantedEffectLevelSchema>;

export const GrantedEffectSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string(),
  isSupport: z.boolean(),
  castTime: z.number().nullable().optional(),
  activeSkill: z
    .object({
      id: z.string(),
      displayName: z.string(),
      description: z.string(),
      types: z.array(z.string()),
      weaponRestrictions: z.array(z.string()),
      isManuallyCasted: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  supportGem: z
    .object({
      letter: z.string().optional(),
      supportsGemsOnly: z.boolean().optional(),
      allowedTypes: z.array(z.string()).optional(),
      excludedTypes: z.array(z.string()).optional(),
      addedTypes: z.array(z.string()).optional(),
    })
    .nullable()
    .optional(),
  staticStats: z.record(z.string(), z.number()),
  perLevel: z.array(GrantedEffectLevelSchema),
  patchHistory: PatchHistorySchema.optional(),
});
export type GrantedEffect = z.infer<typeof GrantedEffectSchema>;
