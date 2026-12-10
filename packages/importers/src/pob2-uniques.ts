import fs from "node:fs";
import path from "node:path";

export interface PoB2UniqueRecord {
  name: string;
  baseItemName: string;
  league: string | null;
  source: string | null;
  variants: string[];
  implicits: string[];
  explicits: string[];
  categoryFile: string;
}

function walkLuaFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkLuaFiles(full));
    } else if (entry.name.endsWith(".lua")) {
      results.push(full);
    }
  }
  return results.sort();
}

const METADATA_PREFIXES = [
  "Selected Variant:",
  "Has Alt Variant:",
  "Selected Alt Variant:",
  "Has Alt Variant Two:",
  "Selected Alt Variant Two:",
  "Has Alt Variant Three:",
  "Selected Alt Variant Three:",
  "Has Alt Variant Four:",
  "Selected Alt Variant Four:",
  "Has Alt Variant Five:",
  "Selected Alt Variant Five:",
  "Requires Level",
  "LevelReq:",
  "Limited to:",
  "Radius:",
  "Quality:",
  "Sockets:",
  "Charm Slots:",
  "Energy Shield:",
  "Armour:",
  "Evasion:",
];

export function parsePoB2UniqueBlock(block: string, categoryFile: string): PoB2UniqueRecord | null {
  const lines = block
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return null;

  const name = lines[0]!;
  const baseItemName = lines[1]!;

  let league: string | null = null;
  let source: string | null = null;
  const variants: string[] = [];
  const implicits: string[] = [];
  const explicits: string[] = [];

  let implicitCount = 0;
  let readingImplicits = false;

  for (let i = 2; i < lines.length; i++) {
    const line = lines[i]!;

    if (readingImplicits && implicitCount > 0) {
      implicits.push(line);
      implicitCount--;
      if (implicitCount === 0) readingImplicits = false;
      continue;
    }

    if (line.startsWith("League:")) {
      league = line.slice("League:".length).trim();
      continue;
    }
    if (line.startsWith("Source:")) {
      source = line.slice("Source:".length).trim();
      continue;
    }
    if (line.startsWith("Variant:")) {
      variants.push(line.slice("Variant:".length).trim());
      continue;
    }
    if (line.startsWith("Implicits:")) {
      const n = Number(line.slice("Implicits:".length).trim());
      if (Number.isInteger(n) && n > 0) {
        implicitCount = n;
        readingImplicits = true;
      }
      continue;
    }
    if (METADATA_PREFIXES.some((p) => line.startsWith(p))) {
      continue;
    }

    explicits.push(line);
  }

  return {
    name,
    baseItemName,
    league,
    source,
    variants,
    implicits,
    explicits,
    categoryFile,
  };
}

export function loadPoB2Uniques(uniquesDir: string): PoB2UniqueRecord[] {
  const files = walkLuaFiles(uniquesDir);
  const records: PoB2UniqueRecord[] = [];
  const blockRegex = /\[\[([\s\S]*?)\]\]/g;

  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const rel = path.relative(uniquesDir, file).replace(/\\/g, "/");
    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(raw)) !== null) {
      const content = match[1];
      if (!content) continue;
      const parsed = parsePoB2UniqueBlock(content, rel);
      if (parsed) records.push(parsed);
    }
  }

  records.sort((a, b) => a.name.localeCompare(b.name) || a.baseItemName.localeCompare(b.baseItemName));
  return records;
}
