import fs from "node:fs";
import path from "node:path";
import { SourcesLockSchema } from "@freepoe/schema";
import { diffDatasets, renderChangelogMarkdown } from "./diff.js";
import {
  checkGeneratedDataset,
  importFromRePoE2,
  loadGeneratedDataset,
  writeGeneratedDataset,
} from "./repoe2-importer.js";
import { stableJsonStringify } from "./utils.js";

function findRepoRoot(startDir: string): string {
  let dir = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(dir, "sources.lock.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const repoRoot = findRepoRoot(process.cwd());

  if (cmd === "import") {
    const lock = SourcesLockSchema.parse(
      JSON.parse(fs.readFileSync(path.join(repoRoot, "sources.lock.json"), "utf8"))
    );
    const patch = getArg(args, "--patch") ?? lock.upstream.patch;
    const sourceDir =
      getArg(args, "--source") ??
      process.env["FREEPOE_UPSTREAM_DIR"] ??
      "/home/antigravity/.cache/freepoe-upstream/repoe2/data";
    const outDir = getArg(args, "--out") ?? path.join(repoRoot, "data", "generated", patch);
    const checkOnly = args.includes("--check");

    if (!fs.existsSync(sourceDir)) {
      console.error(`Upstream data directory not found: ${sourceDir}`);
      console.error("Pass --source <path-to-repoe2/data> or set FREEPOE_UPSTREAM_DIR.");
      process.exit(1);
    }

    const dataset = importFromRePoE2(sourceDir, patch);

    if (checkOnly) {
      const mismatches = checkGeneratedDataset(dataset, outDir);
      if (mismatches.length > 0) {
        console.error("Generated data check FAILED:");
        for (const m of mismatches) console.error(`  - ${m}`);
        process.exit(1);
      }
      console.log(`Generated data check PASSED for patch ${patch} (${outDir}).`);
      return;
    }

    writeGeneratedDataset(dataset, outDir);
    console.log(
      `Imported PoE 2 patch ${patch} into ${outDir}: ` +
        `${dataset.baseItems.length} base items, ${dataset.modifiers.length} mods, ` +
        `${dataset.skillGems.length} skill gems, ${dataset.grantedEffects.length} granted effects, ` +
        `${dataset.uniqueItems.length} uniques, ${dataset.augments.length} augments, ` +
        `${dataset.passiveTree.nodes.length} passive nodes, ${dataset.stats.length} stats.`
    );
    return;
  }

  if (cmd === "diff") {
    const rawPrev = args[1];
    const rawNext = args[2];
    if (!rawPrev || !rawNext) {
      console.error("Usage: freepoe-import diff <prevGeneratedDir> <nextGeneratedDir> [--out <dir>]");
      process.exit(1);
    }
    const resolveDir = (p: string) => (fs.existsSync(p) ? p : path.resolve(repoRoot, p));
    const prev = loadGeneratedDataset(resolveDir(rawPrev));
    const next = loadGeneratedDataset(resolveDir(rawNext));
    const report = diffDatasets(prev, next);
    const md = renderChangelogMarkdown(report);

    const outDir = getArg(args, "--out") ?? path.join(repoRoot, "changelogs");
    fs.mkdirSync(outDir, { recursive: true });
    const baseName = `${report.fromPatch}_to_${report.toPatch}`;
    fs.writeFileSync(path.join(outDir, `${baseName}.md`), md, "utf8");
    fs.writeFileSync(path.join(outDir, `${baseName}.json`), stableJsonStringify(report, true), "utf8");
    console.log(
      `Generated changelog ${baseName}: +${report.totals.added} added, ~${report.totals.modified} modified, -${report.totals.removed} removed.`
    );
    return;
  }

  console.error("Usage: freepoe-import <import|diff> [options]");
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
