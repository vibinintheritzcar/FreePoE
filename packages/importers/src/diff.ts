import type { ImportedDataset } from "./repoe2-importer.js";
import { stableJsonStringify } from "./utils.js";

export interface EntityModification {
  id: string;
  name: string;
  changedFields: string[];
}

export interface CategoryDiff {
  category: string;
  added: Array<{ id: string; name: string }>;
  removed: Array<{ id: string; name: string }>;
  modified: EntityModification[];
}

export interface PatchDiffReport {
  fromPatch: string;
  toPatch: string;
  categories: CategoryDiff[];
  totals: {
    added: number;
    removed: number;
    modified: number;
  };
}

interface Identifiable {
  id: string;
  name?: string;
}

function diffCollection(category: string, prevList: Identifiable[], nextList: Identifiable[]): CategoryDiff {
  const prevMap = new Map(prevList.map((e) => [e.id, e]));
  const nextMap = new Map(nextList.map((e) => [e.id, e]));

  const added: Array<{ id: string; name: string }> = [];
  const removed: Array<{ id: string; name: string }> = [];
  const modified: EntityModification[] = [];

  for (const [id, nextEntity] of nextMap) {
    const prevEntity = prevMap.get(id);
    if (!prevEntity) {
      added.push({ id, name: nextEntity.name ?? id });
      continue;
    }
    const prevObj = prevEntity as unknown as Record<string, unknown>;
    const nextObj = nextEntity as unknown as Record<string, unknown>;
    const allKeys = new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]);
    const changedFields: string[] = [];
    for (const k of Array.from(allKeys).sort()) {
      if (k === "patchHistory" || k === "slug") continue;
      if (stableJsonStringify(prevObj[k]) !== stableJsonStringify(nextObj[k])) {
        changedFields.push(k);
      }
    }
    if (changedFields.length > 0) {
      modified.push({ id, name: nextEntity.name ?? id, changedFields });
    }
  }

  for (const [id, prevEntity] of prevMap) {
    if (!nextMap.has(id)) {
      removed.push({ id, name: prevEntity.name ?? id });
    }
  }

  added.sort((a, b) => (a.id < b.id ? -1 : 1));
  removed.sort((a, b) => (a.id < b.id ? -1 : 1));
  modified.sort((a, b) => (a.id < b.id ? -1 : 1));

  return { category, added, removed, modified };
}

export function diffDatasets(prev: ImportedDataset, next: ImportedDataset): PatchDiffReport {
  const categories: CategoryDiff[] = [
    diffCollection("item_classes", prev.itemClasses, next.itemClasses),
    diffCollection("tags", prev.tags, next.tags),
    diffCollection("stats", prev.stats, next.stats),
    diffCollection("base_items", prev.baseItems, next.baseItems),
    diffCollection("augments", prev.augments, next.augments),
    diffCollection("modifiers", prev.modifiers, next.modifiers),
    diffCollection("skill_gems", prev.skillGems, next.skillGems),
    diffCollection("granted_effects", prev.grantedEffects, next.grantedEffects),
    diffCollection("unique_items", prev.uniqueItems, next.uniqueItems),
    diffCollection("character_classes", prev.characterClasses, next.characterClasses),
    diffCollection("ascendancies", prev.ascendancies, next.ascendancies),
    diffCollection("passive_nodes", prev.passiveTree.nodes, next.passiveTree.nodes),
    diffCollection("world_areas", prev.worldAreas ?? [], next.worldAreas ?? []),
    diffCollection("buffs", prev.buffs ?? [], next.buffs ?? []),
    diffCollection("keywords", prev.keywords ?? [], next.keywords ?? []),
    diffCollection("flavour_texts", prev.flavourTexts ?? [], next.flavourTexts ?? []),
  ];

  const totals = categories.reduce(
    (acc, c) => ({
      added: acc.added + c.added.length,
      removed: acc.removed + c.removed.length,
      modified: acc.modified + c.modified.length,
    }),
    { added: 0, removed: 0, modified: 0 }
  );

  return {
    fromPatch: prev.patch,
    toPatch: next.patch,
    categories,
    totals,
  };
}

export function renderChangelogMarkdown(report: PatchDiffReport, maxItemsPerSection = 50): string {
  const lines: string[] = [
    `# Patch Changelog: ${report.fromPatch} -> ${report.toPatch}`,
    "",
    `- **Added**: ${report.totals.added}`,
    `- **Modified**: ${report.totals.modified}`,
    `- **Removed**: ${report.totals.removed}`,
    "",
  ];

  for (const cat of report.categories) {
    if (cat.added.length === 0 && cat.removed.length === 0 && cat.modified.length === 0) {
      continue;
    }
    lines.push(`## ${cat.category}`);
    lines.push("");

    if (cat.added.length > 0) {
      lines.push(`### Added (${cat.added.length})`);
      for (const item of cat.added.slice(0, maxItemsPerSection)) {
        lines.push(`- \`${item.id}\`${item.name && item.name !== item.id ? ` — ${item.name}` : ""}`);
      }
      if (cat.added.length > maxItemsPerSection) {
        lines.push(`- ...and ${cat.added.length - maxItemsPerSection} more`);
      }
      lines.push("");
    }

    if (cat.modified.length > 0) {
      lines.push(`### Modified (${cat.modified.length})`);
      for (const item of cat.modified.slice(0, maxItemsPerSection)) {
        lines.push(
          `- \`${item.id}\`${item.name && item.name !== item.id ? ` (${item.name})` : ""}: changed \`${item.changedFields.join("`, `")}\``
        );
      }
      if (cat.modified.length > maxItemsPerSection) {
        lines.push(`- ...and ${cat.modified.length - maxItemsPerSection} more`);
      }
      lines.push("");
    }

    if (cat.removed.length > 0) {
      lines.push(`### Removed (${cat.removed.length})`);
      for (const item of cat.removed.slice(0, maxItemsPerSection)) {
        lines.push(`- \`${item.id}\`${item.name && item.name !== item.id ? ` — ${item.name}` : ""}`);
      }
      if (cat.removed.length > maxItemsPerSection) {
        lines.push(`- ...and ${cat.removed.length - maxItemsPerSection} more`);
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}
