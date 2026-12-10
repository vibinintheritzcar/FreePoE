import { z } from "zod";

export const ENTITY_TYPES = [
  "item_class",
  "tag",
  "stat",
  "stat_description",
  "base_item",
  "augment",
  "modifier",
  "skill_gem",
  "granted_effect",
  "unique_item",
  "character_class",
  "ascendancy",
  "passive_node",
  "world_area",
  "buff",
  "keyword",
  "flavour_text",
  "cost_type",
  "monster",
  "quest",
  "npc",
  "crafting_recipe",
  "shrine",
  "strongbox",
  "wiki_article",
] as const;

export const EntityTypeSchema = z.enum(ENTITY_TYPES);
export type EntityType = z.infer<typeof EntityTypeSchema>;

export const StatRangeSchema = z.object({
  statId: z.string().min(1),
  min: z.number(),
  max: z.number(),
});
export type StatRange = z.infer<typeof StatRangeSchema>;

export const StatValueSchema = z.object({
  statId: z.string().min(1),
  value: z.number(),
});
export type StatValue = z.infer<typeof StatValueSchema>;

export const PatchHistorySchema = z.object({
  introducedIn: z.string().min(1).optional(),
  updatedIn: z.string().min(1).optional(),
  removedIn: z.string().min(1).optional(),
});
export type PatchHistory = z.infer<typeof PatchHistorySchema>;

export const OverrideSetOpSchema = z.object({
  path: z.string().min(1),
  op: z.literal("set"),
  expected: z.unknown(),
  value: z.unknown(),
});

export const OverrideArrayReplaceOpSchema = z.object({
  path: z.string().min(1),
  op: z.literal("array.replace"),
  expected: z.array(z.unknown()),
  value: z.array(z.unknown()),
});

export const OverrideArrayAppendOpSchema = z.object({
  path: z.string().min(1),
  op: z.literal("array.append"),
  expected: z.array(z.unknown()),
  value: z.array(z.unknown()),
});

export const OverrideArrayPatchByKeyOpSchema = z.object({
  path: z.string().min(1),
  op: z.literal("array.patchByKey"),
  key: z.string().min(1),
  match: z.union([z.string(), z.number()]),
  expected: z.unknown(),
  value: z.unknown(),
});

export const OverrideArrayRemoveByKeyOpSchema = z.object({
  path: z.string().min(1),
  op: z.literal("array.removeByKey"),
  key: z.string().min(1),
  match: z.union([z.string(), z.number()]),
  expected: z.unknown(),
});

export const OverridePatchOpSchema = z.discriminatedUnion("op", [
  OverrideSetOpSchema,
  OverrideArrayReplaceOpSchema,
  OverrideArrayAppendOpSchema,
  OverrideArrayPatchByKeyOpSchema,
  OverrideArrayRemoveByKeyOpSchema,
]);
export type OverridePatchOp = z.infer<typeof OverridePatchOpSchema>;

export const OverrideFileSchema = z.object({
  entityType: EntityTypeSchema,
  targetId: z.string().min(1),
  reason: z.string().min(1),
  patches: z.array(OverridePatchOpSchema).min(1),
});
export type OverrideFile = z.infer<typeof OverrideFileSchema>;

export const SourcesLockSchema = z.object({
  schemaVersion: z.string().min(1),
  activePatch: z.string().min(1),
  upstream: z.object({
    provider: z.string().min(1),
    repository: z.string().url(),
    commit: z.string().min(7),
    patch: z.string().min(1),
  }),
  secondaryUpstreams: z
    .record(
      z.string(),
      z.object({
        provider: z.string().min(1),
        repository: z.string().url(),
        commit: z.string().min(7),
      })
    )
    .optional(),
});
export type SourcesLock = z.infer<typeof SourcesLockSchema>;
