import { z } from "zod";
import { PatchHistorySchema, StatValueSchema } from "../common.js";

export const PassiveNodeTypeSchema = z.enum([
  "small",
  "notable",
  "keystone",
  "jewel_socket",
  "ascendancy_start",
  "class_start",
  "multiple_choice",
  "multiple_choice_option",
]);
export type PassiveNodeType = z.infer<typeof PassiveNodeTypeSchema>;

export const PassiveNodeSchema = z.object({
  id: z.string().min(1),
  hash: z.number().int(),
  gameId: z.string(),
  slug: z.string().min(1),
  name: z.string(),
  nodeType: PassiveNodeTypeSchema,
  groupId: z.number().int().nullable(),
  orbit: z.number().int().nullable(),
  orbitIndex: z.number().int().nullable(),
  ascendancyId: z.string().nullable().optional(),
  isFree: z.boolean().default(false),
  skillPoints: z.number().int().default(0),
  weaponSetPoints: z.number().int().default(0),
  stats: z.array(StatValueSchema),
  derivedText: z.array(z.string()).optional(),
  reminderText: z.array(z.string()).default([]),
  flavourText: z.string().default(""),
  patchHistory: PatchHistorySchema.optional(),
});
export type PassiveNode = z.infer<typeof PassiveNodeSchema>;

export const PassiveGroupSchema = z.object({
  id: z.number().int(),
  x: z.number(),
  y: z.number(),
  flag: z.number().int(),
  nodeHashes: z.array(z.number().int()),
});
export type PassiveGroup = z.infer<typeof PassiveGroupSchema>;

export const PassiveEdgeSchema = z.object({
  fromHash: z.number().int(),
  toHash: z.number().int(),
  spline: z.number().nullable().optional(),
});
export type PassiveEdge = z.infer<typeof PassiveEdgeSchema>;

export const PassiveTreeSchema = z.object({
  treeId: z.string().min(1),
  title: z.string(),
  roots: z.array(z.number().int()),
  orbitRadii: z.array(z.number()),
  skillsPerOrbit: z.array(z.number().int()),
  groups: z.array(PassiveGroupSchema),
  nodes: z.array(PassiveNodeSchema),
  edges: z.array(PassiveEdgeSchema),
});
export type PassiveTree = z.infer<typeof PassiveTreeSchema>;
