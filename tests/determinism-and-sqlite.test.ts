import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { compileDataset, loadSourcesLock, sha256Buffer } from "@freepoe/compiler";

const REPO_ROOT = process.cwd();

describe("Deterministic Build & SQLite Integrity", () => {
  it("produces bit-for-bit identical SQLite, gzip, and manifest across two independent builds", () => {
    const lock = loadSourcesLock(REPO_ROOT);
    const generatedDir = path.join(REPO_ROOT, "data", "generated", lock.activePatch);
    const overridesDir = path.join(REPO_ROOT, "overrides");
    const contentDir = path.join(REPO_ROOT, "content");
    const epoch = 1764423758;

    const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), "freepoe-det-1-"));
    const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), "freepoe-det-2-"));

    try {
      const res1 = compileDataset({
        generatedDir,
        overridesDir,
        contentDir,
        lock,
        releaseVersion: "0.1.0-test",
        sourceDateEpoch: epoch,
        outDir: tmp1,
      });
      const res2 = compileDataset({
        generatedDir,
        overridesDir,
        contentDir,
        lock,
        releaseVersion: "0.1.0-test",
        sourceDateEpoch: epoch,
        outDir: tmp2,
      });

      expect(res1.entityCount).toBeGreaterThan(50000);
      expect(res1.entityCount).toBe(res2.entityCount);

      // Assert bit-for-bit identical hashes for SQLite, gzip, and manifest
      const sqliteHash1 = sha256Buffer(fs.readFileSync(path.join(tmp1, "freepoe.sqlite")));
      const sqliteHash2 = sha256Buffer(fs.readFileSync(path.join(tmp2, "freepoe.sqlite")));
      expect(sqliteHash1).toBe(sqliteHash2);

      const gzHash1 = sha256Buffer(fs.readFileSync(path.join(tmp1, "freepoe-all.json.gz")));
      const gzHash2 = sha256Buffer(fs.readFileSync(path.join(tmp2, "freepoe-all.json.gz")));
      expect(gzHash1).toBe(gzHash2);

      const manifest1 = fs.readFileSync(path.join(tmp1, "manifest.json"), "utf8");
      const manifest2 = fs.readFileSync(path.join(tmp2, "manifest.json"), "utf8");
      expect(manifest1).toBe(manifest2);

      // Verify SQLite relational joins and FTS5 search
      const db = new Database(path.join(tmp1, "freepoe.sqlite"), { readonly: true });
      try {
        const metaRow = db.prepare("SELECT value FROM metadata WHERE key = 'source_date_epoch'").get() as {
          value: string;
        };
        expect(metaRow.value).toBe(String(epoch));

        const ftsRows = db
          .prepare("SELECT type, id, name FROM entities_fts WHERE entities_fts MATCH 'lightning' LIMIT 10")
          .all() as Array<{ type: string; id: string; name: string }>;
        expect(ftsRows.length).toBeGreaterThan(0);

        const edgeJoin = db
          .prepare(
            `SELECT e.from_hash, n.name
             FROM passive_edges e
             JOIN passive_nodes n ON n.hash = e.to_hash
             LIMIT 5`
          )
          .all();
        expect(edgeJoin.length).toBe(5);

        const spiritArticle = db
          .prepare("SELECT id, title FROM wiki_articles WHERE id = 'wiki:spirit'")
          .get() as { id: string; title: string } | undefined;
        expect(spiritArticle?.title).toBe("Spirit");
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(tmp1, { recursive: true, force: true });
      fs.rmSync(tmp2, { recursive: true, force: true });
    }
  });
});
