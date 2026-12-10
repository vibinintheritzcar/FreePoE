import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  exportAllJsonSchemas,
  type EntityType,
  type ReleaseFileEntry,
  type ReleaseManifest,
  type SourcesLock,
} from "@freepoe/schema";

export interface CompiledEntityRow {
  type: EntityType;
  id: string;
  slug: string;
  name: string;
  summary: string;
  derivedText: string;
  tags: string[];
  noteMd: string;
  data: Record<string, unknown>;
}

export interface EntityLink {
  sourceType: EntityType;
  sourceId: string;
  targetType: EntityType;
  targetId: string;
  relation: string;
}

export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(rec).sort()) {
      if (rec[k] !== undefined) out[k] = sortKeysDeep(rec[k]);
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: unknown, pretty = false): string {
  return JSON.stringify(sortKeysDeep(value), null, pretty ? 2 : undefined) + "\n";
}

/**
 * Deterministic gzip (equivalent to `gzip -n`):
 * zeroes out the 4-byte MTIME header (bytes 4..7) and fixes OS byte (byte 9) to 0x03 (Unix).
 */
export function deterministicGzip(input: Buffer | string): Buffer {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  const gz = zlib.gzipSync(buf, { level: 9 });
  gz[4] = 0;
  gz[5] = 0;
  gz[6] = 0;
  gz[7] = 0;
  gz[9] = 3;
  return gz;
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function writeFileTracked(
  outDir: string,
  relPath: string,
  content: Buffer | string,
  format: ReleaseFileEntry["format"],
  tracked: ReleaseFileEntry[]
): void {
  const fullPath = path.join(outDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const buf = typeof content === "string" ? Buffer.from(content, "utf8") : content;
  fs.writeFileSync(fullPath, buf);
  tracked.push({
    path: relPath.replace(/\\/g, "/"),
    format,
    bytes: buf.length,
    sha256: sha256Buffer(buf),
  });
}

export function emitJsonArtifacts(params: {
  outDir: string;
  collections: Record<string, unknown>;
  entities: CompiledEntityRow[];
  links: EntityLink[];
  lock: SourcesLock;
  releaseVersion: string;
  sourceDateEpoch: number;
  trackedFiles: ReleaseFileEntry[];
}): ReleaseManifest {
  const { outDir, collections, entities, links, lock, releaseVersion, sourceDateEpoch, trackedFiles } = params;

  // Per-category deterministic JSON files
  for (const name of Object.keys(collections).sort()) {
    writeFileTracked(
      outDir,
      `json/${name}.json`,
      canonicalJson(collections[name], false),
      "json",
      trackedFiles
    );
  }

  // Streaming-friendly JSONL of all entities
  const jsonlLines = entities
    .map((e) =>
      JSON.stringify(
        sortKeysDeep({
          id: e.id,
          type: e.type,
          slug: e.slug,
          name: e.name,
          summary: e.summary,
          tags: e.tags,
          noteMd: e.noteMd || undefined,
          data: e.data,
        })
      )
    )
    .join("\n") + "\n";
  writeFileTracked(outDir, "entities.jsonl", jsonlLines, "jsonl", trackedFiles);

  // Full archive JSON + deterministic gzip (-n)
  const fullBundle = canonicalJson(
    {
      schemaVersion: lock.schemaVersion,
      releaseVersion,
      gamePatch: lock.upstream.patch,
      sourceDateEpoch,
      collections,
      links,
    },
    false
  );
  writeFileTracked(outDir, "freepoe-all.json.gz", deterministicGzip(fullBundle), "json.gz", trackedFiles);

  // Native Zod 4 JSON Schemas
  const schemas = exportAllJsonSchemas();
  for (const name of Object.keys(schemas).sort() as Array<keyof typeof schemas>) {
    writeFileTracked(
      outDir,
      `schemas/${name}.schema.json`,
      canonicalJson(schemas[name], true),
      "json-schema",
      trackedFiles
    );
  }

  // Counts by entity type
  const counts: Record<string, number> = {};
  for (const e of entities) {
    counts[e.type] = (counts[e.type] ?? 0) + 1;
  }
  const sortedCounts: Record<string, number> = {};
  for (const k of Object.keys(counts).sort()) {
    sortedCounts[k] = counts[k]!;
  }
  sortedCounts["entity_links"] = links.length;

  trackedFiles.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const manifest: ReleaseManifest = {
    schemaVersion: lock.schemaVersion,
    releaseVersion,
    gamePatch: lock.upstream.patch,
    upstream: {
      provider: lock.upstream.provider,
      repository: lock.upstream.repository,
      commit: lock.upstream.commit,
    },
    sourceDateEpoch,
    builtAt: new Date(sourceDateEpoch * 1000).toISOString(),
    counts: sortedCounts,
    files: trackedFiles,
  };

  fs.writeFileSync(path.join(outDir, "manifest.json"), canonicalJson(manifest, true), "utf8");
  return manifest;
}
