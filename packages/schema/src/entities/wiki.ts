import { z } from "zod";
import { EntityTypeSchema } from "../common.js";

export const WikiArticleSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  summary: z.string().min(1),
  tags: z.array(z.string()).default([]),
  relatedIds: z.array(z.string()).default([]),
  bodyMarkdown: z.string(),
  sourcePath: z.string().min(1),
});
export type WikiArticle = z.infer<typeof WikiArticleSchema>;

export const EntityNoteSchema = z.object({
  entityType: EntityTypeSchema,
  targetId: z.string().min(1),
  bodyMarkdown: z.string(),
  sourcePath: z.string().min(1),
});
export type EntityNote = z.infer<typeof EntityNoteSchema>;
