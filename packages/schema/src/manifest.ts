import { z } from "zod";

export const ReleaseFileEntrySchema = z.object({
  path: z.string().min(1),
  format: z.enum(["sqlite", "json", "jsonl", "json.gz", "json-schema", "markdown"]),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export type ReleaseFileEntry = z.infer<typeof ReleaseFileEntrySchema>;

export const ReleaseManifestSchema = z.object({
  schemaVersion: z.string().min(1),
  releaseVersion: z.string().min(1),
  gamePatch: z.string().min(1),
  upstream: z.object({
    provider: z.string().min(1),
    repository: z.string().url(),
    commit: z.string().min(7),
  }),
  sourceDateEpoch: z.number().int().nonnegative(),
  builtAt: z.string().datetime(),
  counts: z.record(z.string(), z.number().int().nonnegative()),
  files: z.array(ReleaseFileEntrySchema),
});
export type ReleaseManifest = z.infer<typeof ReleaseManifestSchema>;
