import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { compileDataset, loadSourcesLock } from "./pipeline.js";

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

function resolveSourceDateEpoch(repoRoot: string): number {
  if (process.env["SOURCE_DATE_EPOCH"]) {
    const parsed = Number(process.env["SOURCE_DATE_EPOCH"]);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  try {
    const out = execSync("git log -1 --format=%ct", { cwd: repoRoot, stdio: ["ignore", "pipe", "ignore"] })
      .toString("utf8")
      .trim();
    const parsed = Number(out);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  } catch {
    // Fallback when repo has no commits yet: deterministic epoch 0
  }
  return 0;
}

function main(): void {
  const rawArgs = process.argv.slice(2);
  const args = rawArgs[0] === "--" ? rawArgs.slice(1) : rawArgs;
  const cmd = args[0];
  const repoRoot = findRepoRoot(process.cwd());
  const lock = loadSourcesLock(repoRoot);
  const patch = getArg(args, "--patch") ?? lock.activePatch;
  const generatedDir = getArg(args, "--generated") ?? path.join(repoRoot, "data", "generated", patch);
  const overridesDir = path.join(repoRoot, "overrides");
  const contentDir = path.join(repoRoot, "content");
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as { version: string };
  const releaseVersion = getArg(args, "--version") ?? pkg.version;
  const sourceDateEpoch = resolveSourceDateEpoch(repoRoot);

  if (cmd === "validate") {
    const res = compileDataset({
      generatedDir,
      overridesDir,
      contentDir,
      lock,
      releaseVersion,
      sourceDateEpoch,
      validateOnly: true,
    });
    console.log(
      `Validation PASSED: ${res.entityCount} entities, ${res.linkCount} links, ${res.overrideCount} overrides.`
    );
    return;
  }

  if (cmd === "build") {
    const rawOut = getArg(args, "--out");
    const outDir = rawOut
      ? path.isAbsolute(rawOut)
        ? rawOut
        : path.resolve(repoRoot, rawOut)
      : path.join(repoRoot, "dist", "release");
    const res = compileDataset({
      generatedDir,
      overridesDir,
      contentDir,
      lock,
      releaseVersion,
      sourceDateEpoch,
      outDir,
    });
    console.log(
      `Build PASSED -> ${outDir} (patch ${patch}, SOURCE_DATE_EPOCH=${sourceDateEpoch}): ` +
        `${res.entityCount} entities, ${res.linkCount} links, ${res.manifest?.files.length ?? 0} files.`
    );
    return;
  }

  console.error("Usage: freepoe-compile <validate|build> [--out <dir>] [--patch <ver>]");
  process.exit(1);
}

main();
