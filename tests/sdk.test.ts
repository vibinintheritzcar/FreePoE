import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compileDataset, loadSourcesLock } from "@freepoe/compiler";
import { FreePoEClient, type FreePoEBundle } from "@freepoe/sdk";
import type { SkillGem, UniqueItem } from "@freepoe/schema";

const REPO_ROOT = process.cwd();
let releaseDir = path.join(REPO_ROOT, "dist", "release");
let tmpDir: string | null = null;

describe("@freepoe/sdk FreePoEClient", () => {
  beforeAll(() => {
    if (!fs.existsSync(path.join(releaseDir, "freepoe-all.json.gz"))) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "freepoe-sdk-test-"));
      const lock = loadSourcesLock(REPO_ROOT);
      compileDataset({
        generatedDir: path.join(REPO_ROOT, "data", "generated", lock.activePatch),
        overridesDir: path.join(REPO_ROOT, "overrides"),
        contentDir: path.join(REPO_ROOT, "content"),
        lock,
        releaseVersion: "0.1.0-test",
        sourceDateEpoch: 1764423758,
        outDir: tmpDir,
      });
      releaseDir = tmpDir;
    }
  });

  afterAll(() => {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("loads the compiled PoE 2 bundle and supports typed lookups, search, links, and passive neighbors", () => {
    const raw = zlib.gunzipSync(fs.readFileSync(path.join(releaseDir, "freepoe-all.json.gz"))).toString("utf8");
    const bundle = JSON.parse(raw) as FreePoEBundle;
    const client = FreePoEClient.fromBundle(bundle);

    expect(client.gamePatch).toBe("0.5.5.10");

    // Lookup by slug and internal ID
    const gem = client.getBySlug<SkillGem>("skill_gem", "lightning-arrow");
    expect(gem).toBeDefined();
    expect(gem?.id).toContain("LightningArrow");

    const sameGem = client.getById<SkillGem>("skill_gem", gem!.id);
    expect(sameGem?.name).toBe(gem?.name);

    // Linked granted effects with per-level scaling
    const effects = client.getGrantedEffectsForGem(gem!.id);
    expect(effects.length).toBeGreaterThan(0);
    expect(effects[0]?.perLevel.length).toBeGreaterThan(0);

    // Unique lookup
    const unique = client.getBySlug<UniqueItem>("unique_item", "widowhail");
    expect(unique?.name).toBe("Widowhail");

    // Passive tree graph neighbor lookup
    const firstRoot = client.collections.passive_tree!.roots[0]!;
    const neighbors = client.getPassiveNeighbors(firstRoot);
    expect(neighbors.length).toBeGreaterThan(0);

    // Search
    const hits = client.search("lightning", { types: ["skill_gem"], limit: 5 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.type === "skill_gem")).toBe(true);
  });

  it("checks for updates against a manifest endpoint", async () => {
    const manifestJson = fs.readFileSync(path.join(releaseDir, "manifest.json"), "utf8");
    const mockFetch = (async () =>
      new Response(manifestJson, { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;

    const upToDate = await FreePoEClient.checkForUpdate("https://example.invalid/manifest.json", "0.5.5.10", mockFetch);
    expect(upToDate.hasUpdate).toBe(false);

    const outdated = await FreePoEClient.checkForUpdate("https://example.invalid/manifest.json", "0.5.5.9", mockFetch);
    expect(outdated.hasUpdate).toBe(true);
    expect(outdated.latestPatch).toBe("0.5.5.10");
  });
});
