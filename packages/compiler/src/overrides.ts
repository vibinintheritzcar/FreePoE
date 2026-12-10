import fs from "node:fs";
import path from "node:path";
import { OverrideFileSchema, type OverrideFile, type OverridePatchOp } from "@freepoe/schema";
import { parse as parseYaml } from "yaml";

export class StaleOverrideError extends Error {
  constructor(
    public readonly targetId: string,
    public readonly path: string,
    public readonly expected: unknown,
    public readonly actual: unknown,
    public readonly sourceFile?: string
  ) {
    super(
      `Stale override for ${targetId} at "${path}"${sourceFile ? ` (${sourceFile})` : ""}: ` +
        `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
    this.name = "StaleOverrideError";
  }
}

function stableEqual(a: unknown, b: unknown): boolean {
  const normalize = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(normalize);
    if (v !== null && typeof v === "object") {
      const rec = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(rec).sort()) {
        if (rec[k] !== undefined) out[k] = normalize(rec[k]);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function getAtPath(obj: Record<string, unknown>, dotPath: string): { parent: Record<string, unknown>; key: string; value: unknown } {
  const parts = dotPath.split(".");
  let current: unknown = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i]!;
    if (current === null || typeof current !== "object" || !(p in (current as Record<string, unknown>))) {
      throw new Error(`Path "${dotPath}" does not exist on target entity (missing "${p}")`);
    }
    current = (current as Record<string, unknown>)[p];
  }
  if (current === null || typeof current !== "object") {
    throw new Error(`Parent of "${dotPath}" is not an object`);
  }
  const key = parts[parts.length - 1]!;
  const parent = current as Record<string, unknown>;
  return { parent, key, value: parent[key] };
}

export function applyOverrideOp<T extends Record<string, unknown>>(
  entity: T,
  targetId: string,
  op: OverridePatchOp,
  sourceFile?: string
): T {
  const clone = structuredClone(entity);
  const { parent, key, value } = getAtPath(clone, op.path);

  if (op.op === "set") {
    if (!stableEqual(value, op.expected)) {
      throw new StaleOverrideError(targetId, op.path, op.expected, value, sourceFile);
    }
    parent[key] = structuredClone(op.value);
    return clone;
  }

  if (!Array.isArray(value)) {
    throw new Error(`Override op "${op.op}" requires array at "${op.path}" on ${targetId}`);
  }

  if (op.op === "array.replace") {
    if (!stableEqual(value, op.expected)) {
      throw new StaleOverrideError(targetId, op.path, op.expected, value, sourceFile);
    }
    parent[key] = structuredClone(op.value);
    return clone;
  }

  if (op.op === "array.append") {
    if (!stableEqual(value, op.expected)) {
      throw new StaleOverrideError(targetId, op.path, op.expected, value, sourceFile);
    }
    parent[key] = [...value, ...structuredClone(op.value)];
    return clone;
  }

  if (op.op === "array.patchByKey") {
    const idx = value.findIndex(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        (item as Record<string, unknown>)[op.key] === op.match
    );
    if (idx === -1) {
      throw new StaleOverrideError(targetId, `${op.path}[${op.key}=${op.match}]`, op.expected, undefined, sourceFile);
    }
    if (!stableEqual(value[idx], op.expected)) {
      throw new StaleOverrideError(targetId, `${op.path}[${op.key}=${op.match}]`, op.expected, value[idx], sourceFile);
    }
    value[idx] = structuredClone(op.value);
    return clone;
  }

  if (op.op === "array.removeByKey") {
    const idx = value.findIndex(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        (item as Record<string, unknown>)[op.key] === op.match
    );
    if (idx === -1) {
      throw new StaleOverrideError(targetId, `${op.path}[${op.key}=${op.match}]`, op.expected, undefined, sourceFile);
    }
    if (!stableEqual(value[idx], op.expected)) {
      throw new StaleOverrideError(targetId, `${op.path}[${op.key}=${op.match}]`, op.expected, value[idx], sourceFile);
    }
    value.splice(idx, 1);
    return clone;
  }

  return clone;
}

export function applyOverrideFile<T extends Record<string, unknown>>(
  entity: T,
  override: OverrideFile,
  sourceFile?: string
): T {
  let current = entity;
  for (const patch of override.patches) {
    current = applyOverrideOp(current, override.targetId, patch, sourceFile);
  }
  return current;
}

export interface LoadedOverride {
  file: OverrideFile;
  sourcePath: string;
}

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results.sort();
}

export function loadOverridesDir(overridesDir: string): LoadedOverride[] {
  const files = walkFiles(overridesDir, [".yaml", ".yml", ".json"]);
  return files.map((filePath) => {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = filePath.endsWith(".json") ? JSON.parse(raw) : parseYaml(raw);
    const validated = OverrideFileSchema.parse(parsed);
    return { file: validated, sourcePath: filePath };
  });
}
